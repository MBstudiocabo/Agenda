// MB Studio · Servidor de avisos (Cloudflare Worker, plan gratuito)
//
// Qué hace: guarda la lista de recordatorios que le manda la app y, cada minuto,
// revisa si a alguno ya le toca. Si sí, le manda una NOTIFICACIÓN al iPhone de Melanne.
// Si en 10 minutos no lo ha enviado, le manda una segunda notificación.
// No manda WhatsApp: Melanne lo envía desde su propio WhatsApp con un toque.
// También guarda el RESPALDO CIFRADO de la app (no puede leerlo: solo Melanne tiene la contraseña).
//
// Necesita en Cloudflare:
//   - Un espacio KV enlazado con el nombre  AGENDA
//   - Un disparador programado (Cron Trigger):  * * * * *   (cada minuto)
// Las llaves de notificación y la clave de la app se crean solas al abrir /setup.

const ORIGEN_APP = 'https://mbstudiocabo.github.io';          // de dónde viene la app
const CONTACTO = 'https://mbstudiocabo.github.io/Agenda/';      // requerido por el estándar de notificaciones
const REPETIR_MIN = 10;                                         // minutos para la segunda notificación

/* ---------- utilidades ---------- */
const enc = new TextEncoder();
const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const ub64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
const cat = (...a) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const cors = {'Access-Control-Allow-Origin': ORIGEN_APP, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,X-Token', 'Access-Control-Max-Age': '86400'};
const json = (d, s = 200) => new Response(JSON.stringify(d), {status: s, headers: {...cors, 'Content-Type': 'application/json'}});
const html = (t, b) => new Response(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${t}</title><body style="font:18px/1.5 system-ui;max-width:560px;margin:40px auto;padding:0 16px"><h1 style="color:#50804e">${t}</h1>${b}</body>`, {headers: {'Content-Type': 'text/html;charset=utf-8'}});

/* ---------- llaves VAPID (se generan una sola vez y se guardan en KV) ---------- */
async function llaves(env) {
  let k = await env.AGENDA.get('vapid', 'json');
  if (!k) {
    const par = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, true, ['sign', 'verify']);
    k = {jwk: await crypto.subtle.exportKey('jwk', par.privateKey), pub: b64u(await crypto.subtle.exportKey('raw', par.publicKey))};
    await env.AGENDA.put('vapid', JSON.stringify(k));
  }
  return k;
}

/* ---------- Web Push: cifrado aes128gcm (RFC 8291) y firma VAPID (RFC 8292) ---------- */
async function hkdf(salt, ikm, info, len) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name: 'HKDF', hash: 'SHA-256', salt, info}, key, len * 8));
}
export async function cifrar(sub, texto) {
  const ua = ub64(sub.keys.p256dh), auth = ub64(sub.keys.auth);
  const efimera = await crypto.subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']);
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', efimera.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', ua, {name: 'ECDH', namedCurve: 'P-256'}, false, []);
  const secreto = new Uint8Array(await crypto.subtle.deriveBits({name: 'ECDH', public: uaKey}, efimera.privateKey, 256));
  const ikm = await hkdf(auth, secreto, cat(enc.encode('WebPush: info\0'), ua, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv: nonce}, key, cat(enc.encode(texto), new Uint8Array([2]))));
  return cat(salt, new Uint8Array([0, 0, 16, 0]), new Uint8Array([65]), asPub, ct);
}
export async function firmaVapid(endpoint, k) {
  const h = b64u(enc.encode(JSON.stringify({typ: 'JWT', alg: 'ES256'})));
  const c = b64u(enc.encode(JSON.stringify({aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: CONTACTO})));
  const key = await crypto.subtle.importKey('jwk', k.jwk, {name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign']);
  const firma = await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, key, enc.encode(h + '.' + c));
  return `vapid t=${h}.${c}.${b64u(firma)}, k=${k.pub}`;
}
async function notificar(env, sub, datos) {
  const k = await llaves(env);
  const r = await fetch(sub.endpoint, {
    method: 'POST',
    headers: {'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '3600', Urgency: 'high', Authorization: await firmaVapid(sub.endpoint, k)},
    body: await cifrar(sub, JSON.stringify(datos))
  });
  return r.status;
}
async function notificarATodos(env, datos) {
  const subs = await env.AGENDA.get('subs', 'json') || [];
  const res = [], muertas = [];
  for (const s of subs) {
    try { const st = await notificar(env, s, datos); res.push(st); if (st === 404 || st === 410) muertas.push(s.endpoint); }
    catch (e) { res.push('error'); }
  }
  if (muertas.length) await env.AGENDA.put('subs', JSON.stringify(subs.filter(s => !muertas.includes(s.endpoint))));
  return res;
}

/* ---------- revisión de cada minuto ---------- */
export async function revisar(env, ahora = Date.now()) {
  const lista = await env.AGENDA.get('sched', 'json') || [];
  if (!lista.length) return 0;
  let cambio = false, enviados = 0;
  for (const it of lista) {
    let msg = null;
    if (!it.n && it.at <= ahora && ahora - it.at < 2 * 36e5) { msg = {title: it.title, body: it.body}; it.n = ahora; }
    else if (it.n && !it.r && ahora - it.n >= REPETIR_MIN * 6e4) { msg = {title: '⏰ ' + it.title, body: 'Aún no lo envías. ' + it.body}; it.r = ahora; }
    if (msg) { cambio = true; enviados++; await notificarATodos(env, {...msg, url: it.url, tag: it.id}); }
  }
  const quedan = lista.filter(it => ahora - it.at < 3 * 36e5);
  if (cambio || quedan.length !== lista.length) await env.AGENDA.put('sched', JSON.stringify(quedan));
  return enviados;
}

/* ---------- direcciones del servidor ---------- */
export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, {headers: cors});
    if (!env.AGENDA) return html('Falta un paso', '<p>Todavía no está enlazado el espacio KV con el nombre <b>AGENDA</b>. Revisa la guía.</p>');

    if (u.pathname === '/' ) return html('Servidor de avisos MB Studio', '<p>✅ Funcionando.</p>');

    if (u.pathname === '/setup') {
      if (await env.AGENDA.get('token')) return html('Ya está configurado', '<p>La clave ya se creó antes. Si la perdiste, borra la entrada <b>token</b> del espacio KV y vuelve a abrir esta página.</p>');
      const t = b64u(crypto.getRandomValues(new Uint8Array(18)));
      await env.AGENDA.put('token', t);
      await llaves(env);
      return html('¡Listo! Esta es tu clave', `<p>Cópiala y pégala en la app, en <b>Ajustes → Notificaciones → Clave</b>.</p>
        <p style="font:700 22px ui-monospace,monospace;background:#ebf2e9;padding:14px;border-radius:10px;word-break:break-all">${t}</p>
        <p>Dirección del servidor para la app:</p><p style="font:600 17px ui-monospace,monospace;background:#ebf2e9;padding:14px;border-radius:10px;word-break:break-all">${u.origin}</p>
        <p style="color:#a33">Solo se muestra una vez. Guárdala (por ejemplo, en Notas).</p>`);
    }

    if (u.pathname === '/key') return json({key: (await llaves(env)).pub});

    const token = await env.AGENDA.get('token');
    if (!token || req.headers.get('X-Token') !== token) return json({error: 'Clave incorrecta'}, 401);
    if (req.method !== 'POST') return json({error: 'Método no permitido'}, 405);
    let body = {};
    try { body = await req.json(); } catch {}

    if (u.pathname === '/subscribe') {
      const s = body.subscription;
      if (!s?.endpoint || !s.keys?.p256dh || !s.keys?.auth) return json({error: 'Suscripción inválida'}, 400);
      const subs = (await env.AGENDA.get('subs', 'json') || []).filter(x => x.endpoint !== s.endpoint);
      subs.push({endpoint: s.endpoint, keys: s.keys});
      await env.AGENDA.put('subs', JSON.stringify(subs.slice(-5)));
      return json({ok: true});
    }

    if (u.pathname === '/schedule') {
      const viejos = new Map((await env.AGENDA.get('sched', 'json') || []).map(i => [i.id, i]));
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, 500).map(i => {
        const it = {id: String(i.id).slice(0, 80), at: +i.at, title: String(i.title || '').slice(0, 120), body: String(i.body || '').slice(0, 240), url: String(i.url || '').slice(0, 120)};
        const v = viejos.get(it.id);
        if (v && v.at === it.at) { if (v.n) it.n = v.n; if (v.r) it.r = v.r; }
        return it;
      }).filter(i => i.id && i.at);
      await env.AGENDA.put('sched', JSON.stringify(items));
      return json({ok: true, count: items.length});
    }

    // Respaldo en la nube: la app manda los datos YA CIFRADOS con la contraseña de Melanne.
    // Aquí solo se guardan (una copia por día, se borran solas a los 35 días).
    if (u.pathname === '/backup') {
      if (!body.ct || !body.salt || !body.iv) return json({error: 'Respaldo inválido'}, 400);
      const at = Date.now(), txt = JSON.stringify({v: body.v || 1, salt: body.salt, iv: body.iv, ct: body.ct, at});
      if (txt.length > 20e6) return json({error: 'Respaldo demasiado grande'}, 413);
      const dia = new Date(at - 7 * 36e5).toISOString().slice(0, 10);   // día en hora de Los Cabos
      await env.AGENDA.put('bk:' + dia, txt, {expirationTtl: 35 * 86400, metadata: {at, n: +body.n || 0, c: +body.c || 0, kb: Math.round(txt.length / 1024)}});
      return json({ok: true, at, dia});
    }
    if (u.pathname === '/backup/list') {
      const r = await env.AGENDA.list({prefix: 'bk:'});
      return json({items: r.keys.map(k => ({key: k.name, ...(k.metadata || {})})).sort((a, b) => (b.at || 0) - (a.at || 0))});
    }
    if (u.pathname === '/backup/get') {
      if (!/^bk:\d{4}-\d{2}-\d{2}$/.test(body.key || '')) return json({error: 'Copia inválida'}, 400);
      const txt = await env.AGENDA.get(body.key);
      return txt ? new Response(txt, {headers: {...cors, 'Content-Type': 'application/json'}}) : json({error: 'No existe esa copia'}, 404);
    }

    if (u.pathname === '/test') return json({ok: true, results: await notificarATodos(env, {title: 'MB Studio', body: '¡Las notificaciones funcionan! ✅', url: '#avisos', tag: 'prueba'})});

    return json({error: 'No encontrado'}, 404);
  },

  async scheduled(evento, env, ctx) {
    ctx.waitUntil(revisar(env));
  }
};
