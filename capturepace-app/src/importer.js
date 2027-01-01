// Copies the planned files, checks each copy, makes the optional backup copy,
// and reports progress. Originals on the card are never changed or deleted.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const readline = require('readline');

function sameSize(file, size) {
  try { return fs.statSync(file).size === size; } catch (e) { return false; }
}

// Picks a free file name: DSC_0001.NEF, DSC_0001 (2).NEF, ...
function freeName(dest, taken) {
  let candidate = dest;
  const ext = path.extname(dest);
  const base = dest.slice(0, dest.length - ext.length);
  for (let n = 2; taken.has(candidate.toLowerCase()) || fs.existsSync(candidate); n++) candidate = `${base} (${n})${ext}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}

// items: [{src, dest, size, date, key}]
// Returns items marked {skip:true} where an identical file is already there.
function resolveDestinations(items) {
  const taken = new Set();
  return items.map((it) => {
    if (sameSize(it.dest, it.size) && !taken.has(it.dest.toLowerCase())) {
      taken.add(it.dest.toLowerCase());
      return Object.assign({}, it, { skip: true });
    }
    return Object.assign({}, it, { dest: freeName(it.dest, taken) });
  });
}

function setTimes(file, date) {
  if (!date) return;
  const t = new Date(date);
  if (!Number.isNaN(t.getTime())) { try { fs.utimesSync(file, t, t); } catch (e) { /* not important */ } }
}

class Importer {
  constructor({ source, helper, mainFolder, backupFolder, onProgress }) {
    this.source = source;
    this.helper = helper;
    this.mainFolder = mainFolder;
    this.backupFolder = backupFolder;
    this.onProgress = onProgress || (() => {});
    this.cancelled = false;
    this.child = null;
  }

  cancel() {
    this.cancelled = true;
    if (this.child) { try { this.child.kill(); } catch (e) { /* already gone */ } }
  }

  backupPathFor(dest) {
    if (!this.backupFolder) return null;
    return path.join(this.backupFolder, path.relative(this.mainFolder, dest));
  }

  backup(item) {
    const b = this.backupPathFor(item.dest);
    if (!b) return true;
    try {
      if (sameSize(b, item.size)) return true;
      fs.mkdirSync(path.dirname(b), { recursive: true });
      fs.copyFileSync(item.dest, b + '.part');
      fs.renameSync(b + '.part', b);
      setTimes(b, item.date);
      return sameSize(b, item.size);
    } catch (e) {
      return false;
    }
  }

  // Copies each item once and reports how it went.
  async copy(items, report) {
    if (this.source.kind === 'drive') {
      for (const item of items) {
        if (this.cancelled) break;
        try {
          fs.mkdirSync(path.dirname(item.dest), { recursive: true });
          await fs.promises.copyFile(item.src, item.dest + '.part');
          fs.renameSync(item.dest + '.part', item.dest);
          const ok = sameSize(item.dest, item.size);
          report(item, ok, ok ? '' : 'Copy size did not match the card');
        } catch (e) {
          try { fs.unlinkSync(item.dest + '.part'); } catch (err) { /* nothing to clean */ }
          report(item, false, e.message);
        }
      }
    } else if (items.length) {
      const planFile = path.join(os.tmpdir(), `capturepace-plan-${Date.now()}.json`);
      fs.writeFileSync(planFile, JSON.stringify(items.map((i) => ({ src: i.src, dest: i.dest }))), 'utf8');
      await new Promise((resolve) => {
        const child = spawn(this.helper.exe, ['copy', this.source.deviceId, planFile], { windowsHide: true });
        this.child = child;
        const seen = new Set();
        readline.createInterface({ input: child.stdout }).on('line', (line) => {
          let msg;
          try { msg = JSON.parse(line); } catch (e) { return; }
          const item = items[msg.index];
          if (!item || seen.has(msg.index)) return;
          if (msg.type === 'copied') {
            seen.add(msg.index);
            const ok = sameSize(item.dest, item.size) || !item.size;
            report(item, ok, ok ? '' : 'Copy size did not match the camera');
          } else if (msg.type === 'failed') {
            seen.add(msg.index);
            report(item, false, msg.message);
          }
        });
        child.on('close', () => {
          items.forEach((item, i) => { if (!seen.has(i) && !this.cancelled) report(item, false, 'The camera disconnected'); });
          resolve();
        });
        child.on('error', () => resolve());
      });
      this.child = null;
      try { fs.unlinkSync(planFile); } catch (e) { /* already gone */ }
    }
  }

  async run(items) {
    const plan = resolveDestinations(items);
    const result = { copied: 0, skipped: 0, failed: [], backupFailed: 0, bytes: 0, doneKeys: [], doneItems: [], cancelled: false };
    const total = plan.length;
    let done = 0;
    const finishOne = (item, ok, message) => {
      done++;
      if (ok) {
        if (item.skip) result.skipped++; else { result.copied++; result.bytes += item.size || 0; setTimes(item.dest, item.date); }
        if (this.backupFolder && !this.backup(item)) result.backupFailed++;
        result.doneKeys.push(item.key);
        result.doneItems.push({ key: item.key, dest: item.dest, date: item.date, eventIndex: item.eventIndex });
      } else {
        result.failed.push({ name: path.basename(item.src.replace(/\\/g, '/')), message });
      }
      this.onProgress({ done, total, file: path.basename(item.dest), eventIndex: item.eventIndex });
    };

    const toCopy = [];
    for (const item of plan) {
      if (item.skip) finishOne(item, true);
      else toCopy.push(item);
    }

    // Anything that doesn't copy gets two more tries before it's reported.
    let left = toCopy;
    for (let attempt = 1; left.length && !this.cancelled && attempt <= 3; attempt++) {
      if (attempt > 1) await new Promise((r) => setTimeout(r, 1000 * attempt));
      const retry = [];
      const last = attempt === 3;
      if (attempt > 1) {
        // It may have landed after all; if it only half landed, clear our own copy and start that one over.
        left = left.filter((item) => {
          if (item.size && sameSize(item.dest, item.size)) { finishOne(item, true); return false; }
          try { fs.unlinkSync(item.dest); } catch (e) { /* not there */ }
          return true;
        });
      }
      await this.copy(left, (item, ok, message) => { if (ok || last) finishOne(item, ok, message); else retry.push(item); });
      left = retry;
    }
    result.cancelled = this.cancelled;
    return result;
  }
}

module.exports = { Importer, resolveDestinations, freeName };
