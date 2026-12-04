package com.sbranha.gostreamswitch

import android.content.Context
import android.net.ConnectivityManager
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

/**
 * Finds GoStream switchers on the phone's Wi-Fi, two ways (like GoStream Remote's finder):
 *  1. mDNS: GoStreams announce the service "_oseectrl._tcp".
 *  2. A quick scan of the phone's own network for the control port 19010, for networks that block multicast.
 * Each switcher found is asked for its name and model. Results arrive on a background thread.
 */
class Finder(private val context: Context, private val onFound: (Found) -> Unit, private val onDone: () -> Unit) {
    data class Found(val ip: String, val port: Int, val name: String, val model: String)

    private val seen = ConcurrentHashMap<String, Boolean>()
    private var nsd: NsdManager? = null
    private var listener: NsdManager.DiscoveryListener? = null
    @Volatile private var stopped = false
    private val resolveQueue = ArrayList<NsdServiceInfo>()
    @Volatile private var resolving = false

    fun start() {
        startMdns()
        thread(name = "gostream-scan", isDaemon = true) {
            scanSubnet()
            // give mDNS a little longer than the scan before saying we're done
            try {
                Thread.sleep(1500)
            } catch (e: InterruptedException) {}
            if (!stopped) onDone()
        }
    }

    fun stop() {
        stopped = true
        try {
            listener?.let { nsd?.stopServiceDiscovery(it) }
        } catch (e: Exception) {}
        listener = null
    }

    // ---------- mDNS ----------
    private fun startMdns() {
        val mgr = context.getSystemService(Context.NSD_SERVICE) as? NsdManager ?: return
        nsd = mgr
        val l = object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(serviceType: String) {}
            override fun onDiscoveryStopped(serviceType: String) {}
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {}
            override fun onServiceLost(service: NsdServiceInfo) {}
            override fun onServiceFound(service: NsdServiceInfo) {
                synchronized(resolveQueue) { resolveQueue.add(service) }
                resolveNext()
            }
        }
        listener = l
        try {
            mgr.discoverServices("_oseectrl._tcp", NsdManager.PROTOCOL_DNS_SD, l)
        } catch (e: Exception) {
            listener = null
        }
    }

    // Android resolves one service at a time
    @Suppress("DEPRECATION")
    private fun resolveNext() {
        val mgr = nsd ?: return
        val next: NsdServiceInfo
        synchronized(resolveQueue) {
            if (resolving || resolveQueue.isEmpty() || stopped) return
            resolving = true
            next = resolveQueue.removeAt(0)
        }
        try {
            mgr.resolveService(next, object : NsdManager.ResolveListener {
                override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
                    resolving = false
                    resolveNext()
                }

                override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
                    resolving = false
                    val host = serviceInfo.host
                    if (host is Inet4Address) {
                        val ip = host.hostAddress ?: ""
                        val port = if (serviceInfo.port > 0) serviceInfo.port else Gsp.DEFAULT_PORT
                        thread(isDaemon = true) { probe(ip, port) }
                    }
                    resolveNext()
                }
            })
        } catch (e: Exception) {
            resolving = false
        }
    }

    // ---------- subnet scan ----------
    private fun scanSubnet() {
        val base = ownNetwork() ?: return
        val pool = Executors.newFixedThreadPool(48)
        for (i in 1..254) {
            val ip = base + i
            pool.execute {
                if (stopped) return@execute
                try {
                    Socket().use { s -> s.connect(InetSocketAddress(ip, Gsp.DEFAULT_PORT), 400) }
                    probe(ip, Gsp.DEFAULT_PORT)
                } catch (e: Exception) {}
            }
        }
        pool.shutdown()
        try {
            pool.awaitTermination(20, TimeUnit.SECONDS)
        } catch (e: InterruptedException) {}
    }

    /** "192.168.1." for the phone's Wi-Fi address (scans the /24 around it) */
    private fun ownNetwork(): String? {
        return try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val lp = cm.getLinkProperties(cm.activeNetwork) ?: return null
            val a = lp.linkAddresses.map { it.address }.firstOrNull { it is Inet4Address && !it.isLoopbackAddress } ?: return null
            val parts = (a.hostAddress ?: return null).split(".")
            if (parts.size != 4) null else parts[0] + "." + parts[1] + "." + parts[2] + "."
        } catch (e: Exception) {
            null
        }
    }

    // ---------- ask a switcher for its name and model ----------
    private fun probe(ip: String, port: Int) {
        val key = "$ip:$port"
        if (seen.putIfAbsent(key, true) != null || stopped) return
        var name = ""
        var model = "GoStream"
        try {
            Socket().use { s ->
                s.connect(InetSocketAddress(ip, port), 1500)
                s.soTimeout = 400
                val out = s.getOutputStream()
                out.write(Gsp.encode("deviceName", "get", null))
                out.write(Gsp.encode("deviceType", "get", null))
                out.flush()
                val parser = Gsp.Parser()
                val buf = ByteArray(8192)
                val until = System.currentTimeMillis() + 1500
                while (System.currentTimeMillis() < until && (name.isEmpty() || model == "GoStream")) {
                    val n = try {
                        s.getInputStream().read(buf)
                    } catch (e: SocketTimeoutException) {
                        0
                    }
                    if (n < 0) break
                    if (n == 0) continue
                    for (m in parser.push(buf, n)) {
                        val v = Gsp.values(m)
                        when (m.optString("id")) {
                            "deviceName" -> name = v.optString(0, "")
                            "deviceType" -> model = Gsp.MODELS[v.optInt(0, -1)] ?: "GoStream"
                        }
                    }
                }
            }
        } catch (e: Exception) {
            // couldn't ask; still list it by address
        }
        if (!stopped) onFound(Found(ip, port, name, model))
    }
}
