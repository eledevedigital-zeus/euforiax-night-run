// Compatibilidad: el servidor ahora vive en server/server.cjs (juego + API + panel /admin). Uso: node servidor.cjs  (puerto 4180 o PORT)
require('./server/server.cjs').start().catch(e => { console.error(e.message); process.exitCode = 1; });
