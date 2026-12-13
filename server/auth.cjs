'use strict';
/* Clave del panel DEV: hash scrypt + sal en data/config.json. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function configPath(dataDir) { return path.join(dataDir, 'config.json'); }

function readConfig(dataDir) {
  try { return JSON.parse(fs.readFileSync(configPath(dataDir), 'utf8')) || {}; } catch (_) { return {}; }
}
function writeConfig(dataDir, cfg) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = configPath(dataDir);
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, maxmem: 64 * 1024 * 1024 });
  return { algo: 'scrypt', N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p, salt: salt.toString('base64'), hash: hash.toString('base64'), updatedAt: new Date().toISOString() };
}

function verifyPassword(password, rec) {
  if (!rec || rec.algo !== 'scrypt' || !rec.salt || !rec.hash) return false;
  const expected = Buffer.from(rec.hash, 'base64');
  let got;
  try {
    got = crypto.scryptSync(String(password), Buffer.from(rec.salt, 'base64'), expected.length, { N: rec.N, r: rec.r, p: rec.p, maxmem: 64 * 1024 * 1024 });
  } catch (_) { return false; }
  return got.length === expected.length && crypto.timingSafeEqual(got, expected);
}

function setPassword(dataDir, password) {
  if (typeof password !== 'string' || password.length < 10) throw new Error('La clave tiene que tener al menos 10 caracteres.');
  const cfg = readConfig(dataDir);
  cfg.admin = hashPassword(password);
  writeConfig(dataDir, cfg);
}

module.exports = { readConfig, writeConfig, hashPassword, verifyPassword, setPassword };
