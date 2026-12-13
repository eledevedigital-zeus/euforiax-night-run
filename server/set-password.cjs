'use strict';
/* Fija la clave del panel DEV (/admin).
   Uso:  node server/set-password.cjs
   (pide la clave dos veces sin mostrarla). También acepta la clave por la variable VS_NEW_PASSWORD
   o por entrada estándar (echo ... | node server/set-password.cjs). Carpeta de datos: VS_DATA_DIR o ./data */
const path = require('node:path');
const readline = require('node:readline');
const auth = require('./auth.cjs');

const dataDir = path.resolve(process.env.VS_DATA_DIR || path.join(__dirname, '..', 'data'));

function done(pw) {
  try {
    auth.setPassword(dataDir, pw);
    console.log('Listo: clave guardada en ' + path.join(dataDir, 'config.json') + '. Las sesiones abiertas del panel se cierran solas.');
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}

function askHidden(question) {
  return new Promise(resolve => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = function (s) { if (s.indexOf(question) === 0) rl.output.write(question); };
    rl.question(question, answer => { rl.close(); process.stdout.write('\n'); resolve(answer); });
  });
}

(async function main() {
  if (process.env.VS_NEW_PASSWORD) return done(process.env.VS_NEW_PASSWORD);
  if (!process.stdin.isTTY) {
    let buf = '';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) buf += chunk;
    return done(buf.replace(/\r?\n$/, ''));
  }
  const a = await askHidden('Nueva clave del panel (mínimo 10 caracteres): ');
  const b = await askHidden('Repetila: ');
  if (a !== b) { console.error('No coinciden. No se cambió nada.'); process.exitCode = 1; return; }
  done(a);
})();
