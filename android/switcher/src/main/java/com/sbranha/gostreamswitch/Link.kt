package com.sbranha.gostreamswitch

import org.json.JSONArray
import org.json.JSONObject
import java.net.InetSocketAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.Executors
import kotlin.concurrent.thread

/**
 * One connection to a GoStream. Keeps trying until stop(): if the link drops it reconnects by itself.
 * Callbacks run on the connection's own thread; the activity moves them to the screen thread.
 */
class Link(
    private val host: String,
    private val port: Int,
    private val onMessage: (JSONObject) -> Unit,
    private val onConnected: (Boolean) -> Unit,
) {
    @Volatile private var running = true
    @Volatile private var sock: Socket? = null
    @Volatile private var lastRx = 0L
    private val writer = Executors.newSingleThreadExecutor()

    fun start() {
        thread(name = "gostream-link", isDaemon = true) { loop() }
    }

    private fun loop() {
        while (running) {
            var s: Socket? = null
            try {
                s = Socket()
                s.tcpNoDelay = true
                s.connect(InetSocketAddress(host, port), 5000)
                s.soTimeout = 1000
                sock = s
                lastRx = System.currentTimeMillis()
                onConnected(true)
                val parser = Gsp.Parser()
                val input = s.getInputStream()
                val buf = ByteArray(16384)
                var lastPing = System.currentTimeMillis()
                while (running) {
                    try {
                        val n = input.read(buf)
                        if (n < 0) break
                        lastRx = System.currentTimeMillis()
                        for (m in parser.push(buf, n)) onMessage(m)
                    } catch (e: SocketTimeoutException) {
                        // no data this second; fall through to the keep-alive check
                    }
                    val now = System.currentTimeMillis()
                    // The protocol has no keep-alive, so ask for something small now and then to notice a dead link
                    if (now - lastPing > 7000) {
                        lastPing = now
                        if (now - lastRx > 20000) break
                        send("transitionStatus", "get", null)
                    }
                }
            } catch (e: Exception) {
                // can't reach it right now
            }
            val wasConnected = sock != null
            sock = null
            try {
                s?.close()
            } catch (e: Exception) {}
            if (running) {
                onConnected(false)
                try {
                    Thread.sleep(if (wasConnected) 1000 else 3000)
                } catch (e: InterruptedException) {}
            }
        }
    }

    fun send(id: String, type: String, value: JSONArray?) {
        val s = sock ?: return
        val pkt = Gsp.encode(id, type, value)
        try {
            writer.execute {
                try {
                    val out = s.getOutputStream()
                    out.write(pkt)
                    out.flush()
                } catch (e: Exception) {}
            }
        } catch (e: Exception) {
            // writer already shut down
        }
    }

    fun stop() {
        running = false
        try {
            sock?.close()
        } catch (e: Exception) {}
        writer.shutdown()
    }
}
