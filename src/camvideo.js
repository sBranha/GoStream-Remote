'use strict';
/*
 * Live video from PTZ cameras (RTSP) for "Follow a person", on the booth computer.
 *  - FFmpeg (bundled with the app) reads the camera's RTSP stream and turns it into small JPEG frames
 *    (about 10 a second, 640 wide). Only the newest frame is kept.
 *  - One reader per camera, started when someone asks for frames and stopped 20 s after the last ask.
 *  - Tries the usual PTZOptics stream addresses (/2 = the smaller second stream, then /1, /stream2, /stream1)
 *    and remembers the one that works. A dropped stream is opened again on its own.
 * Only cameras on the local network.
 */
const { spawn } = require('child_process');
const { isLocalIp } = require('./cameras');

const PATHS = ['/2', '/1', '/stream2', '/stream1', '/live/ch01_0', '/live/ch00_0'];
const IDLE_MS = 20000;

function ffmpegPath() {
  try {
    let p = require('ffmpeg-static');
    if (p) return p.replace('app.asar' + require('path').sep, 'app.asar.unpacked' + require('path').sep);
  } catch (e) {}
  return 'ffmpeg';
}

/** Split a byte stream of back-to-back JPEGs into whole pictures */
function jpegSplitter(onFrame) {
  let buf = Buffer.alloc(0);
  return (chunk) => {
    buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;
    for (;;) {
      const start = buf.indexOf(Buffer.from([0xff, 0xd8]));
      if (start < 0) {
        buf = Buffer.alloc(0);
        return;
      }
      const end = buf.indexOf(Buffer.from([0xff, 0xd9]), start + 2);
      if (end < 0) {
        if (start > 0) buf = buf.subarray(start);
        if (buf.length > 4 * 1024 * 1024) buf = Buffer.alloc(0);
        return;
      }
      onFrame(Buffer.from(buf.subarray(start, end + 2)));
      buf = buf.subarray(end + 2);
    }
  };
}

function createCamVideo(opts = {}) {
  const bin = opts.ffmpeg || ffmpegPath();
  const now = opts.now || (() => Date.now());
  const readers = new Map(); // key -> reader
  const worked = new Map(); // ip:port -> path that gave pictures

  function urlsFor(ip, port, path, user, pass) {
    const login = user ? encodeURIComponent(user) + ':' + encodeURIComponent(pass || '') + '@' : '';
    const base = 'rtsp://' + login + ip + ':' + (port || 554);
    if (opts.urlsFor) return opts.urlsFor(ip, port, path);
    const first = [path, worked.get(ip + ':' + (port || 554))].filter(Boolean);
    return [...new Set([...first, ...PATHS])].map((p) => base + p);
  }

  function open(r) {
    if (r.stopped) return;
    const url = r.urls[r.which % r.urls.length];
    r.url = url;
    r.gotAny = false;
    const args = ['-hide_banner', '-loglevel', 'error', '-nostdin'];
    if (url.startsWith('rtsp:')) args.push('-rtsp_transport', 'tcp', '-timeout', '5000000');
    args.push('-fflags', 'nobuffer', '-flags', 'low_delay', '-i', url, '-an', '-vf', 'fps=10,scale=640:-2', '-q:v', '6', '-f', 'image2pipe', '-vcodec', 'mjpeg', 'pipe:1');
    let p;
    try {
      p = spawn(bin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      r.error = 'could not start the video reader (' + e.message + ')';
      return;
    }
    r.proc = p;
    r.err = '';
    p.stdout.on('data', jpegSplitter((f) => {
      r.frame = f;
      r.at = now();
      r.seq++;
      r.error = '';
      if (!r.gotAny) {
        r.gotAny = true;
        r.fails = 0;
        const path = url.replace(/^rtsp:\/\/[^/]+/, '');
        worked.set(r.ip + ':' + r.port, path);
      }
    }));
    p.stderr.setEncoding('utf8');
    p.stderr.on('data', (d) => {
      r.err = (r.err + d).slice(-400);
    });
    p.on('error', (e) => {
      r.error = e.code === 'ENOENT' ? 'the video reader (FFmpeg) is missing from this install' : 'video reader: ' + e.message;
    });
    p.on('close', () => {
      r.proc = null;
      if (r.stopped) return;
      if (!r.gotAny) {
        // this address gave nothing: try the next one
        r.fails++;
        const why = (r.err || '').trim().split('\n').pop() || 'no video';
        r.tried[url] = why.replace(/^\[[^\]]*\]\s*/, '').slice(0, 120);
        r.which++;
        if (r.fails >= r.urls.length) {
          r.error = 'no live video from the camera. Tried ' + Object.entries(r.tried).map(([u, w]) => u.replace(/^rtsp:\/\/[^/]+/, '') + ': ' + w).join('; ');
          r.fails = 0;
          r.tried = {};
        }
      }
      clearTimeout(r.retry);
      r.retry = setTimeout(() => open(r), r.gotAny ? 1000 : 600);
      if (r.retry.unref) r.retry.unref();
    });
  }

  function stop(key) {
    const r = readers.get(key);
    if (!r) return;
    r.stopped = true;
    clearTimeout(r.retry);
    clearTimeout(r.idle);
    if (r.proc) {
      try {
        r.proc.kill();
      } catch (e) {}
    }
    readers.delete(key);
  }

  function touch(r) {
    clearTimeout(r.idle);
    r.idle = setTimeout(() => stop(r.key), IDLE_MS);
    if (r.idle.unref) r.idle.unref();
  }

  /** The newest picture from a camera's live video: { ok, buf, seq } or { ok: false, error }. Starts the reader if needed. */
  async function frame(ip, port, path, waitMs = 6000, user = '', pass = '') {
    const host = String(ip || '');
    if (!opts.urlsFor && !isLocalIp(host)) return { ok: false, error: 'not a local address' };
    port = Number(port) || 554;
    if (!(port > 0 && port < 65536)) return { ok: false, error: 'bad port' };
    path = path ? String(path) : '';
    if (path && (!/^\/[A-Za-z0-9_.\-/]*(\?[A-Za-z0-9_&=.\-%]*)?$/.test(path) || path.includes('..'))) return { ok: false, error: 'not allowed' };
    const key = host + ':' + port + (path || '') + '|' + (user || '');
    let r = readers.get(key);
    if (!r) {
      r = { key, ip: host, port, urls: urlsFor(host, port, path, user, pass), which: 0, fails: 0, tried: {}, frame: null, at: 0, seq: 0, error: '', stopped: false };
      readers.set(key, r);
      open(r);
    }
    touch(r);
    const t0 = now();
    while (!r.frame || now() - r.at > 3000) {
      if (r.error && (!r.frame || now() - r.at > 3000)) return { ok: false, error: r.error };
      if (now() - t0 > waitMs) return { ok: false, error: r.error || 'the camera\'s live video has not started yet' };
      await new Promise((res) => setTimeout(res, 50));
    }
    return { ok: true, buf: r.frame, seq: r.seq, at: r.at, url: r.url.replace(/\/\/[^@/]*@/, '//') };
  }

  return {
    frame,
    stopAll() {
      [...readers.keys()].forEach(stop);
    },
    get count() {
      return readers.size;
    },
  };
}

module.exports = { createCamVideo, jpegSplitter, ffmpegPath };
