/**
 * Database backups (SQLite only).
 *
 * - Nightly: once a day, from 03:00 India time, a copy of the whole database
 *   is saved next to it in data/backups/ (on the same volume) as
 *   ecovoltx-YYYY-MM-DD.db. The last BACKUP_KEEP_DAYS copies (default 7)
 *   are kept. This covers bad changes or a damaged file, not loss of the
 *   volume itself.
 * - Download: super admins can download a fresh copy (or a nightly one) from
 *   the admin portal and keep it outside the server.
 *
 * Copies use SQLite's online backup, so the app keeps running while they
 * are made and every copy is consistent. With a hosted Postgres database
 * (DATABASE_URL) this service is off; use the host's backups instead.
 */

const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Database = require('better-sqlite3');
const db = require('../db/knex');
const localTime = require('../utils/localTime');

const KEEP = Math.max(1, parseInt(process.env.BACKUP_KEEP_DAYS, 10) || 7);
const NIGHTLY_HOUR = 3; // 03:00 India time, when hardly anyone is charging
const FILE_RE = /^ecovoltx-(\d{4}-\d{2}-\d{2})\.db$/;

function dbFile() {
  const conf = db.client.config;
  if (conf.client !== 'better-sqlite3') return null;
  return conf.connection.filename;
}

function enabled() {
  return Boolean(dbFile());
}

function backupDir() {
  return path.join(path.dirname(dbFile()), 'backups');
}

/** Copy the live database to dest, consistently, without stopping the app */
async function snapshot(dest) {
  const source = new Database(dbFile(), { fileMustExist: true });
  try {
    await source.backup(dest);
  } finally {
    source.close();
  }
}

/** Nightly copies, newest first */
function listBackups() {
  if (!enabled()) return [];
  const dir = backupDir();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((name) => FILE_RE.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(dir, name));
      return { name, date: FILE_RE.exec(name)[1], size: stat.size, saved_at: stat.mtime.toISOString() };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

function prune() {
  for (const old of listBackups().slice(KEEP)) {
    fs.unlinkSync(path.join(backupDir(), old.name));
  }
}

/**
 * Save today's nightly copy if it isn't there yet. Returns the file name,
 * or null when there was nothing to do.
 */
async function runNightly(now = new Date()) {
  if (!enabled()) return null;
  const dir = backupDir();
  fs.mkdirSync(dir, { recursive: true });
  const name = `ecovoltx-${localTime.today(now)}.db`;
  const file = path.join(dir, name);
  if (fs.existsSync(file)) return null;

  // Write to a temporary name first so a half-written copy is never listed
  const partial = `${file}.part`;
  await snapshot(partial);
  fs.renameSync(partial, file);
  prune();
  return name;
}

/** Path of a nightly copy by its file name, or null for anything else */
function nightlyPath(name) {
  if (!enabled() || !FILE_RE.test(String(name))) return null;
  const file = path.join(backupDir(), name);
  return fs.existsSync(file) ? file : null;
}

/** A fresh copy in the temp folder, for downloading. The caller deletes it */
async function createDownload() {
  const file = path.join(os.tmpdir(), `ecovoltx-download-${crypto.randomBytes(6).toString('hex')}.db`);
  await snapshot(file);
  return file;
}

let timer = null;

/** Check every hour; save the day's copy once it is 03:00 or later in India */
function start() {
  if (!enabled()) {
    console.log('[Backups] Off: the database is not SQLite. Use the database host\'s backups.');
    return;
  }
  const tick = async () => {
    if (localTime.hour() < NIGHTLY_HOUR) return;
    try {
      const name = await runNightly();
      if (name) console.log(`[Backups] Saved ${name} (keeping the last ${KEEP})`);
    } catch (err) {
      console.error('[Backups] Nightly backup failed:', err.message);
    }
  };
  setTimeout(tick, 15 * 1000).unref();
  timer = setInterval(tick, 60 * 60 * 1000);
  timer.unref();
}

module.exports = { KEEP, NIGHTLY_HOUR, enabled, listBackups, runNightly, nightlyPath, createDownload, start };
