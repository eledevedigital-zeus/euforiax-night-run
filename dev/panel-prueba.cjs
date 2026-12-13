// Panel con datos de mentira para mirarlo: node dev/panel-prueba.cjs (puerto 4199, clave: clave-de-prueba-123)
const fs = require('fs'), os = require('os'), path = require('path'), auth = require('../server/auth.cjs'), { start } = require('../server/server.cjs');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'vans-panel-')); auth.setPassword(d, 'clave-de-prueba-123');
start({ port: 4199, host: '127.0.0.1', dataDir: d }).then(s => { s.db.importCodes('ar', 1, ['ENVIO-0001', 'ENVIO-0002'], 'prueba'); console.log(s.url); });
setTimeout(() => process.exit(0), 600000);
