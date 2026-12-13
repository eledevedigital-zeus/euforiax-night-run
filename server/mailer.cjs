'use strict';
/* Envío del mail con el cupón. Proveedores: 'none' (deja registro en data/mail.log), 'smtp' (nodemailer si está instalado), 'webhook'. */
const fs = require('node:fs');
const path = require('node:path');

function fill(tpl, vars) {
  return String(tpl || '').replace(/\{(nombre|codigo|beneficio|sitio)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])));
}
function escHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* msg = {to, name, code, benefit, site, lang} */
function render(mail, msg) {
  const lang = msg.lang === 'en' ? 'en' : 'es';
  const vars = { nombre: msg.name, codigo: msg.code, beneficio: msg.benefit, sitio: msg.site };
  const subject = fill((mail.subject || {})[lang] || (mail.subject || {}).es, vars).replace(/[\r\n]+/g, ' ');
  const text = fill((mail.body || {})[lang] || (mail.body || {}).es, vars);
  const htmlVars = {};
  for (const k of Object.keys(vars)) htmlVars[k] = escHtml(vars[k] == null ? '' : vars[k]);
  htmlVars.codigo = '<strong style="font-size:22px;letter-spacing:2px">' + htmlVars.codigo + '</strong>';
  const htmlBody = fill(escHtml((mail.body || {})[lang] || (mail.body || {}).es), htmlVars)
    .replace(/\r?\n/g, '<br>');
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#111">' + htmlBody + '</div>';
  return { subject, text, html, lang };
}

// API transaccional de icomm (icommkt.com/developers/transactional-api): POST /email con cabecera X-Trx-Api-Key
const ICOMM_URL = 'https://api.trx.icommarketing.com/email';
/* Cuerpo JSON libre: se reemplaza cada {campo} DENTRO de los textos, así ningún dato puede romper el JSON. */
function fillJson(tpl, vars) {
  let o; try { o = JSON.parse(tpl); } catch (_) { throw new Error('El cuerpo de la API no es un JSON válido.'); }
  const walk = v => typeof v === 'string' ? v.replace(/\{(para|nombre|codigo|beneficio|sitio|idioma|asunto|texto|html|remitente|responder)\}/g, (_, k) => (vars[k] == null ? '' : String(vars[k])))
    : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)])) : v;
  return JSON.stringify(walk(o));
}

function withTimeout(p, ms, label) {
  let t;
  return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error(label + ': tardó más de ' + ms / 1000 + ' s')), ms); })])
    .finally(() => clearTimeout(t));
}

function create(dataDir) {
  const logFile = path.join(dataDir, 'mail.log');
  let transport = null, transportKey = '';

  async function send(mail, msg) {
    const r = render(mail, msg);
    const provider = mail.provider || 'none';
    if (provider === 'none') {
      const line = JSON.stringify({ at: new Date().toISOString(), provider: 'none', to: msg.to, subject: r.subject, text: r.text }) + '\n';
      await fs.promises.appendFile(logFile, line, { mode: 0o600 });
      return { ok: true, provider };
    }
    if (provider === 'smtp') {
      let nodemailer;
      try { nodemailer = require('nodemailer'); } catch (_) {
        throw new Error('Para enviar por SMTP falta instalar nodemailer: en la carpeta del juego corré «npm install nodemailer» y reiniciá el servidor.');
      }
      const s = mail.smtp || {};
      if (!s.host) throw new Error('Falta el servidor SMTP (host).');
      const key = JSON.stringify([s.host, s.port, s.secure, s.user, s.pass]);
      if (!transport || key !== transportKey) {
        transport = nodemailer.createTransport({
          host: s.host, port: Number(s.port) || 587, secure: !!s.secure,
          auth: s.user ? { user: s.user, pass: s.pass } : undefined,
          connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000
        });
        transportKey = key;
      }
      await withTimeout(transport.sendMail({ from: mail.from, replyTo: mail.replyTo || undefined, to: msg.to, subject: r.subject, text: r.text, html: r.html }), 15000, 'SMTP');
      return { ok: true, provider };
    }
    if (provider === 'webhook') {
      const w = mail.webhook || {};
      if (!w.url) throw new Error('Falta la dirección (URL) del webhook.');
      const headers = { 'Content-Type': 'application/json', 'User-Agent': 'vans-spot-mailer' };
      if (w.secret) headers[w.headerName || 'X-Webhook-Secret'] = w.secret;
      const body = JSON.stringify({ to: msg.to, name: msg.name, code: msg.code, benefit: msg.benefit, site: msg.site, lang: r.lang, subject: r.subject, text: r.text, html: r.html, from: mail.from });
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10000);
      try {
        const res = await fetch(w.url, { method: 'POST', headers, body, signal: ctrl.signal, redirect: 'error' });
        if (!res.ok) throw new Error('El webhook respondió ' + res.status);
      } catch (e) {
        throw new Error(e.name === 'AbortError' ? 'El webhook tardó más de 10 s' : e.message);
      } finally { clearTimeout(t); }
      return { ok: true, provider };
    }
    if (provider === 'icomm' || provider === 'api') {
      const a = mail.api || {}, isIcomm = provider === 'icomm';
      const url = isIcomm ? (a.url || ICOMM_URL) : a.url;
      if (!url) throw new Error('Falta la dirección (URL) de la API.');
      if (!a.key && isIcomm) throw new Error('Falta la clave (API Key) de icomm.');
      const headers = { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'vans-spot-mailer' };
      if (a.key) headers[isIcomm ? 'X-Trx-Api-Key' : (a.headerName || 'Authorization')] = (isIcomm ? '' : (a.prefix ? a.prefix.trim() + ' ' : '')) + a.key;
      let body;
      if (isIcomm) {
        const o = { From: mail.from, To: msg.to, Subject: r.subject, Tag: 'vans-spot', HtmlBody: r.html, TextBody: r.text };
        if (mail.replyTo) o.ReplyTo = mail.replyTo;
        body = JSON.stringify(o);
      } else body = fillJson(a.body, { para: msg.to, nombre: msg.name, codigo: msg.code, beneficio: msg.benefit, sitio: msg.site, idioma: r.lang, asunto: r.subject, texto: r.text, html: r.html, remitente: mail.from, responder: mail.replyTo || '' });
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 12000);
      try {
        const res = await fetch(url, { method: 'POST', headers, body, signal: ctrl.signal, redirect: 'error' });
        const txt = (await res.text()).slice(0, 4000);
        if (!res.ok) throw new Error('El servicio de mail respondió ' + res.status + (txt ? ': ' + txt.replace(/\s+/g, ' ').slice(0, 160) : ''));
        if (isIcomm) { let j = null; try { j = JSON.parse(txt); } catch (_) { /* sin cuerpo */ } const d = j && (j.data || j); if (d && d.ErrorCode) throw new Error('icomm rechazó el envío: ' + (d.Message || d.ErrorCode)); }
      } catch (e) { throw new Error(e.name === 'AbortError' ? 'El servicio de mail tardó más de 12 s' : e.message); } finally { clearTimeout(t); }
      return { ok: true, provider };
    }
    throw new Error('Proveedor de mail desconocido: ' + provider);
  }
  return { send, render };
}

module.exports = { create, render, fill, fillJson, ICOMM_URL };
