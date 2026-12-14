'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { FtpClient, parseList } = require('../src/ftp');
const { createRecordings, describe, safeName, checkIsoBoxes } = require('../src/recordings');
const { createFakeFtp, fakeMp4 } = require('./fake-ftp');

const WRITE_VERBS = /^(DELE|RMD|MKD|STOR|STOU|APPE|RNFR|RNTO|SITE|CHMOD)\b/;
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'gsr-rec-'));
const until = async (fn, ms = 8000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error('timed out');
};

// Files laid out like the Duet 8 ISO test: an SSD called UNTITLED with program and ISO recordings
function duet8Files() {
  return {
    '/UNTITLED/videos 1/CC_PGM.mp4': fakeMp4(200000),
    '/UNTITLED/ISO_record/2026-12-05 10-30/PGM.mp4': fakeMp4(50000),
    '/UNTITLED/ISO_record/2026-12-05 10-30/CAM1.mp4': fakeMp4(40000),
    '/UNTITLED/ISO_record/2026-12-05 10-30/CAM1.wav': Buffer.alloc(3000, 3),
    '/UNTITLED/notes.bin': Buffer.alloc(10),
  };
}

test('LIST parsing: Unix and DOS styles, names with spaces', () => {
  const now = new Date(Date.UTC(2026, 11, 6));
  const u = parseList('drwxr-xr-x 1 root root 4096 Dec  5 12:42 videos 1\r\n-rw-r--r-- 1 root root 444930560 Dec  5 12:42 CC_PGM.mp4\r\n', now);
  assert.deepStrictEqual(u.map((e) => [e.name, e.type, e.size]), [['videos 1', 'dir', 4096], ['CC_PGM.mp4', 'file', 444930560]]);
  assert.strictEqual(u[1].mtime, Date.UTC(2026, 11, 5, 12, 42));
  const d = parseList('12-05-26  12:42PM       <DIR>          ISO_record\r\n12-05-26  09:05AM            1234 my file.wav\r\n');
  assert.deepStrictEqual(d.map((e) => [e.name, e.type, e.size]), [['ISO_record', 'dir', null], ['my file.wav', 'file', 1234]]);
});

test('the FTP client refuses anything that would change the switcher', async () => {
  const srv = await createFakeFtp(duet8Files());
  const c = new FtpClient();
  await c.connect('127.0.0.1', srv.port);
  for (const cmd of ['DELE /UNTITLED/notes.bin', 'STOR x', 'RNFR a', 'MKD x', 'RMD x', 'SITE CHMOD 777 x', 'APPE x']) {
    await assert.rejects(c.cmd(cmd), /only reads/);
  }
  // PASV gives a wrong address (10.9.8.7); the client must use the switcher's real address instead
  const list = await c.list('/UNTITLED');
  assert.ok(list.some((e) => e.name === 'videos 1' && e.type === 'dir'));
  c.close();
  await srv.close();
  assert.ok(!srv.log.some((l) => WRITE_VERBS.test(l)), 'no write command reached the server');
});

test('recording types and safe file names', () => {
  assert.strictEqual(describe('/UNTITLED/videos 1/CC_PGM.mp4').type, 'Program');
  const iso = describe('/UNTITLED/ISO_record/2026-12-05 10-30/CAM1.mp4');
  assert.strictEqual(iso.iso, true);
  assert.strictEqual(iso.session, 'UNTITLED/ISO_record/2026-12-05 10-30');
  assert.strictEqual(safeName('a:b*c?.mp4'), 'a_b_c_.mp4');
  assert.strictEqual(safeName('CON'), '_CON');
  assert.strictEqual(safeName('name. '), 'name');
});

test('scan finds recordings on every storage; download is verified and keeps the name', async () => {
  const files = duet8Files();
  const srv = await createFakeFtp(files, { noEpsv: true });
  const dest = tmp();
  const events = [];
  const rec = createRecordings({ settingsFile: path.join(dest, 's.json'), defaultDest: dest, broadcast: (e, d) => events.push(d), switcherBusy: () => ({ busy: false }) });
  rec.setSettings({ port: srv.port, organize: true });
  const r = await rec.scan('127.0.0.1');
  assert.strictEqual(r.ok, true);
  const cat = rec.state().catalog;
  assert.deepStrictEqual(cat.storages, ['UNTITLED']);
  assert.strictEqual(cat.files.length, 4, 'video and audio files only');
  const pgm = cat.files.find((f) => f.name === 'CC_PGM.mp4');
  assert.strictEqual(pgm.size, files['/UNTITLED/videos 1/CC_PGM.mp4'].length);

  // the whole ISO session (video + audio) in one go
  const session = cat.files.filter((f) => f.iso).map((f) => ({ path: f.path }));
  rec.queue({ ip: '127.0.0.1', files: [{ path: pgm.path }, ...session], switcherName: 'LIVESTREAM' });
  await until(() => rec.state().jobs.every((j) => j.state === 'done'));
  const jobs = rec.state().jobs;
  for (const j of jobs) {
    assert.ok(fs.existsSync(j.local), j.local);
    assert.ok(!fs.existsSync(j.local + '.part'));
    assert.ok(fs.readFileSync(j.local).equals(files[j.path]), 'same bytes as on the switcher: ' + j.path);
  }
  const pj = jobs.find((j) => j.name === 'CC_PGM.mp4');
  assert.match(pj.verified, /MP4 structure OK/);
  assert.ok(pj.local.includes(path.join('LIVESTREAM', '2026-12-05', 'UNTITLED', 'videos 1')), pj.local);
  assert.ok(events.length > 2, 'progress was shared with the screens');
  assert.ok(!JSON.stringify(events).includes('"pass"'), 'no password in anything sent to the screens');

  // same file again: skipped, nothing overwritten
  rec.queue({ ip: '127.0.0.1', files: [{ path: pgm.path }], switcherName: 'LIVESTREAM' });
  await until(() => rec.state().jobs.some((j) => j.state === 'skipped'));
  rec.stop();
  await srv.close();
  assert.ok(!srv.log.some((l) => WRITE_VERBS.test(l)));
});

test('a cut-off download resumes where it stopped', async () => {
  const files = { '/sdcard/rec.mp4': fakeMp4(300000) };
  const srv = await createFakeFtp(files, { dropOnce: '/sdcard/rec.mp4', mlsd: true });
  const dest = tmp();
  const rec = createRecordings({ settingsFile: path.join(dest, 's.json'), defaultDest: dest, switcherBusy: () => ({ busy: false }) });
  rec.setSettings({ port: srv.port, organize: false });
  await rec.scan('127.0.0.1');
  rec.queue({ ip: '127.0.0.1', files: [{ path: '/sdcard/rec.mp4' }] });
  const j = await until(() => rec.state().jobs.find((x) => x.state === 'done' || x.state === 'failed'), 15000);
  assert.strictEqual(j.state, 'done', j.error);
  assert.strictEqual(j.resumed, true);
  assert.ok(srv.log.some((l) => /^REST [1-9]/.test(l)), 'asked the switcher to carry on from an offset');
  assert.ok(fs.readFileSync(j.local).equals(files['/sdcard/rec.mp4']));
  rec.stop();
  await srv.close();
});

test('an existing different file is never overwritten', async () => {
  const files = { '/sdcard/a.wav': Buffer.alloc(5000, 9) };
  const srv = await createFakeFtp(files);
  const dest = tmp();
  fs.writeFileSync(path.join(dest, 'a.wav'), 'mine');
  const rec = createRecordings({ settingsFile: path.join(dest, 's.json'), defaultDest: dest, switcherBusy: () => ({ busy: false }) });
  rec.setSettings({ port: srv.port, organize: false });
  await rec.scan('127.0.0.1');
  rec.queue({ ip: '127.0.0.1', files: [{ path: '/sdcard/a.wav' }] });
  const j = await until(() => rec.state().jobs.find((x) => x.state === 'done'));
  assert.strictEqual(fs.readFileSync(path.join(dest, 'a.wav'), 'utf8'), 'mine');
  assert.strictEqual(path.basename(j.local), 'a (2).wav');
  rec.stop();
  await srv.close();
});

test('no copying while the switcher records; unfinished MP4s are not given their real name', async () => {
  const files = { '/sdcard/live.mp4': fakeMp4(5000, false) };
  const srv = await createFakeFtp(files);
  const dest = tmp();
  let busy = { busy: true, why: 'The switcher is recording.' };
  const rec = createRecordings({ settingsFile: path.join(dest, 's.json'), defaultDest: dest, switcherBusy: () => busy });
  rec.setSettings({ port: srv.port, organize: false });
  await rec.scan('127.0.0.1');
  rec.queue({ ip: '127.0.0.1', files: [{ path: '/sdcard/live.mp4' }] });
  let j = await until(() => rec.state().jobs.find((x) => x.state === 'waiting'));
  assert.match(j.error, /recording/);
  assert.ok(!srv.log.some((l) => l.startsWith('RETR')), 'nothing was read while recording');

  // not connected to this switcher: needs a "yes, it's stopped" first
  busy = { unknown: true };
  rec.retry(j.id);
  j = await until(() => rec.state().jobs.find((x) => x.state === 'waiting' && /can't check/.test(x.error)));
  busy = { busy: false };
  rec.retry(j.id, true);
  j = await until(() => rec.state().jobs.find((x) => x.state === 'failed'));
  assert.match(j.error, /unfinished/);
  assert.ok(!fs.existsSync(path.join(dest, 'live.mp4')), 'no finished-looking file');
  assert.ok(fs.existsSync(path.join(dest, 'live.mp4.part')), 'the copy is kept as .part');
  rec.stop();
  await srv.close();
});

test('MP4 structure check', () => {
  const d = tmp();
  const ok = path.join(d, 'ok.mp4');
  fs.writeFileSync(ok, fakeMp4(1000));
  assert.strictEqual(checkIsoBoxes(ok).ok, true);
  const cut = path.join(d, 'cut.mp4');
  fs.writeFileSync(cut, fakeMp4(1000).subarray(0, 900));
  assert.strictEqual(checkIsoBoxes(cut).ok, false);
});

test('stills: finds the picture folder and only ADDS new pictures', async () => {
  const { createStills } = require('../src/stills');
  const files = { '/UNTITLED/images/Welcome.png': Buffer.from([0x89, 0x50, 1, 2]), '/UNTITLED/videos 1/CC_PGM.mp4': fakeMp4(1000) };
  const srv = await createFakeFtp(files);
  const st = createStills({ login: () => ({ port: srv.port }) });
  assert.strictEqual((await st.upload('127.0.0.1', '/UNTITLED/videos 1', 'x.png', Buffer.from([0x89, 0x50, 0, 0]))).ok, false, 'not before the folder is found');
  const loc = await st.locate('127.0.0.1');
  assert.deepStrictEqual(loc.folders.map((f) => [f.dir, f.files.map((x) => x.name)]), [['/UNTITLED/images', ['Welcome.png']]]);
  assert.strictEqual((await st.upload('127.0.0.1', '/UNTITLED/videos 1', 'x.png', Buffer.from([0x89, 0x50, 0, 0]))).ok, false, 'only into the picture folder');
  assert.strictEqual((await st.upload('127.0.0.1', '/UNTITLED/images', 'x.png', Buffer.from('not a picture'))).ok, false, 'only PNG/JPEG');
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(5000, 1)]);
  const r = await st.upload('127.0.0.1', '/UNTITLED/images', 'Welcome.png', png);
  assert.strictEqual(r.ok, true, r.error);
  assert.strictEqual(r.path, '/UNTITLED/images/Welcome (2).png', 'an existing picture is never replaced');
  assert.ok(files['/UNTITLED/images/Welcome (2).png'].equals(png));
  assert.ok(files['/UNTITLED/images/Welcome.png'].length === 4, 'the old picture is untouched');
  assert.ok(!srv.log.some((l) => /^(DELE|RNFR|RNTO|RMD|MKD|APPE)\b/.test(l)));
  await srv.close();
});

test('four-input Duet style server: SD card as a shortcut, no LIST for names with spaces, empty folders', async () => {
  const files = {
    '/sdcard/videos 1/Sunday PGM.mp4': fakeMp4(120000),
    '/sdcard/videos 2/.keep': Buffer.alloc(1),
    '/sdcard/empty/x/.hidden': Buffer.alloc(1),
  };
  const srv = await createFakeFtp(files, { noEpsv: true, duet: true });
  const dest = tmp();
  const rec = createRecordings({ settingsFile: path.join(dest, 's.json'), defaultDest: dest, broadcast: () => {}, switcherBusy: () => ({ busy: false }) });
  rec.setSettings({ port: srv.port });
  const r = await rec.scan('127.0.0.1');
  assert.strictEqual(r.ok, true, JSON.stringify(rec.state().catalog.log));
  const cat = rec.state().catalog;
  assert.deepStrictEqual(cat.storages, ['sdcard'], 'the shortcut is followed');
  assert.strictEqual(cat.files.length, 1, JSON.stringify(cat.log));
  assert.strictEqual(cat.files[0].path, '/sdcard/videos 1/Sunday PGM.mp4');
  assert.ok(cat.log.some((l) => /sdcard \(shortcut\)/.test(l)), 'the Details box says what was found');
  rec.queue({ ip: '127.0.0.1', files: [{ path: cat.files[0].path }], switcherName: 'LOUNGE' });
  await until(() => rec.state().jobs.every((j) => j.state === 'done' || j.state === 'failed'));
  const j = rec.state().jobs[0];
  assert.strictEqual(j.state, 'done', j.error);
  assert.ok(fs.readFileSync(j.local).equals(files['/sdcard/videos 1/Sunday PGM.mp4']));
  rec.stop();
  await srv.close();
  assert.ok(!srv.log.some((l) => WRITE_VERBS.test(l)), 'read only');
});

test('browse opens one folder at a time, hides system folders and finds ISO_record', async () => {
  const files = {
    '/UNTITLED/ISO_record/CC/CAM1.mp4': fakeMp4(30000),
    '/UNTITLED/ISO_record/CC/PGM.mp4': fakeMp4(20000),
    '/UNTITLED/ISO_record/CC_2/CAM1.mp4': fakeMp4(25000),
    '/UNTITLED/ISO_record/12-13-26/CC_3/CAM2.mp4': fakeMp4(10000),
    '/UNTITLED/$RECYCLE.BIN/x.mp4': fakeMp4(1000),
    '/UNTITLED/System Volume Information/IndexerVolumeGuid': Buffer.alloc(5),
  };
  const srv = await createFakeFtp(files);
  const dest = tmp();
  const rec = createRecordings({ settingsFile: path.join(dest, 's.json'), defaultDest: dest, switcherBusy: () => ({ busy: false }) });
  rec.setSettings({ port: srv.port });
  const top = await rec.browse('127.0.0.1', '/');
  assert.strictEqual(top.ok, true);
  assert.strictEqual(top.iso, '/UNTITLED/ISO_record');
  const drive = await rec.browse('127.0.0.1', '/UNTITLED');
  assert.deepStrictEqual(drive.entries.map((e) => e.name), ['ISO_record'], 'recycle bin and system folders are hidden');
  const iso = await rec.browse('127.0.0.1', '/UNTITLED/ISO_record');
  assert.deepStrictEqual(iso.entries.map((e) => [e.name, e.type]).sort(), [['12-13-26', 'dir'], ['CC', 'dir'], ['CC_2', 'dir']]);
  const cc = await rec.browse('127.0.0.1', '/UNTITLED/ISO_record/CC/');
  assert.deepStrictEqual(cc.entries.map((e) => [e.name, e.type, e.size]).sort(), [['CAM1.mp4', 'file', files['/UNTITLED/ISO_record/CC/CAM1.mp4'].length], ['PGM.mp4', 'file', files['/UNTITLED/ISO_record/CC/PGM.mp4'].length]]);
  assert.strictEqual((await rec.browse('127.0.0.1', '/UNTITLED/../etc')).ok, false);
  rec.stop();
  await srv.close();
  assert.ok(!srv.log.some((l) => WRITE_VERBS.test(l)));
});

test('downloading a whole folder copies every file inside it, folders kept', async () => {
  const files = {
    '/UNTITLED/ISO_record/CC/CAM1.mp4': fakeMp4(30000),
    '/UNTITLED/ISO_record/CC/PGM.mp4': fakeMp4(20000),
    '/UNTITLED/ISO_record/CC/audio/MIC.wav': Buffer.alloc(4000, 1),
    '/UNTITLED/ISO_record/CC_2/CAM1.mp4': fakeMp4(25000),
  };
  const srv = await createFakeFtp(files);
  const dest = tmp();
  const rec = createRecordings({ settingsFile: path.join(dest, 's.json'), defaultDest: dest, switcherBusy: () => ({ busy: false }) });
  rec.setSettings({ port: srv.port, organize: false });
  const q = rec.queue({ ip: '127.0.0.1', dirs: [{ path: '/UNTITLED/ISO_record/CC' }, '/UNTITLED/ISO_record/CC_2'] });
  assert.strictEqual(q.ok, true);
  assert.strictEqual(q.added, 2);
  await until(() => {
    const j = rec.state().jobs;
    return j.length === 6 && j.every((x) => ['done', 'skipped', 'failed'].includes(x.state));
  }, 15000);
  const jobs = rec.state().jobs;
  assert.ok(jobs.every((x) => x.state === 'done'), JSON.stringify(jobs.map((x) => [x.name, x.state, x.error])));
  assert.strictEqual(fs.readFileSync(path.join(dest, 'CC', 'CAM1.mp4')).length, files['/UNTITLED/ISO_record/CC/CAM1.mp4'].length);
  assert.strictEqual(fs.readFileSync(path.join(dest, 'CC', 'PGM.mp4')).length, files['/UNTITLED/ISO_record/CC/PGM.mp4'].length);
  assert.strictEqual(fs.readFileSync(path.join(dest, 'CC', 'audio', 'MIC.wav')).length, 4000);
  assert.strictEqual(fs.readFileSync(path.join(dest, 'CC_2', 'CAM1.mp4')).length, files['/UNTITLED/ISO_record/CC_2/CAM1.mp4'].length, 'same file name in another folder is not mixed up');
  rec.stop();
  await srv.close();
});
