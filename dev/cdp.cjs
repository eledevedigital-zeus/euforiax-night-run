// Chrome sin ventana por CDP, sin dependencias. const {open}=require('./cdp.cjs')
const { spawn } = require('node:child_process'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const CH = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
exports.open = async function (url, o = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsc-')), w = o.w || 1280, h = o.h || 720;
  const p = spawn(CH, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--autoplay-policy=no-user-gesture-required', `--window-size=${w},${h}`, 'about:blank'], { stdio: 'ignore' });
  let port; for (let i = 0; i < 80 && !port; i++) { await new Promise(r => setTimeout(r, 150)); try { port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch (_) { } }
  const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let id = 0; const wait = {}, errors = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && wait[m.id]) { wait[m.id](m); delete wait[m.id]; }
    if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
    if (m.method === 'Runtime.consoleAPICalled' && /error|warn/.test(m.params.type)) errors.push(m.params.type + ': ' + m.params.args.map(a => a.value || a.description).join(' ').slice(0, 400)); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; wait[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Runtime.enable'); await send('Page.enable'); await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: o.dpr || 1, mobile: !!o.mobile });
  if (o.mobile) { await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await send('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' }); }
  await send('Page.navigate', { url }); await new Promise(r => setTimeout(r, o.wait || 3500));
  return { errors, send,
    ev: async s => { const r = await send('Runtime.evaluate', { expression: s, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 900)); return r.result.result.value; },
    shot: async f => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); },
    close: async () => { await Promise.race([send('Browser.close'), new Promise(r => setTimeout(r, 1500))]); try { p.kill(); } catch (_) { } setTimeout(() => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { } }, 800); } };
};
