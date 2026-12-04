package com.sbranha.gostreamswitch

import org.json.JSONArray
import org.json.JSONObject

/**
 * GoStream protocol (GSP), the same one GoStream Remote uses (src/gsp.js).
 * TCP, default port 19010. Each packet:
 *   0xEB 0xA6 | protocol id (0) | length (uint16 LE = JSON bytes + 2) | JSON {id, type, value} | CRC-16/Modbus (uint16 LE)
 * The CRC covers every byte before it. type is "get", "set" or "pus" (a push from the switcher).
 * Several packets can arrive in one read and a packet can be split across reads.
 */
object Gsp {
    const val DEFAULT_PORT = 19010
    private const val HEAD1 = 0xEB.toByte()
    private const val HEAD2 = 0xA6.toByte()
    private const val HEADER = 5

    val MODELS = mapOf(0 to "GoStream Deck", 1 to "GoStream Duet", 2 to "GoStream Deck", 3 to "GoStream Deck 4K", 10 to "GoStream Duet 8 ISO", 20 to "GoStream Omni 12 ISO")

    fun crc16(b: ByteArray, len: Int): Int {
        var crc = 0xFFFF
        for (i in 0 until len) {
            crc = crc xor (b[i].toInt() and 0xFF)
            for (bit in 0 until 8) crc = if (crc and 1 != 0) (crc ushr 1) xor 0xA001 else crc ushr 1
        }
        return crc and 0xFFFF
    }

    fun encode(id: String, type: String, value: JSONArray?): ByteArray {
        val o = JSONObject()
        o.put("id", id)
        o.put("type", type)
        if (value != null) o.put("value", value)
        val json = o.toString().toByteArray(Charsets.UTF_8)
        val pkt = ByteArray(HEADER + json.size + 2)
        pkt[0] = HEAD1
        pkt[1] = HEAD2
        pkt[2] = 0
        val len = json.size + 2
        pkt[3] = (len and 0xFF).toByte()
        pkt[4] = ((len shr 8) and 0xFF).toByte()
        System.arraycopy(json, 0, pkt, HEADER, json.size)
        val c = crc16(pkt, pkt.size - 2)
        pkt[pkt.size - 2] = (c and 0xFF).toByte()
        pkt[pkt.size - 1] = ((c shr 8) and 0xFF).toByte()
        return pkt
    }

    /** The message's values as a list (a single value becomes a one-item list). */
    fun values(m: JSONObject): JSONArray {
        val v = m.opt("value")
        if (v is JSONArray) return v
        val a = JSONArray()
        if (v != null && v != JSONObject.NULL) a.put(v)
        return a
    }

    /** Streaming parser: push(bytes) returns the complete messages found so far. */
    class Parser {
        private var buf = ByteArray(0)

        fun push(chunk: ByteArray, n: Int): List<JSONObject> {
            buf = if (buf.isEmpty()) chunk.copyOf(n) else buf + chunk.copyOf(n)
            val out = ArrayList<JSONObject>()
            while (true) {
                var start = -1
                for (i in 0 until buf.size - 1) {
                    if (buf[i] == HEAD1 && buf[i + 1] == HEAD2) {
                        start = i
                        break
                    }
                }
                if (start < 0) {
                    // keep a trailing 0xEB in case the next read starts with 0xA6
                    buf = if (buf.isNotEmpty() && buf[buf.size - 1] == HEAD1) byteArrayOf(HEAD1) else ByteArray(0)
                    break
                }
                if (start > 0) buf = buf.copyOfRange(start, buf.size)
                if (buf.size < HEADER) break
                val len = (buf[3].toInt() and 0xFF) or ((buf[4].toInt() and 0xFF) shl 8)
                if (len < 2 || len > 60000) {
                    buf = buf.copyOfRange(2, buf.size) // not a real header; resync
                    continue
                }
                if (buf.size < HEADER + len) break
                val pkt = buf.copyOfRange(0, HEADER + len)
                buf = buf.copyOfRange(HEADER + len, buf.size)
                val crc = (pkt[pkt.size - 2].toInt() and 0xFF) or ((pkt[pkt.size - 1].toInt() and 0xFF) shl 8)
                if (crc != crc16(pkt, pkt.size - 2)) continue
                try {
                    val m = JSONObject(String(pkt, HEADER, len - 2, Charsets.UTF_8))
                    if (m.opt("id") is String) out.add(m)
                } catch (e: Exception) {
                    // not JSON: ignore
                }
            }
            return out
        }
    }
}
