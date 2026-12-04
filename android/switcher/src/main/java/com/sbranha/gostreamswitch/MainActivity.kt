package com.sbranha.gostreamswitch

import android.app.Activity
import android.app.AlertDialog
import android.app.ProgressDialog
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.InputType
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.RelativeSizeSpan
import android.text.style.StyleSpan
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import kotlin.concurrent.thread

/**
 * GoStream Switch: program, preview, CUT, AUTO and fade to black, straight from the phone to the GoStream.
 * No computer needed. Screen 1 picks the switcher; screen 2 switches.
 */
class MainActivity : Activity() {

    private val main = Handler(Looper.getMainLooper())
    private val prefs by lazy { getSharedPreferences("gostream-switch", Context.MODE_PRIVATE) }

    // ---------- colours (same as GoStream Remote's dark theme) ----------
    private val cBg = Color.parseColor("#0F1216")
    private val cPanel = Color.parseColor("#161A20")
    private val cTile = Color.parseColor("#1B2027")
    private val cLine = Color.parseColor("#2C333D")
    private val cInk = Color.parseColor("#E8EAED")
    private val cMuted = Color.parseColor("#9AA3AE")
    private val cRed = Color.parseColor("#C92A2F")
    private val cRedLine = Color.parseColor("#E5484D")
    private val cRedText = Color.parseColor("#FF8A8E")
    private val cGreen = Color.parseColor("#22955E")
    private val cGreenLine = Color.parseColor("#3DD68C")
    private val cGreenText = Color.parseColor("#6EE7A8")
    private val cAmber = Color.parseColor("#F2A93B")
    private val cBlue = Color.parseColor("#4C7DFF")

    // ---------- switcher state ----------
    private var link: Link? = null
    private var target: Finder.Found? = null
    private var connected = false
    private var ids = listOf<Int>()
    private val names = HashMap<Int, String>()
    private var pgm = -1
    private var pvw = -1
    private var trans = "Mix"
    private var ftb = false
    private var model = ""
    private var devName = ""

    // ---------- screen ----------
    private var finder: Finder? = null
    private val found = LinkedHashMap<String, Finder.Found>()
    private var searching = false
    private var onControl = false
    private var gridKey = ""
    private val pgmButtons = HashMap<Int, TextView>()
    private val pvwButtons = HashMap<Int, TextView>()
    private val transButtons = HashMap<String, TextView>()
    private var statusLine: TextView? = null
    private var statusDot: View? = null
    private var titleLine: TextView? = null
    private var ftbButton: TextView? = null
    private var foundBox: LinearLayout? = null

    private var pendingApk: File? = null
    private var updateChecked = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val lastIp = prefs.getString("ip", "") ?: ""
        if (lastIp.isNotEmpty()) {
            connect(Finder.Found(lastIp, prefs.getInt("port", Gsp.DEFAULT_PORT), prefs.getString("name", "") ?: "", prefs.getString("model", "") ?: ""))
        } else {
            showPicker()
        }
    }

    override fun onDestroy() {
        finder?.stop()
        link?.stop()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (onControl) {
            disconnect()
            showPicker()
        } else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    // =====================================================================
    // Small view helpers
    // =====================================================================
    private fun dp(v: Float): Int = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics).toInt()

    private fun box(fill: Int, line: Int, radius: Float, width: Float = 1f): GradientDrawable =
        GradientDrawable().apply {
            setColor(fill)
            cornerRadius = dp(radius).toFloat()
            setStroke(dp(width), line)
        }

    private fun text(s: CharSequence, size: Float, color: Int = cInk, bold: Boolean = false): TextView =
        TextView(this).apply {
            text = s
            setTextColor(color)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, size)
            if (bold) typeface = Typeface.DEFAULT_BOLD
        }

    private fun button(label: CharSequence, fill: Int, line: Int, ink: Int, size: Float, heightDp: Float, onTap: () -> Unit): TextView =
        text(label, size, ink, true).apply {
            gravity = Gravity.CENTER
            background = box(fill, line, 12f)
            minHeight = dp(heightDp)
            setPadding(dp(10f), dp(6f), dp(10f), dp(6f))
            isClickable = true
            isFocusable = true
            setOnClickListener {
                it.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                onTap()
            }
        }

    private fun lp(w: Int, h: Int, weight: Float = 0f, top: Float = 0f, end: Float = 0f): LinearLayout.LayoutParams =
        LinearLayout.LayoutParams(w, h, weight).apply {
            topMargin = dp(top)
            marginEnd = dp(end)
        }

    private fun column(): LinearLayout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    private fun row(): LinearLayout = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }

    private fun page(content: LinearLayout): ScrollView =
        ScrollView(this).apply {
            setBackgroundColor(cBg)
            isFillViewport = true
            content.setPadding(dp(16f), dp(18f), dp(16f), dp(24f))
            addView(content, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }

    private fun sectionLabel(s: String, color: Int = cMuted): TextView =
        text(s, 12f, color, true).apply { letterSpacing = 0.08f }

    // =====================================================================
    // Screen 1: pick the switcher
    // =====================================================================
    private fun showPicker() {
        onControl = false
        window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val c = column()
        c.addView(text("GoStream Switch", 26f, cInk, true))
        c.addView(text("Control your GoStream straight from this phone.", 14f, cMuted), lp(-1, -2, top = 4f))

        c.addView(sectionLabel("SWITCHERS ON THIS WI-FI"), lp(-1, -2, top = 24f))
        val list = column()
        foundBox = list
        c.addView(list, lp(-1, -2, top = 10f))

        c.addView(sectionLabel("OR TYPE ITS ADDRESS"), lp(-1, -2, top = 22f))
        val r = row()
        val ipBox = field("IP address, e.g. 192.168.1.80", InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI)
        ipBox.setText(prefs.getString("typedIp", "") ?: "")
        val portBox = field(Gsp.DEFAULT_PORT.toString(), InputType.TYPE_CLASS_NUMBER)
        val typedPort = prefs.getInt("typedPort", 0)
        if (typedPort > 0 && typedPort != Gsp.DEFAULT_PORT) portBox.setText(typedPort.toString())
        r.addView(ipBox, lp(0, -2, 1f, end = 8f))
        r.addView(portBox, lp(dp(96f), -2))
        c.addView(r, lp(-1, -2, top = 10f))
        val go = {
            val ip = ipBox.text.toString().trim()
            val port = portBox.text.toString().trim().toIntOrNull() ?: Gsp.DEFAULT_PORT
            if (!Regex("^[A-Za-z0-9.\\-]{1,100}$").matches(ip) || port !in 1..65535) {
                Toast.makeText(this, "Type the switcher’s IP address, like 192.168.1.80", Toast.LENGTH_LONG).show()
            } else {
                prefs.edit().putString("typedIp", ip).putInt("typedPort", port).apply()
                connect(Finder.Found(ip, port, "", ""))
            }
        }
        ipBox.imeOptions = EditorInfo.IME_ACTION_GO
        portBox.imeOptions = EditorInfo.IME_ACTION_GO
        val onGo = TextView.OnEditorActionListener { _, id, _ ->
            if (id == EditorInfo.IME_ACTION_GO) {
                go()
                true
            } else false
        }
        ipBox.setOnEditorActionListener(onGo)
        portBox.setOnEditorActionListener(onGo)
        c.addView(button("Connect", Color.parseColor("#1F252D"), cLine, cInk, 16f, 50f) { go() }, lp(-1, -2, top = 10f))
        c.addView(text("Away from church? Use the switcher’s address over Tailscale or your VPN. The GoStream’s control port is 19010 unless you changed it.", 13f, cMuted), lp(-1, -2, top = 12f))
        c.addView(button("↻  Search again", cBg, cLine, cInk, 16f, 50f) { startSearch() }, lp(-1, -2, top = 22f))
        val v = text("Version " + appVersion(), 12f, Color.parseColor("#5E6873")).apply { gravity = Gravity.CENTER }
        c.addView(v, lp(-1, -2, top = 18f))
        setContentView(page(c))
        startSearch()
        checkForUpdateOnce()
    }

    private fun field(hint: String, type: Int): EditText =
        EditText(this).apply {
            this.hint = hint
            inputType = type
            setSingleLine()
            setTextColor(cInk)
            setHintTextColor(Color.parseColor("#6B7480"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f)
            background = box(cPanel, cLine, 10f)
            setPadding(dp(12f), dp(12f), dp(12f), dp(12f))
        }

    private fun startSearch() {
        finder?.stop()
        found.clear()
        searching = true
        drawFound()
        val f = Finder(this, { item -> main.post { found["${item.ip}:${item.port}"] = item; drawFound() } }, { main.post { searching = false; drawFound() } })
        finder = f
        f.start()
    }

    private fun drawFound() {
        val list = foundBox ?: return
        if (onControl) return
        list.removeAllViews()
        for (f in found.values) {
            val card = row().apply {
                background = box(cPanel, Color.parseColor("#262C35"), 14f)
                setPadding(dp(14f), dp(12f), dp(12f), dp(12f))
                gravity = Gravity.CENTER_VERTICAL
            }
            val info = column()
            info.addView(text(if (f.model.isNotEmpty()) f.model else "GoStream", 17f, cInk, true))
            info.addView(text((if (f.name.isNotEmpty()) f.name + " · " else "") + f.ip + (if (f.port != Gsp.DEFAULT_PORT) ":" + f.port else ""), 13f, cMuted))
            card.addView(info, lp(0, -2, 1f))
            card.addView(button("Connect", cAmber, cAmber, Color.parseColor("#1B1204"), 15f, 44f) { connect(f) }, lp(-2, -2))
            list.addView(card, lp(-1, -2, top = if (list.childCount > 0) 10f else 0f))
        }
        if (found.isEmpty()) {
            list.addView(
                text(
                    if (searching) "Looking for GoStreams on this Wi-Fi…"
                    else "None found. Check the phone is on the same Wi-Fi as the switcher, or type its address below (on the switcher: Settings → Network).",
                    14f, cMuted
                )
            )
        }
    }

    // =====================================================================
    // Connecting
    // =====================================================================
    private fun connect(f: Finder.Found) {
        finder?.stop()
        finder = null
        link?.stop()
        target = f
        connected = false
        ids = listOf()
        names.clear()
        pgm = -1
        pvw = -1
        ftb = false
        devName = f.name
        model = f.model
        gridKey = ""
        prefs.edit().putString("ip", f.ip).putInt("port", f.port).putString("name", f.name).putString("model", f.model).apply()
        showControl()
        val l = Link(f.ip, f.port, { m -> main.post { onMessage(m) } }, { ok -> main.post { onLink(ok) } })
        link = l
        l.start()
    }

    private fun disconnect() {
        link?.stop()
        link = null
        connected = false
        prefs.edit().remove("ip").apply()
    }

    private fun send(id: String, type: String = "set", vararg values: Any) {
        val a = JSONArray()
        values.forEach { a.put(it) }
        link?.send(id, type, if (type == "get" && values.isEmpty()) null else a)
    }

    private fun onLink(ok: Boolean) {
        val was = connected
        connected = ok
        if (ok && !was) {
            // Ask for everything this screen shows
            listOf("deviceType", "deviceName", "inputList", "pgmIndex", "pvwIndex", "transitionStyle", "ftbStatus").forEach { send(it, "get") }
        }
        drawStatus()
    }

    private fun onMessage(m: JSONObject) {
        val v = Gsp.values(m)
        when (m.optString("id")) {
            "deviceType" -> model = Gsp.MODELS[v.optInt(0, -1)] ?: "GoStream"
            "deviceName" -> devName = v.optString(0, "")
            "inputList" -> {
                val list = ArrayList<Int>()
                for (i in 0 until v.length()) (v.opt(i) as? Number)?.let { list.add(it.toInt()) }
                ids = list
                list.forEach { send("longName", "get", it) }
                drawGrids()
            }
            "longName" -> if (v.length() >= 2) {
                names[v.optInt(0)] = v.optString(1, "")
                drawGrids()
            }
            "pgmIndex" -> pgm = v.optInt(0, -1)
            "pvwIndex" -> pvw = v.optInt(0, -1)
            "transitionStyle" -> trans = v.optString(0, "Mix")
            "ftbStatus" -> ftb = v.optInt(0, 0) != 0
            else -> return
        }
        // keep the switcher's own name for next time
        target?.let { prefs.edit().putString("name", devName).putString("model", model).apply() }
        drawStatus()
        drawTally()
    }

    // =====================================================================
    // Screen 2: switch
    // =====================================================================
    private lateinit var gridsBox: LinearLayout

    private fun showControl() {
        onControl = true
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val c = column()

        val head = row().apply { gravity = Gravity.CENTER_VERTICAL }
        val dot = View(this)
        statusDot = dot
        head.addView(dot, lp(dp(12f), dp(12f), end = 10f))
        val t = column()
        titleLine = text("", 19f, cInk, true)
        statusLine = text("", 13f, cMuted)
        t.addView(titleLine)
        t.addView(statusLine)
        head.addView(t, lp(0, -2, 1f))
        head.addView(button("Switchers", cBg, cLine, cMuted, 14f, 38f) { disconnect(); showPicker() }, lp(-2, -2))
        c.addView(head)

        gridsBox = column()
        c.addView(gridsBox, lp(-1, -2, top = 6f))

        val tr = row()
        transButtons.clear()
        listOf("Mix", "Dip", "Wipe").forEachIndexed { i, s ->
            val b = button(s, cTile, cLine, cInk, 15f, 44f) {
                trans = s
                send("transitionStyle", "set", s)
                drawTally()
            }
            transButtons[s] = b
            tr.addView(b, lp(0, -2, 1f, end = if (i < 2) 6f else 0f))
        }
        c.addView(tr, lp(-1, -2, top = 16f))

        val take = row()
        take.addView(button("CUT", Color.parseColor("#1F252D"), Color.parseColor("#3A424E"), cInk, 28f, 96f) { send("cutTransition", "set") }, lp(0, -2, 1f, end = 10f))
        take.addView(button("AUTO", cBlue, cBlue, Color.WHITE, 28f, 96f) { send("autoTransition", "set") }, lp(0, -2, 1f))
        c.addView(take, lp(-1, -2, top = 12f))

        val f = button("Fade to black", Color.parseColor("#2A1416"), Color.parseColor("#7A2A2E"), cRedText, 18f, 58f) { send("ftb", "set") }
        ftbButton = f
        c.addView(f, lp(-1, -2, top = 12f))

        setContentView(page(c))
        gridKey = ""
        drawGrids()
        drawStatus()
        drawTally()
        checkForUpdateOnce()
    }

    private fun drawStatus() {
        if (!onControl) return
        val f = target ?: return
        titleLine?.text = devName.ifEmpty { model.ifEmpty { "GoStream" } }
        statusLine?.text = (if (model.isNotEmpty()) model.removePrefix("GoStream ") + " · " else "") +
            (if (connected) "connected" else "trying to reach " + f.ip + "…")
        statusDot?.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(if (connected) Color.parseColor("#2FB774") else cAmber)
        }
    }

    private fun drawGrids() {
        if (!onControl) return
        val key = ids.joinToString(",") + "|" + ids.joinToString(",") { names[it] ?: "" }
        if (key == gridKey) return
        gridKey = key
        gridsBox.removeAllViews()
        pgmButtons.clear()
        pvwButtons.clear()
        if (ids.isEmpty()) {
            gridsBox.addView(text(if (connected) "Getting the inputs…" else "Connecting…", 15f, cMuted), lp(-1, -2, top = 20f))
            return
        }
        gridsBox.addView(labelRow("PROGRAM", "ON AIR", cRedText), lp(-1, -2, top = 14f))
        gridsBox.addView(grid(pgmButtons) { id -> pgm = id; drawTally(); send("pgmIndex", "set", id) }, lp(-1, -2, top = 8f))
        gridsBox.addView(labelRow("PREVIEW", "NEXT UP", cGreenText), lp(-1, -2, top = 14f))
        gridsBox.addView(grid(pvwButtons) { id -> pvw = id; drawTally(); send("pvwIndex", "set", id) }, lp(-1, -2, top = 8f))
        drawTally()
    }

    private fun labelRow(left: String, right: String, color: Int): LinearLayout =
        row().apply {
            addView(sectionLabel(left, color), lp(0, -2, 1f))
            addView(sectionLabel(right, color))
        }

    private fun grid(into: HashMap<Int, TextView>, onTap: (Int) -> Unit): LinearLayout {
        val g = column()
        val perRow = 4
        ids.chunked(perRow).forEachIndexed { r, chunk ->
            val rw = row()
            for (i in 0 until perRow) {
                if (i < chunk.size) {
                    val id = chunk[i]
                    val n = r * perRow + i + 1
                    val b = button(label(n, names[id] ?: ""), cTile, cLine, cInk, 20f, 66f) { onTap(id) }
                    b.maxLines = 2
                    into[id] = b
                    rw.addView(b, lp(0, dp(66f), 1f, end = if (i < perRow - 1) 7f else 0f))
                } else {
                    rw.addView(View(this), lp(0, dp(66f), 1f, end = if (i < perRow - 1) 7f else 0f))
                }
            }
            g.addView(rw, lp(-1, -2, top = if (r > 0) 7f else 0f))
        }
        return g
    }

    private fun label(n: Int, name: String): CharSequence {
        val sb = SpannableStringBuilder(n.toString())
        if (name.isNotEmpty()) {
            val start = sb.length
            sb.append("\n").append(if (name.length > 10) name.take(9) + "…" else name)
            sb.setSpan(RelativeSizeSpan(0.55f), start, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            sb.setSpan(StyleSpan(Typeface.NORMAL), start, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            sb.setSpan(ForegroundColorSpan(Color.argb(200, 255, 255, 255)), start, sb.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        return sb
    }

    private fun drawTally() {
        if (!onControl) return
        pgmButtons.forEach { (id, b) -> b.background = if (id == pgm) box(cRed, cRedLine, 12f) else box(cTile, cLine, 12f) }
        pvwButtons.forEach { (id, b) -> b.background = if (id == pvw) box(cGreen, cGreenLine, 12f) else box(cTile, cLine, 12f) }
        transButtons.forEach { (s, b) ->
            val on = s.equals(trans, ignoreCase = true)
            b.background = if (on) box(Color.parseColor("#E8EAF0"), Color.parseColor("#E8EAF0"), 10f) else box(cTile, cLine, 10f)
            b.setTextColor(if (on) Color.parseColor("#0E1014") else Color.parseColor("#C3C9D1"))
        }
        ftbButton?.let {
            it.text = if (ftb) "Faded to black · tap to bring back" else "Fade to black"
            it.background = if (ftb) box(cRed, cRedLine, 14f) else box(Color.parseColor("#2A1416"), Color.parseColor("#7A2A2E"), 14f)
            it.setTextColor(if (ftb) Color.WHITE else cRedText)
        }
    }

    // =====================================================================
    // In-app updates: every GoStream Remote release on GitHub also carries this app's file.
    // =====================================================================
    private fun appVersion(): String =
        try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: ""
        } catch (e: Exception) {
            ""
        }

    override fun onResume() {
        super.onResume()
        val apk = pendingApk
        if (apk != null && packageManager.canRequestPackageInstalls()) {
            pendingApk = null
            installApk(apk)
        }
    }

    private fun checkForUpdateOnce() {
        if (updateChecked) return
        updateChecked = true
        main.postDelayed({ checkForUpdate() }, 3000)
    }

    private fun versionParts(v: String): List<Int>? =
        Regex("^v?(\\d+)\\.(\\d+)\\.(\\d+)").find(v.trim())?.groupValues?.drop(1)?.map { it.toInt() }

    private fun isNewer(latest: String, current: String): Boolean {
        val a = versionParts(latest) ?: return false
        val b = versionParts(current) ?: return false
        for (i in 0..2) if (a[i] != b[i]) return a[i] > b[i]
        return false
    }

    private fun checkForUpdate() = thread {
        try {
            val c = URL(LATEST_URL).openConnection() as HttpURLConnection
            c.setRequestProperty("Accept", "application/vnd.github+json")
            c.setRequestProperty("User-Agent", "GoStream-Switch-Android")
            c.connectTimeout = 8000
            c.readTimeout = 8000
            if (c.responseCode != 200) return@thread
            val rel = JSONObject(c.inputStream.bufferedReader().use { it.readText() })
            if (rel.optBoolean("draft") || rel.optBoolean("prerelease")) return@thread
            val latest = rel.optString("tag_name").removePrefix("v")
            val current = appVersion()
            if (!isNewer(latest, current)) return@thread
            val assets = rel.optJSONArray("assets") ?: return@thread
            for (i in 0 until assets.length()) {
                val a = assets.getJSONObject(i)
                if (Regex("^GoStream-Switch-Android-.*\\.apk$").matches(a.optString("name")) && a.optString("state", "uploaded") == "uploaded") {
                    val url = a.optString("browser_download_url")
                    val size = a.optLong("size", 0L)
                    main.post { askToUpdate(latest, current, url, size) }
                    return@thread
                }
            }
        } catch (e: Exception) {
            // No internet or GitHub unreachable: try again next time the app opens
        }
    }

    private fun askToUpdate(latest: String, current: String, url: String, size: Long) {
        if (isFinishing) return
        AlertDialog.Builder(this)
            .setTitle("Update available")
            .setMessage("GoStream Switch $latest is ready (you have $current).\n\nUpdate now?")
            .setPositiveButton("Update") { _, _ -> downloadUpdate(latest, url, size) }
            .setNegativeButton("Later", null)
            .show()
    }

    @Suppress("DEPRECATION")
    private fun downloadUpdate(latest: String, url: String, size: Long) {
        val dlg = ProgressDialog(this).apply {
            setTitle("Downloading $latest")
            setProgressStyle(ProgressDialog.STYLE_HORIZONTAL)
            max = 100
            setCancelable(false)
            show()
        }
        thread {
            try {
                val dir = File(cacheDir, "updates").apply { mkdirs() }
                dir.listFiles()?.forEach { it.delete() }
                val file = File(dir, "GoStream-Switch-$latest.apk")
                val c = URL(url).openConnection() as HttpURLConnection
                c.instanceFollowRedirects = true
                c.setRequestProperty("User-Agent", "GoStream-Switch-Android")
                c.connectTimeout = 15000
                c.readTimeout = 30000
                val total = if (size > 0) size else c.contentLengthLong
                var got = 0L
                c.inputStream.use { input ->
                    file.outputStream().use { out ->
                        val buf = ByteArray(64 * 1024)
                        while (true) {
                            val n = input.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            got += n
                            if (total > 0) main.post { dlg.progress = (got * 100 / total).toInt() }
                        }
                    }
                }
                if (size > 0 && file.length() != size) throw Exception("incomplete")
                main.post {
                    dlg.dismiss()
                    installApk(file)
                }
            } catch (e: Exception) {
                main.post {
                    dlg.dismiss()
                    Toast.makeText(this, "Update download failed. Check the internet connection and try again.", Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    private fun installApk(file: File) {
        if (!packageManager.canRequestPackageInstalls()) {
            // Android asks once: allow GoStream Switch to install updates, then come back
            pendingApk = file
            Toast.makeText(this, "Turn on “Allow from this source”, then press Back.", Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName")))
            return
        }
        val uri = FileProvider.getUriForFile(this, "$packageName.files", file)
        startActivity(
            Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        )
    }

    companion object {
        const val LATEST_URL = "https://api.github.com/repos/sBranha/GoStream-Remote/releases/latest"
    }
}
