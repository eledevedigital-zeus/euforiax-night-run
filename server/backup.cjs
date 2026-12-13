'use strict';
/* Copia de seguridad de la base, aunque el servidor esté andando.
   Uso: node server/backup.cjs [carpeta-destino]   (por defecto data/backups) */
const path = require('node:path');
const fs = require('node:fs');
const { DatabaseSync, backup } = require('node:sqlite');

const dataDir = path.resolve(process.env.VS_DATA_DIR || path.join(__dirname, '..', 'data'));
const outDir = path.resolve(process.argv[2] || path.join(dataDir, 'backups'));
const src = path.join(dataDir, 'efx-night-run.db');
if (!fs.existsSync(src)) { console.error('No encontré la base en ' + src); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
const dest = path.join(outDir, 'efx-night-run-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.db');
const db = new DatabaseSync(src, { readOnly: true });
backup(db, dest).then(() => { db.close(); console.log('Copia lista: ' + dest); }, e => { db.close(); console.error(e.message); process.exitCode = 1; });
