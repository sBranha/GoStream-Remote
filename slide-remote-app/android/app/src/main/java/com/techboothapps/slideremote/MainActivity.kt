package com.techboothapps.slideremote

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * The phone talks to ProPresenter by itself, so no computer has to be on. The screens are the same ones the computers
 * and iPads use; this answers /pro and /do for them, with the same short list of what's allowed (see server.go).
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private val home = "https://slide-remote.localhost/"
    private val prefs by lazy { getSharedPreferences("settings", Context.MODE_PRIVATE) }
    // each ProPresenter computer: center screen, side screens. Before 0.1.3 there was only one.
    private fun screens(): JSONArray = prefs.getString("screens", null)?.let { JSONArray(it) } ?: run {
        val w = prefs.getString("pro", null) ?: BuildConfig.TEST_PRO
        if (w == "") JSONArray() else JSONArray().put(JSONObject().put("ID", "main").put("Name", "ProPresenter").put("Pro", w))
    }
    private fun list(a: JSONArray) = (0 until a.length()).map { a.getJSONObject(it) }
    private fun proOf(r: WebResourceRequest): String {
        val id = r.requestHeaders.entries.firstOrNull { it.key.equals("X-Screen", true) }?.value; val l = list(screens())
        return (l.firstOrNull { it.getString("ID") == id } ?: l.firstOrNull())?.getString("Pro") ?: ""
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        web = WebView(this)
        web.setBackgroundColor(0xFF0F1216.toInt())
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.textZoom = 100
        web.addJavascriptInterface(Api(), "SlideRemoteAndroid")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse = answer(r)
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (r.url.toString().startsWith(home)) return false
                if (r.url.toString() == "https://techboothapps.com/") try { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } catch (e: Exception) { }
                return true
            }
        }
        web.webChromeClient = object : WebChromeClient() {   // picking a setup file
            override fun onShowFileChooser(v: WebView, cb: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
                picked?.onReceiveValue(null); picked = cb
                try { @Suppress("DEPRECATION") startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), 7) } catch (e: Exception) { picked = null; return false }
                return true
            }
        }
        setContentView(web)
        web.loadUrl(home)
    }

    private var picked: ValueCallback<Array<Uri>>? = null
    @Deprecated("fine for this")
    override fun onActivityResult(code: Int, result: Int, data: Intent?) {
        @Suppress("DEPRECATION") super.onActivityResult(code, result, data)
        if (code == 7) { picked?.onReceiveValue(data?.data?.takeIf { result == RESULT_OK }?.let { arrayOf(it) }); picked = null }
    }

    @Deprecated("fine for this")
    override fun onBackPressed() {
        web.evaluateJavascript("(()=>{const b=document.getElementById('box');if(b&&b.open){b.close();return 1}if(document.body.classList.contains('drawer')){document.getElementById('shade').click();return 1}return 0})()") { if (it != "1") moveTaskToBack(true) }
    }
    override fun onResume() { super.onResume(); web.onResume() }
    override fun onPause() { web.onPause(); super.onPause() }

    private fun reply(code: Int, type: String, body: ByteArray, cache: Boolean = false) = WebResourceResponse(
        type, if (type.startsWith("image")) null else "utf-8", code, if (code == 204) "No Content" else if (code < 300) "OK" else "Error",
        mapOf("Cache-Control" to if (cache) "private, max-age=60" else "no-store", "X-Content-Type-Options" to "nosniff"), ByteArrayInputStream(body))
    private fun say(code: Int, m: String) = reply(code, "application/json", JSONObject().put("error", m).toString().toByteArray())

    private fun answer(r: WebResourceRequest): WebResourceResponse {
        val u = r.url
        if (!u.toString().startsWith(home)) return say(404, "Not here")
        val p = u.path ?: "/"
        val read = r.method == "GET" && p.startsWith("/pro/")
        val act = r.method == "POST" && p.startsWith("/do/")
        if (read || act) {
            var q = p.removePrefix(if (read) "/pro" else "/do")
            if (!(if (read) READS else ACTS).matches(q)) return say(404, "Not something this can do.")
            val picture = q.contains("/thumbnail")
            if (picture && !q.startsWith("/v1/media/")) q += "?quality=400"
            return try {
                val a = ask(proOf(r), q)
                if (a.code >= 300) say(if (a.code == 404 || a.code == 400) 404 else 502, "ProPresenter said no to that one.")
                else if (a.body.isEmpty()) reply(204, "application/json", a.body)
                else reply(200, if (picture) a.type else "application/json", a.body, picture)
            } catch (e: Exception) { say(502, why(e)) }
        }
        val f = if (p == "/") "index.html" else p.removePrefix("/")
        val type = when (f.substringAfterLast('.')) { "html" -> "text/html"; "css" -> "text/css"; "js" -> "text/javascript"; "png" -> "image/png"; "webmanifest" -> "application/manifest+json"; else -> "text/plain" }
        return try { reply(200, type, assets.open("ui/$f").use { it.readBytes() }) } catch (e: Exception) { say(404, "Not here") }
    }

    private class Answer(val code: Int, val type: String, val body: ByteArray)
    private fun ask(where: String, path: String): Answer {
        if (!PRO.matches(where)) throw IllegalStateException("no address")
        val c = URL("http://$where$path").openConnection() as HttpURLConnection
        c.connectTimeout = 3000; c.readTimeout = 6000; c.instanceFollowRedirects = false; c.useCaches = false
        try {
            val code = c.responseCode
            val b = if (code == 204 || code >= 400) ByteArray(0) else c.inputStream.use { it.readBytes() }
            return Answer(code, (c.contentType ?: "image/jpeg").substringBefore(';'), b)
        } catch (e: Exception) { c.disconnect(); throw e }
    }
    private fun why(e: Exception) = when {
        e is IllegalStateException -> "The ProPresenter computer isn't set up yet. Open Settings."
        e is ConnectException && e.message.orEmpty().contains("refused", true) -> "That computer is on, but ProPresenter didn't answer. See if it's open, and that Network is on in its settings."
        e is SocketTimeoutException -> "The ProPresenter computer isn't answering. See if it's on, and that this phone is on the church network."
        else -> "Can't reach the ProPresenter computer. See if it's on, and that this phone is on the church network."
    }

    inner class Api {
        private var token = ""
        private var until = 0L
        private val wrong = ArrayList<Long>()

        private fun hash(pin: String, salt: String) = Base64.encodeToString(SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(PBEKeySpec(pin.toCharArray(), Base64.decode(salt, Base64.NO_WRAP), 120000, 256)).encoded, Base64.NO_WRAP)
        private fun random(n: Int) = Base64.encodeToString(ByteArray(n).also { SecureRandom().nextBytes(it) }, Base64.NO_WRAP)
        private fun setPin(pin: String) { val s = random(16); prefs.edit().putString("salt", s).putString("admin", hash(pin, s)).apply() }
        private fun isPin(pin: String): Boolean { val h = prefs.getString("admin", null) ?: return false; return MessageDigest.isEqual(h.toByteArray(), hash(pin, prefs.getString("salt", "")!!).toByteArray()) }
        private fun view() = JSONObject().put("ok", true).put("screens", screens()).put("addresses", JSONArray()).put("pin", false).put("devices", 0).put("startup", false).put("clears", prefs.getBoolean("clears", false)).put("here", true)
        private fun no(m: String) = JSONObject().put("error", m)
        private fun let(): JSONObject { token = random(32); until = System.currentTimeMillis() + 15 * 60000; return view().put("token", token) }

        @JavascriptInterface
        @Synchronized
        fun api(json: String): String = try { run(JSONObject(json)).toString() } catch (e: Exception) { no("Try again.").toString() }

        private fun run(b: JSONObject): JSONObject {
            val pin = b.optString("pin")
            val okPin = Regex("^[0-9]{4,8}$").matches(pin)
            when (b.optString("op")) {
                "hello" -> return JSONObject().put("ok", true).put("in", true).put("here", true).put("admin", prefs.contains("admin")).put("pin", false).put("clears", prefs.getBoolean("clears", false)).put("screens", JSONArray(list(screens()).map { JSONObject().put("ID", it.getString("ID")).put("Name", it.getString("Name")) })).put("version", BuildConfig.VERSION_NAME)
                "setadmin" -> { if (prefs.contains("admin")) return no("There's already an Admin PIN."); if (!okPin) return no("Use 4 to 8 numbers."); setPin(pin); return let() }
                "unlock" -> {
                    val now = System.currentTimeMillis(); wrong.removeAll { now - it > 60000 }
                    if (wrong.size >= 5) return no("Too many wrong tries. Wait a minute.")
                    if (!isPin(pin)) { wrong.add(now); return no("That's not the Admin PIN.") }
                    return let()
                }
            }
            if (token == "" || b.optString("admin") != token || System.currentTimeMillis() > until) return no("Settings locked itself. Type the Admin PIN again.")
            until = System.currentTimeMillis() + 15 * 60000
            return when (b.optString("op")) {
                "leave" -> { token = ""; JSONObject().put("ok", true) }   // Settings was closed
                "view" -> view()
                "clears" -> { prefs.edit().putBoolean("clears", b.optBoolean("clears")).apply(); view() }
                "newadmin" -> if (!okPin) no("Use 4 to 8 numbers.") else { setPin(pin); view() }
                "droppro" -> {
                    val l = list(screens()); if (l.size < 2) return no("Keep at least one.")
                    prefs.edit().putString("screens", JSONArray(l.filter { it.getString("ID") != b.optString("id") }).toString()).apply(); view()
                }
                "loadsetup" -> {
                    val a = b.optJSONArray("screens") ?: JSONArray(); val l = list(a).map { JSONObject().put("ID", random(6)).put("Name", it.optString("Name").trim()).put("Pro", it.optString("Pro").trim()) }
                    if (l.isEmpty() || l.size > 30 || l.any { it.getString("Name").length !in 1..60 || !PRO.matches(it.getString("Pro")) }) return no("That isn't a Slide Remote setup file.")
                    prefs.edit().putString("screens", JSONArray(l).toString()).apply(); view().put("loaded", l.size)
                }
                "savepro" -> {
                    val name = b.optString("name").trim(); if (name == "" || name.length > 60) return no("Give it a name, like Center screen.")
                    val w = b.optString("pro").trim().removePrefix("http://").removeSuffix("/")
                    if (!PRO.matches(w)) return no("Type the address and the port, like 192.168.1.50:1025. Both are in ProPresenter under Settings, Network.")
                    val note = try { if (String(ask(w, "/version").body).contains("api_version")) "" else "Something answered, but it isn't ProPresenter. Check the port." } catch (e: Exception) { why(e) }
                    val l = list(screens()); val old = l.firstOrNull { it.getString("ID") == b.optString("id") }
                    val x = old ?: JSONObject().put("ID", System.currentTimeMillis().toString(36)); x.put("Name", name).put("Pro", w)
                    prefs.edit().putString("screens", JSONArray(if (old == null) l + x else l).toString()).apply()
                    view().put("works", note == "").put("note", note).put("tried", x.getString("ID"))
                }
                else -> no("Try again.")
            }
        }
    }

    companion object {
        private const val ID = "[A-Za-z0-9-]{1,64}"
        private val PRO = Regex("^[A-Za-z0-9]([A-Za-z0-9.-]{0,98}[A-Za-z0-9])?:[0-9]{1,5}$")
        private val READS = Regex("^/v1/(playlists|playlist/active|playlist/$ID|libraries|library/$ID|presentation/slide_index|presentation/$ID|presentation/$ID/thumbnail/[0-9]{1,4}|media/$ID/thumbnail|status/slide|status/layers|clear/groups)$")
        private val ACTS = Regex("^/v1/(trigger/(next|previous)|presentation/$ID/[0-9]{1,4}/trigger|presentation/active/[0-9]{1,4}/trigger|playlist/$ID/[0-9]{1,4}/trigger|clear/layer/(slide|media|props|messages|announcements|audio|video_input)|clear/group/$ID/trigger)$")
    }
}
