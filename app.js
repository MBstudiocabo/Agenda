/* Agenda Melanne — app web (PWA) de código abierto.
   Todo se guarda en el teléfono (localStorage). Sin servidor, sin suscripción.
   Estructura:
     1. Utilidades y datos       5. Vista Clientas
     2. Clima (Open-Meteo)        6. Vista Avisos (WhatsApp)
     3. Mensajes de WhatsApp      7. Vista Resumen
     4. Vista Agenda              8. Vista Ajustes / importar / respaldo
*/
{
'use strict';

/* ============ 1. UTILIDADES Y DATOS ============ */
const $ = s => document.querySelector(s);
const KEY = 'agendaMelanne.v1', WKEY = 'agendaMelanne.clima';
const DIAS = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const DC = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const LUGARES = {
  cabo: {n:'Cabo San Lucas', lat:22.8905, lon:-109.9167},
  sjc:  {n:'San José del Cabo', lat:23.0629, lon:-109.7028},
  corr: {n:'Corredor turístico', lat:22.9600, lon:-109.8000}
};
const STATUS = {
  agendada:   {t:'Por confirmar', c:'st-ag'},
  confirmada: {t:'Confirmada', c:'st-ok'},
  completada: {t:'Atendida', c:'st-done'},
  cancelada:  {t:'Cancelada', c:'st-x'},
  noasistio:  {t:'No asistió', c:'st-x'}
};
const VIVAS = ['agendada','confirmada'];

/* Tipos de mensaje. "inicio" = cuándo se vuelve pendiente de enviar. */
const KINDS = {
  politica:  'Confirmación con política de cancelación',
  agendada:  'Confirmación de cita',
  dia_antes: 'Recordatorio un día antes',
  dia:       'Recordatorio 8:00 a.m.',
  h4:        'Recordatorio 4 horas antes',
  h1:        'Recordatorio 1 hora antes',
  m20:       'Recordatorio 20 minutos antes',
  cancelada: 'Aviso de cancelación',
  toca:      'Le toca retoque'
};
const TPL = {
  // Mensaje de Melanne
  politica: '{saludo}, {nombre} 💕\n¿Confirmas tu cita de pestañas {cuando} a las {hora}?\nRecuerda que el tiempo de todas es valioso, por eso trata de cancelar tu cita con 6 hrs de anticipación; de no ser así, cita cancelada a destiempo, se cobrará una penalización.\nGracias por tu preferencia.\n— {duena}, {negocio}',
  agendada: 'Hola {nombre} 💕 Te escribe {duena} de {negocio}.\nTu cita de {servicio} quedó agendada para el {fecha} a las {hora}.\n¿Me confirmas tu asistencia respondiendo *SÍ*? ¡Gracias!',
  dia_antes: 'Hola {nombre} ✨ Te recuerdo que mañana, {fecha}, a las {hora} tienes tu cita de {servicio} en {negocio}.\n{clima}\n¡Te espero!',
  dia: '¡Buenos días, {nombre}! ☀️ Hoy tienes tu cita de {servicio} a las {hora}.\n{clima}\n{trafico}',
  h4: 'Hola {nombre} 💕 Te recuerdo que hoy a las {hora} es tu cita de {servicio}.\n{clima}\n{trafico}',
  h1: 'Hola {nombre}, tu cita es en 1 hora ({hora}).\n{clima}\n{trafico}\n¡Te espero puntual! 💕',
  m20: '{nombre}, faltan 20 minutos para tu cita de las {hora}. Por favor llega puntual 🙏\n{trafico}',
  cancelada: 'Hola {nombre}, como lo platicamos por teléfono, tu cita del {fecha} a las {hora} quedó cancelada. Cuando gustes la reagendamos 💕\n— {duena}, {negocio}',
  toca: 'Hola {nombre} 💕 Ya te toca tu retoque de pestañas (tu última cita fue el {ultima}). ¿Te agendo esta semana? Dime qué día y hora te acomodan.\n— {duena}, {negocio}'
};

// Servicios y precios de MB Studio. Las duraciones son aproximadas: se ajustan en Ajustes → Servicios.
// freq = cada cuántos días suele volver la clienta después de ese servicio.
const SERVICIOS = [
  {id:'r1', name:'Retoque de 1 semana',              price:450,  dur:60,  freq:7},
  {id:'r2', name:'Retoque de 2 semanas',             price:900,  dur:90,  freq:14},
  {id:'r3', name:'Retoque de 3 semanas',             price:1100, dur:105, freq:21},
  {id:'f1', name:'Full set clienta frecuente',       price:1200, dur:120, freq:14},
  {id:'f2', name:'Full set clásicas y/o tecnológicas', price:1350, dur:120, freq:14},
  {id:'f3', name:'Full set de volumen o mega',       price:1500, dur:150, freq:14},
  {id:'c1', name:'Laminado de cejas',                price:400,  dur:45,  freq:42},
  {id:'c2', name:'Tinte de cejas',                   price:200,  dur:20,  freq:28},
  {id:'l1', name:'Lash lifting',                     price:1000, dur:60,  freq:42}
];
const DEF = () => ({
  v: 1,
  settings: {
    negocio: 'MB Studio', duena: 'Melanne', direccion: '', mapa: '', lugar: 'cabo',
    pais: '52', activaDias: 35, pronto: 2, logo: '',
    tpl: {...TPL},
    // Para la Fase 2 (envío automático): minutos para que Melanne apruebe antes de enviar solo.
    // Fase 2: notificaciones a Melanne (servidor gratuito en Cloudflare, ver servidor/GUIA.md)
    push: {server: '', token: '', ok: false, kinds: {dia_antes: true, dia: true, h4: true, h1: true, m20: true}},
    // Mensajes extra que Melanne escriba en Ajustes: [{id, name, text}]
    custom: []
  },
  services: SERVICIOS.map(x => ({...x})),
  clients: [], appts: []
});

let S;
try { S = JSON.parse(localStorage.getItem(KEY)) || DEF(); } catch { S = DEF(); }
S.settings = {...DEF().settings, ...S.settings};
if (S.services.some(x => x.name === 'Set clásico' && x.price === 650)) S.services = SERVICIOS.map(x => ({...x})); // quitar precios de ejemplo
S.settings.tpl = {...TPL, ...(S.settings.tpl || {})};
S.settings.custom = S.settings.custom || [];
S.settings.push = {...DEF().settings.push, ...(S.settings.push || {})};
S.settings.push.kinds = {...DEF().settings.push.kinds, ...(S.settings.push.kinds || {})};
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('No se pudo guardar: memoria llena'); } pushPronto(); respaldoPronto(); };
try { if (!localStorage.getItem(KEY)) save(); navigator.storage?.persist?.(); } catch {}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const pd = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => { const d = new Date(); d.setHours(0,0,0,0); return d; };
const monday = d => { const x = new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate() - (x.getDay()+6)%7); return x; };
const ddiff = (a, b) => Math.round((pd(ymd(a)) - pd(ymd(b))) / 864e5);
const money = n => '$' + Math.round(n || 0).toLocaleString('es-MX');
const fLarga = s => { const d = pd(s); return `${DIAS[d.getDay()]} ${d.getDate()} de ${MESES[d.getMonth()]}`; };
const fCorta = s => { const d = pd(s); return `${d.getDate()} ${MESES[d.getMonth()].slice(0,3)}`; };
const h12 = t => { let [h,m] = t.split(':').map(Number); const ap = h < 12 ? 'a.m.' : 'p.m.'; h = h % 12 || 12; return `${h}:${pad(m)} ${ap}`; };
const at = a => { const d = pd(a.date); const [h,m] = a.time.split(':').map(Number); d.setHours(h, m, 0, 0); return d; };
const byAt = (a, b) => at(a) - at(b);
const cli = id => S.clients.find(c => c.id === id);
const svc = id => S.services.find(s => s.id === id);
const digits = s => String(s || '').replace(/\D/g, '');
function waNum(p) {
  let d = digits(p);
  if (d.length === 10) d = S.settings.pais + d;
  return d;
}
const waLink = (phone, text) => `https://wa.me/${waNum(phone)}?text=${encodeURIComponent(text)}`;

let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2400); }

/* Información calculada de una clienta */
function info(c) {
  const ap = S.appts.filter(a => a.clientId === c.id);
  const done = ap.filter(a => a.status === 'completada').sort(byAt);
  let last = done.length ? done[done.length-1].date : null;
  if (c.ultima && (!last || c.ultima > last)) last = c.ultima;
  const now = new Date();
  const next = ap.filter(a => VIVAS.includes(a.status) && at(a) >= now).sort(byAt)[0] || null;
  const freq = +c.freq || 0;
  const due = last && freq ? ymd(addD(pd(last), freq)) : null;
  const falta = due ? ddiff(pd(due), today()) : null;
  const sinVenir = last ? ddiff(today(), pd(last)) : null;
  let estado = 'aldia';
  if (next) estado = 'agendada';
  else if (!last) estado = 'nueva';
  else if (sinVenir > Math.max(S.settings.activaDias, freq + 14)) estado = 'inactiva';
  else if (falta !== null && falta < 0) estado = 'atrasada';
  else if (falta !== null && falta <= S.settings.pronto) estado = 'toca';
  const activa = !!next || (sinVenir !== null && sinVenir <= S.settings.activaDias);
  const gastado = done.reduce((s, a) => s + (+a.price || 0), 0);
  return {ap, done, last, next, due, falta, sinVenir, estado, activa, gastado};
}
const ESTADO = {
  agendada: ['Con cita', 'st-ok'], nueva: ['Sin visitas', 'st-done'], inactiva: ['Inactiva', 'st-done'],
  atrasada: ['Atrasada', 'st-x'], toca: ['Le toca', 'st-due'], aldia: ['Al día', 'st-ok']
};

/* ============ 2. CLIMA (Open-Meteo, gratis y sin clave) ============ */
let W = null;
try { W = JSON.parse(localStorage.getItem(WKEY)); } catch {}
const WX = c => c === 0 ? 'despejado' : c <= 2 ? 'parcialmente nublado' : c === 3 ? 'nublado' : c <= 48 ? 'neblina'
  : c <= 57 ? 'llovizna' : c <= 67 ? 'lluvia' : c <= 77 ? 'aguanieve' : c <= 82 ? 'chubascos' : 'tormenta eléctrica';
const lluvioso = (code, p) => (code >= 51 && code <= 99) || p >= 40;
async function loadWx(force) {
  const L = LUGARES[S.settings.lugar] || LUGARES.cabo;
  if (!force && W && W.lugar === S.settings.lugar && Date.now() - W.ts < 60 * 60e3) return;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${L.lat}&longitude=${L.lon}` +
      `&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max` +
      `&current=temperature_2m,weather_code&timezone=America%2FMazatlan&forecast_days=16`;
    const r = await fetch(u);
    if (!r.ok) throw 0;
    const j = await r.json();
    W = {ts: Date.now(), lugar: S.settings.lugar, h: j.hourly, d: j.daily, c: j.current};
    localStorage.setItem(WKEY, JSON.stringify(W));
    render();
  } catch { /* sin internet: se usa lo guardado */ }
}
function wxHour(date, time) {
  if (!W) return null;
  const i = W.h.time.indexOf(`${date}T${time.slice(0,2)}:00`);
  if (i < 0) return null;
  return {t: Math.round(W.h.temperature_2m[i]), p: W.h.precipitation_probability[i] ?? 0, code: W.h.weather_code[i], wind: Math.round(W.h.wind_speed_10m[i])};
}
function wxDay(date) {
  if (!W) return null;
  const i = W.d.time.indexOf(date);
  if (i < 0) return null;
  return {max: Math.round(W.d.temperature_2m_max[i]), min: Math.round(W.d.temperature_2m_min[i]), p: W.d.precipitation_probability_max[i] ?? 0, code: W.d.weather_code[i], wind: Math.round(W.d.wind_speed_10m_max[i])};
}
const SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="#d99a1e" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';
const CLOUD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7 18h10a4 4 0 0 0 .4-8A5.5 5.5 0 0 0 6.6 11 3.5 3.5 0 0 0 7 18z"/></svg>';
const RAIN = '<svg viewBox="0 0 24 24" fill="none" stroke="#2b7bb9" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15h10a4 4 0 0 0 .4-8A5.5 5.5 0 0 0 6.6 8 3.5 3.5 0 0 0 7 15z"/><path d="M8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5"/></svg>';
const wxIcon = (code, p) => lluvioso(code, p) ? RAIN : code <= 1 ? SUN : CLOUD;
function wxChip(date) {
  const w = wxDay(date);
  if (!w) return '';
  const r = lluvioso(w.code, w.p);
  return `<span class="wx${r ? ' rain' : ''}">${wxIcon(w.code, w.p)}${w.max}°${r ? ` · ${w.p}%` : ''}</span>`;
}
function climaTexto(a) {
  const w = wxHour(a.date, a.time);
  if (!w) return '';
  let s = `🌤️ Pronóstico para tu cita: ${WX(w.code)}, ${w.t}°C.`;
  if (w.code >= 95) s = `⛈️ Se pronostica tormenta para la hora de tu cita (${w.p}% de lluvia). Sal con mucha anticipación y maneja con cuidado.`;
  else if (lluvioso(w.code, w.p)) s = `🌧️ Hay ${w.p}% de probabilidad de lluvia a la hora de tu cita. Considera salir con tiempo extra.`;
  if (w.wind >= 40) s += ` 💨 Se esperan vientos fuertes (${w.wind} km/h).`;
  return s;
}
// Ubicación del local de MB Studio (se puede cambiar en Ajustes)
const MAPA_LOCAL = 'https://maps.app.goo.gl/aZJixFH88aasxcnb9';
const mapaUrl = () => S.settings.mapa || MAPA_LOCAL || (S.settings.direccion ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(S.settings.direccion)}` : '');

/* ============ 3. MENSAJES DE WHATSAPP ============ */
function texto(kind, a, c) {
  const sv = a ? svc(a.serviceId) : null;
  const m = mapaUrl();
  const vars = {
    nombre: (c?.name || '').split(' ')[0], negocio: S.settings.negocio, duena: S.settings.duena,
    servicio: [sv?.name || 'pestañas', ...(a?.extras || []).map(e => e.name).filter(Boolean)].join(' + ').toLowerCase(), fecha: a ? fLarga(a.date) : '', hora: a ? h12(a.time) : '',
    clima: a ? climaTexto(a) : '', direccion: S.settings.direccion,
    trafico: '🚗 Considera el tráfico en la carretera y sal con tiempo.' + (m ? ` Cómo llegar: ${m}` : ''),
    ultima: c ? (info(c).last ? fLarga(info(c).last) : '') : '',
    saludo: (h => h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches')(new Date().getHours()),
    cuando: a ? (d => d === 0 ? 'el día de hoy' : d === 1 ? 'el día de mañana' : 'el ' + fLarga(a.date))(ddiff(pd(a.date), today())) : ''
  };
  return (S.settings.tpl[kind] ?? S.settings.custom.find(x => x.id === kind)?.text ?? '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '')
    .replace(/\.\./g, '.').replace(/\n{2,}/g, '\n').replace(/[ \t]+\n/g, '\n').trim();
}
/* Calendario de avisos de una cita: [tipo, momento en que toca enviarlo] */
function plan(a) {
  const t = at(a), base = pd(a.date);
  const min = t.getHours() * 60 + t.getMinutes();
  const out = [];
  if (a.status === 'agendada') out.push(['agendada', new Date(a.created || 0)]);
  const creado = new Date(a.created || 0);
  if (ymd(creado) < a.date) { const d = addD(base, -1); d.setHours(10, 0); out.push(['dia_antes', d]); }
  if (min >= 14 * 60) { const d = new Date(base); d.setHours(8, 0); out.push(['dia', d]); }      // 8 a.m. (si la cita es a las 2 p.m. o después)
  if (min >= 12 * 60) out.push(['h4', new Date(t - 4 * 36e5)]);                                    // 4 h antes (desde las 8 a.m.)
  else if (min >= 9 * 60 + 30) { const d = new Date(base); d.setHours(8, 0); out.push(['dia', d]); }
  out.push(['h1', new Date(t - 36e5)]);
  out.push(['m20', new Date(t - 20 * 6e4)]);
  return out;
}
function avisos() {
  const now = new Date(), ya = [], prox = [], viejosV = [];
  for (const a of S.appts) {
    if (!VIVAS.includes(a.status)) continue;
    const c = cli(a.clientId);
    if (!c || at(a) <= now) continue;
    a.sent = a.sent || {};
    const pl = plan(a), rec = pl.filter(([k]) => k !== 'agendada').sort((p, q) => p[1] - q[1]);
    for (const [k, when] of pl) {
      if (a.sent[k]) continue;
      if (k !== 'agendada' && when < creadoDe(a)) continue; // no avisar algo cuyo momento pasó antes de crear la cita
      // cada recordatorio vence cuando empieza el siguiente ("un día antes" vence a medianoche)
      let vence = at(a);
      if (k !== 'agendada') { const i = rec.findIndex(r => r[0] === k); if (rec[i + 1]) vence = rec[i + 1][1]; }
      if (k === 'dia_antes') vence = Math.min(vence, pd(a.date));
      const x = {a, c, k, when};
      if (now >= vence && k !== 'agendada') { viejosV.push(x); continue; }
      if (when <= now) ya.push(x); else if (when - now <= 24 * 36e5) prox.push(x);
    }
  }
  // si hay varios recordatorios atrasados de la misma cita, solo se muestra el más reciente
  const per = new Map();
  for (const x of ya) { if (!per.has(x.a.id)) per.set(x.a.id, []); per.get(x.a.id).push(x); }
  const keep = [], viejos = [];
  for (const arr of per.values()) {
    const ag = arr.find(x => x.k === 'agendada'); if (ag) keep.push(ag);
    const rem = arr.filter(x => x.k !== 'agendada').sort((p, q) => q.when - p.when);
    if (rem.length) { keep.push(rem[0]); viejos.push(...rem.slice(1)); }
  }
  keep.sort((p, q) => at(p.a) - at(q.a) || (p.k === 'agendada' ? -1 : 1));
  prox.sort((p, q) => p.when - q.when);
  return {ya: keep, prox, viejos: viejos.concat(viejosV)};
}
const creadoDe = a => new Date((a.created || 0) - 60e3);
function marcarViejos() { const {viejos} = avisos(); for (const x of viejos) x.a.sent[x.k] = 'omitido'; if (viejos.length) save(); }
function badge() {
  marcarViejos();
  const n = avisos().ya.length + porCerrar().length;
  const b = $('#badge'); b.hidden = !n; b.textContent = n;
  try { n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.(); } catch {}
}
const porCerrar = () => S.appts.filter(a => VIVAS.includes(a.status) && at(a) < new Date(Date.now() - 30 * 6e4)).sort(byAt);
function waBtn(kind, a, c, label, cls = 'wa') {
  if (!c?.phone) return `<span class="small muted">Sin teléfono</span>`;
  return `<button class="btn ${cls} sm" data-act="compose" data-k="${kind}" data-id="${a ? a.id : ''}" data-cid="${c.id}">${WA_SVG}${esc(label || 'Enviar')}</button>`;
}
/* Mensaje que se sugiere primero para cada aviso (Melanne puede elegir otro) */
const sugerido = k => k === 'dia_antes' ? 'politica' : k;
function opciones(a) {
  const base = a ? ['politica', 'agendada', 'dia_antes', 'dia', 'h4', 'h1', 'm20', 'cancelada', 'toca'] : ['toca'];
  return [...base.map(k => [k, KINDS[k]]), ...S.settings.custom.map(x => [x.id, x.name || 'Mi mensaje'])];
}
/* Ventana para elegir y revisar el mensaje antes de enviarlo */
function compose(kind, apptId, cid) {
  const a = S.appts.find(x => x.id === apptId) || null, c = cli(cid);
  if (!c?.phone) { toast('Esta clienta no tiene WhatsApp guardado'); return; }
  const ini = sugerido(kind);
  openSheet('¿Qué mensaje enviar?', `
    <p class="small muted">Para <b>${esc(c.name)}</b> · ${esc(c.phone)}${a ? ` · cita ${fCorta(a.date)} ${h12(a.time)}` : ''}<br>Aviso: ${esc(KINDS[kind] || '')}</p>
    <div class="chips" id="wopts" style="flex-wrap:wrap">${opciones(a).map(([k, t]) => `<button type="button" class="chip${k === ini ? ' on' : ''}" data-act="wpick" data-k="${k}">${esc(t)}</button>`).join('')}</div>
    <label class="f">Mensaje<span class="h">Puedes corregirlo antes de enviarlo.</span><textarea id="wtxt" rows="9">${esc(texto(ini, a, c))}</textarea></label>
    <a id="wsend" class="btn wa block" style="margin-top:12px" href="${esc(waLink(c.phone, texto(ini, a, c)))}" target="_blank" rel="noopener" data-sent="${a ? a.id : ''}" data-kind="${kind}" data-cid="${c.id}">${WA_SVG}Enviar por WhatsApp</a>
    <button class="btn block ghost" style="margin-top:6px" data-act="close">No enviar ahora</button>`, 'compose');
  sheet.dataset.a = a ? a.id : ''; sheet.dataset.c = c.id;
}
function wUpdate() { const t = $('#wtxt'), b = $('#wsend'); if (t && b) b.href = waLink(cli(sheet.dataset.c).phone, t.value); }
const WA_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.5 14.1c-.2.6-1.3 1.2-1.8 1.3-.5 0-1 .3-3.3-.7-2.8-1.1-4.5-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.3-.3.6-.3.8-.3h.6c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.2.5.1.6 0l.9-1c.2-.3.4-.2.6-.1l2 .9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg>';

/* ============ UI GENERAL ============ */
const ui = {tab: 'agenda', view: 'dia', cur: today(), cf: 'todas', cq: '', wk: monday(today())};
const V = $('#view');
function render() {
  document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === ui.tab));
  $('#fab').hidden = !['agenda', 'clientas'].includes(ui.tab);
  $('#bizName').textContent = S.settings.negocio;
  const lg = $('#logo'), mk = $('#logoMark');
  // Logotipo: el que Melanne suba en Ajustes, o el de MB Studio incluido (logo.png)
  const src = S.settings.logo || 'logo.png';
  if (lg.getAttribute('src') !== src) lg.src = src;
  lg.hidden = false; mk.hidden = true;
  lg.onerror = () => { lg.hidden = true; mk.hidden = false; mk.textContent = (S.settings.negocio || 'A')[0]; };
  if (S.settings.logo) $('#touchIcon').href = S.settings.logo;
  $('#todayLbl').textContent = fLarga(ymd(new Date())).replace(/^./, m => m.toUpperCase());
  $('#wxNow').innerHTML = W?.c ? `${wxIcon(W.c.weather_code, 0)}${Math.round(W.c.temperature_2m)}°` : '';
  ({agenda: vAgenda, clientas: vClientas, avisos: vAvisos, resumen: vResumen, ajustes: vAjustes})[ui.tab]();
  badge();
}
const sheet = $('#sheet'), ask = $('#ask');
let sheetCtx = '';
function openSheet(title, body, ctx = '') {
  sheetCtx = ctx;
  $('#sheetBody').innerHTML = `<div class="hd"><h2>${esc(title)}</h2><button class="icon" data-act="close" aria-label="Cerrar">${XSVG}</button></div><div class="bd">${body}</div>`;
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}
const closeSheet = () => sheet.open && sheet.close();
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
const XSVG = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const LSVG = '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>';
const RSVG = '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
/* Pregunta propia (no usa confirm(), que el visor puede bloquear) */
function pregunta(msg, opts) {
  return new Promise(res => {
    $('#askBody').innerHTML = `<p>${msg}</p><div class="row end">${opts.map((o, i) => `<button class="btn ${o.cls || ''}" data-i="${i}">${esc(o.t)}</button>`).join('')}</div>`;
    $('#askBody').onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; ask.close(); res(opts[+b.dataset.i].v); };
    ask.showModal();
  });
}

/* ============ 4. AGENDA ============ */
function vAgenda() {
  const c = ui.cur, v = ui.view;
  let titulo, cuerpo;
  if (v === 'dia') {
    titulo = ddiff(c, today()) === 0 ? 'Hoy' : ddiff(c, today()) === 1 ? 'Mañana' : fLarga(ymd(c)).replace(/^./, m => m.toUpperCase());
    cuerpo = dia(c);
  } else if (v === 'semana') {
    const m = monday(c), f = addD(m, 6);
    titulo = `${m.getDate()}${m.getMonth() !== f.getMonth() ? ' ' + MESES[m.getMonth()].slice(0,3) : ''} – ${f.getDate()} ${MESES[f.getMonth()].slice(0,3)}`;
    cuerpo = semana(m);
  } else {
    titulo = MESES[c.getMonth()].replace(/^./, m => m.toUpperCase()) + ' ' + c.getFullYear();
    cuerpo = mes(c);
  }
  V.innerHTML = `
    <div class="seg" role="tablist">${['dia','semana','mes'].map(x => `<button data-act="view" data-v="${x}" class="${v === x ? 'on' : ''}">${{dia:'Día', semana:'Semana', mes:'Mes'}[x]}</button>`).join('')}</div>
    <div class="nav"><button class="icon" data-act="mv" data-n="-1" aria-label="Anterior">${LSVG}</button><h2>${esc(titulo)}</h2>
      <button class="btn sm" data-act="hoy">Hoy</button><button class="icon" data-act="mv" data-n="1" aria-label="Siguiente">${RSVG}</button></div>
    ${cuerpo}`;
}
const delDia = d => S.appts.filter(a => a.date === d).sort(byAt);
function dia(c) {
  const d = ymd(c), aps = delDia(d), w = wxDay(d);
  const vivas = aps.filter(a => a.status !== 'cancelada' && a.status !== 'noasistio');
  let h = `<div class="between small muted"><span>${vivas.length} cita${vivas.length === 1 ? '' : 's'} · ${money(vivas.reduce((s, a) => s + (+a.price || 0), 0))}</span>
    ${w ? `<span class="wx${lluvioso(w.code, w.p) ? ' rain' : ''}">${wxIcon(w.code, w.p)}${WX(w.code)}, ${w.min}°–${w.max}°${w.p >= 20 ? ` · lluvia ${w.p}%` : ''}</span>` : ''}</div>`;
  if (!aps.length) return h + `<div class="empty">Sin citas este día.<br><br><button class="btn pri" data-act="newAppt">Agendar cita</button></div>`;
  const now = new Date(), esHoy = d === ymd(now);
  let lineaPuesta = !esHoy;
  for (const a of aps) {
    if (!lineaPuesta && at(a) > now) { h += nowLine(now); lineaPuesta = true; }
    h += slot(a);
  }
  if (!lineaPuesta) h += nowLine(now);
  return h;
}
const nowLine = n => `<div class="now-line"><span>${h12(`${pad(n.getHours())}:${pad(n.getMinutes())}`)}</span><i></i></div>`;
function slot(a) {
  const c = cli(a.clientId), s = svc(a.serviceId), [hh, ap] = h12(a.time).split(' ');
  const cls = a.status === 'completada' ? 'done' : VIVAS.includes(a.status) ? '' : 'x';
  return `<button class="slot ${cls}" data-act="appt" data-id="${a.id}"><div class="hr">${hh}<small>${ap} · ${a.dur || s?.dur || 60} min</small></div>
    <div class="bx"><div class="between"><span class="nm">${esc(c?.name || 'Clienta eliminada')}</span><span class="st ${STATUS[a.status].c}">${STATUS[a.status].t}</span></div>
    <div class="small muted">${esc(s?.name || 'Servicio')} · ${money(a.price)}${a.notes ? ' · ' + esc(a.notes) : ''}</div></div></button>`;
}
function semana(m) {
  let h = '<div class="list">', tot = 0, n = 0;
  for (let i = 0; i < 7; i++) {
    const d = addD(m, i), k = ymd(d), aps = delDia(k);
    const viv = aps.filter(a => VIVAS.includes(a.status) || a.status === 'completada');
    n += viv.length; tot += viv.reduce((s, a) => s + (+a.price || 0), 0);
    h += `<button class="wday${k === ymd(new Date()) ? ' today' : ''}" data-act="goDay" data-d="${k}">
      <div class="dh"><span class="dn">${DC[d.getDay()]} ${d.getDate()}</span><span class="row">${wxChip(k)}<span class="small muted">${viv.length ? viv.length + ' cita' + (viv.length > 1 ? 's' : '') : ''}</span></span></div>
      ${aps.map(a => `<div class="ap${VIVAS.includes(a.status) || a.status === 'completada' ? '' : ' x'}"><b>${h12(a.time)}</b><span>${esc(cli(a.clientId)?.name || '—')} · <span class="muted">${esc(svc(a.serviceId)?.name || '')}</span></span></div>`).join('')}
    </button>`;
  }
  return h + `</div><p class="small muted">Semana: ${n} citas · ${money(tot)} esperados. Toca un día para verlo completo.</p>`;
}
function mes(c) {
  const ini = new Date(c.getFullYear(), c.getMonth(), 1), start = monday(ini);
  let h = '<div class="mgrid">' + ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(x => `<div class="dw">${x}</div>`).join('');
  let n = 0, tot = 0;
  for (let i = 0; i < 42; i++) {
    const d = addD(start, i), k = ymd(d);
    if (i >= 35 && d.getMonth() !== c.getMonth()) break;
    const viv = delDia(k).filter(a => a.status !== 'cancelada' && a.status !== 'noasistio');
    if (d.getMonth() === c.getMonth()) { n += viv.length; tot += viv.reduce((s, a) => s + (+a.price || 0), 0); }
    h += `<button class="mcell${d.getMonth() !== c.getMonth() ? ' out' : ''}${k === ymd(new Date()) ? ' today' : ''}" data-act="goDay" data-d="${k}" aria-label="${fLarga(k)}, ${viv.length} citas">
      <span class="n">${d.getDate()}</span>${viv.length ? `<span class="c">${viv.length}</span>` : ''}</button>`;
  }
  return h + `</div><p class="small muted">Mes: ${n} citas · ${money(tot)}.</p>`;
}

/* Ficha de una cita */
function verCita(id) {
  const a = S.appts.find(x => x.id === id); if (!a) return;
  const c = cli(a.clientId), s = svc(a.serviceId), viva = VIVAS.includes(a.status);
  a.sent = a.sent || {};
  const pasos = plan(a).filter(([k, w]) => k !== 'agendada' && (a.sent[k] || w >= creadoDe(a))).map(([k, w]) => `<div class="between small" style="padding:4px 0"><span>${KINDS[k]} <span class="muted">· ${fCorta(ymd(w))} ${h12(`${pad(w.getHours())}:${pad(w.getMinutes())}`)}</span></span>
    ${a.sent[k] ? `<span class="st st-done">${a.sent[k] === 'omitido' ? 'Omitido' : 'Enviado'}</span>` : viva ? waBtn(k, a, c, 'Enviar') : ''}</div>`).join('');
  openSheet(c?.name || 'Cita', `
    <p><span class="st ${STATUS[a.status].c}">${STATUS[a.status].t}</span></p>
    <h3>${esc(fLarga(a.date)).replace(/^./, m => m.toUpperCase())}, ${h12(a.time)}</h3>
    <p class="muted">${esc(s?.name || '')}${(a.extras || []).map(e => ` + ${esc(e.name)} (${money(e.price)})`).join('')} · ${a.dur || s?.dur || 60} min · <b>${money(a.price)}</b>${a.notes ? '<br>' + esc(a.notes) : ''}</p>
    ${c?.phone ? `<p class="small">Tel. <a href="tel:${digits(c.phone)}">${esc(c.phone)}</a></p>` : ''}
    ${climaTexto(a) ? `<div class="msg">${esc(climaTexto(a))}</div>` : ''}
    ${viva ? `<div class="stackgap" style="margin-top:14px">
      ${a.status === 'agendada' ? `${waBtn('agendada', a, c, a.sent.agendada ? 'Reenviar confirmación' : 'Enviar confirmación por WhatsApp')}
        <button class="btn block" data-act="st" data-id="${a.id}" data-s="confirmada">✓ La clienta confirmó</button>` : ''}
      <button class="btn block" data-act="cobrar" data-id="${a.id}">Marcar como atendida</button>
      <div class="two"><button class="btn" data-act="editAppt" data-id="${a.id}">Editar / mover</button><button class="btn danger" data-act="cancelAppt" data-id="${a.id}">Cancelar cita</button></div>
      <button class="btn block ghost" data-act="st" data-id="${a.id}" data-s="noasistio">No asistió</button>
    </div>
    <div class="sec"><h3>Recordatorios por WhatsApp</h3></div><div class="card">${pasos}</div>`
    : `<div class="row" style="margin-top:14px"><button class="btn" data-act="st" data-id="${a.id}" data-s="confirmada">Reactivar cita</button><button class="btn" data-act="editAppt" data-id="${a.id}">Editar</button></div>`}
    <div class="row" style="margin-top:14px"><button class="btn sm" data-act="client" data-id="${a.clientId}">Ver clienta</button><button class="btn sm ghost danger" data-act="delAppt" data-id="${a.id}">Borrar cita</button></div>`, 'appt');
}

/* Formulario de cita */
function formCita(a, pre = {}) {
  const nueva = !a;
  a = a || {date: pre.date || ymd(ui.cur < today() ? today() : ui.cur), time: '10:00', serviceId: S.services[0]?.id, clientId: pre.clientId || ''};
  const s = svc(a.serviceId), c = cli(a.clientId);
  openSheet(nueva ? 'Nueva cita' : 'Editar cita', `<form data-form="appt" data-id="${a.id || ''}">
    <label class="f">Clienta</label>
    <input type="hidden" name="clientId" value="${esc(a.clientId)}">
    <div id="cliSel">${c ? selCli(c) : buscaCli()}</div>
    <label class="f">Servicio<select name="serviceId">${S.services.map(x => `<option value="${x.id}"${x.id === a.serviceId ? ' selected' : ''}>${esc(x.name)} — ${money(x.price)}</option>`).join('')}</select></label>
    <div class="two"><label class="f">Fecha<input type="date" name="date" value="${a.date}" required></label>
    <label class="f">Hora<input type="time" name="time" value="${a.time}" step="300" required></label></div>
    <div class="two"><label class="f">Precio del servicio<span class="h">Cámbialo si hace falta</span><input type="number" name="price" inputmode="numeric" value="${a.base ?? a.price ?? s?.price ?? ''}"></label>
    <label class="f">Duración (min)<span class="h">Aproximada</span><input type="number" name="dur" inputmode="numeric" value="${a.dur ?? s?.dur ?? 60}"></label></div>
    <label class="f">Extras<span class="h">Más pérdida de pestaña, otro servicio, diseño especial…</span></label>
    <div id="extras">${(a.extras || []).map(extraRow).join('')}</div>
    <div class="chips" style="margin-top:6px"><button type="button" class="chip" data-act="addExtra">+ Otro extra</button>
      ${S.services.filter(x => !/retoque|full set|set /i.test(x.name)).map(x => `<button type="button" class="chip" data-act="addExtra" data-n="${esc(x.name)}" data-p="${x.price}">+ ${esc(x.name)}</button>`).join('')}</div>
    <div class="sel" style="margin-top:12px"><b>Total</b><b id="total"></b></div>
    <label class="f">Notas<input name="notes" value="${esc(a.notes || '')}" placeholder="Curvatura, grosor, alergias…"></label>
    <div class="stackgap" style="margin-top:16px">
      ${nueva ? `<button class="btn wa block" name="go" value="wa">${WA_SVG}Confirmar cita y avisar por WhatsApp</button>
      <button class="btn block" name="go" value="solo">Solo guardar</button>` : `<button class="btn pri block" name="go" value="solo">Guardar cambios</button>`}
    </div></form>`);
  calcTotal();
}
const extraRow = e => `<div class="imp ex"><input type="text" name="ex_n" value="${esc(e.name || '')}" placeholder="Ej. pérdida extra"><input type="number" inputmode="numeric" name="ex_p" value="${e.price ?? ''}" placeholder="$" style="max-width:100px"><button type="button" class="btn sm ghost danger" data-act="delExtra">Quitar</button></div>`;
function calcTotal() {
  const f = document.querySelector('form[data-form=appt]'); if (!f) return 0;
  const t = (+f.price.value || 0) + [...f.querySelectorAll('[name=ex_p]')].reduce((s, i) => s + (+i.value || 0), 0);
  const o = $('#total'); if (o) o.textContent = money(t);
  return t;
}
const selCli = c => `<div class="sel"><span><b>${esc(c.name)}</b><br><span class="small muted">${esc(c.phone || 'sin teléfono')}</span></span><button type="button" class="btn sm" data-act="cambiaCli">Cambiar</button></div>`;
const buscaCli = () => `<input id="cq" placeholder="Escribe el nombre…" autocomplete="off"><div id="cqr" class="picks"></div>`;
function cqRender(q) {
  const box = $('#cqr'); if (!box) return;
  const n = q.trim().toLowerCase();
  if (!n) { box.innerHTML = ''; return; }
  const res = S.clients.filter(c => c.name.toLowerCase().includes(n) || digits(c.phone).includes(digits(n) || '~')).slice(0, 6);
  box.innerHTML = res.map(c => `<button type="button" class="pick" data-act="pickCli" data-id="${c.id}"><span>${esc(c.name)}</span><span class="small muted">${esc(c.phone || '')}</span></button>`).join('') +
    `<div class="card" style="margin-top:8px"><b>+ Nueva clienta</b>
      <input name="nNombre" value="${esc(q)}" placeholder="Nombre completo">
      <input name="nTel" type="tel" inputmode="tel" placeholder="WhatsApp (10 dígitos)"></div>`;
}
async function guardarCita(f, go) {
  const fd = Object.fromEntries(new FormData(f));
  let clientId = fd.clientId;
  if (!clientId) {
    const nom = (fd.nNombre || '').trim();
    if (!nom) { toast('Elige o escribe una clienta'); return; }
    const sv = svc(fd.serviceId);
    const c = {id: uid(), name: nom, phone: (fd.nTel || '').trim(), freq: sv?.freq || 21, notes: '', created: Date.now()};
    S.clients.push(c); clientId = c.id;
  }
  const id = f.dataset.id;
  const old = id ? S.appts.find(x => x.id === id) : null;
  const a = old || {id: uid(), status: 'agendada', created: Date.now(), sent: {}};
  const movida = old && (old.date !== fd.date || old.time !== fd.time);
  const names = [...f.querySelectorAll('[name=ex_n]')].map(i => i.value.trim()), precios = [...f.querySelectorAll('[name=ex_p]')].map(i => +i.value || 0);
  const extras = names.map((n, i) => ({name: n || 'Extra', price: precios[i]})).filter((e, i) => names[i] || precios[i]);
  const base = +fd.price || 0;
  Object.assign(a, {clientId, serviceId: fd.serviceId, date: fd.date, time: fd.time, base, extras, price: base + extras.reduce((s, e) => s + e.price, 0), dur: +fd.dur || 60, notes: fd.notes.trim()});
  // ¿se empalma?
  const ini = at(a), fin = new Date(+ini + a.dur * 6e4);
  const choca = S.appts.find(x => x.id !== a.id && x.date === a.date && VIVAS.includes(x.status) && at(x) < fin && new Date(+at(x) + (x.dur || 60) * 6e4) > ini);
  if (choca && !(await pregunta(`Se empalma con <b>${esc(cli(choca.clientId)?.name)}</b> a las ${h12(choca.time).replace(/\.$/, "")}. ¿Guardar de todos modos?`, [{t: 'Revisar', v: false}, {t: 'Guardar', v: true, cls: 'pri'}]))) return;
  if (movida) { a.sent = {}; a.status = 'agendada'; a.created = Date.now(); }
  if (!old) S.appts.push(a);
  save();
  const c = cli(clientId);
  if (go === 'wa' && c?.phone) {
    ui.cur = pd(a.date); ui.tab = 'agenda'; ui.view = 'dia'; render();
    compose('agendada', a.id, c.id); return;
  } else if (go === 'wa') toast('Cita guardada. Falta el teléfono para enviar WhatsApp');
  else toast(movida ? 'Cita movida: envía de nuevo la confirmación' : 'Cita guardada');
  ui.cur = pd(a.date); ui.tab = 'agenda'; ui.view = 'dia';
  closeSheet(); render();
  if (movida) verCita(a.id);
}
function cancelar(id) {
  const a = S.appts.find(x => x.id === id), c = cli(a.clientId);
  openSheet('Cancelar cita', `
    <p><b>1. Primero llama a ${esc(c?.name?.split(' ')[0] || 'la clienta')}</b> para confirmar la cancelación.</p>
    ${c?.phone ? `<a class="btn block" href="tel:${digits(c.phone)}">Llamar al ${esc(c.phone)}</a>` : '<p class="muted">Esta clienta no tiene teléfono guardado.</p>'}
    <p style="margin-top:18px"><b>2. Después cancela y avísale por WhatsApp</b>. Podrás elegir el mensaje.</p>
    <div class="stackgap" style="margin-top:12px">
      ${c?.phone ? `<button class="btn wa block" data-act="compose" data-k="cancelada" data-id="${a.id}" data-cid="${c.id}">${WA_SVG}Ya hablé con ella: elegir mensaje y cancelar</button>` : ''}
      <button class="btn block" data-act="st" data-id="${a.id}" data-s="cancelada">Cancelar sin enviar mensaje</button>
      <button class="btn block ghost" data-act="appt" data-id="${a.id}">Volver</button></div>`);
}

/* ============ 5. CLIENTAS ============ */
function vClientas() {
  const all = S.clients.map(c => ({c, i: info(c)}));
  const F = {
    todas: ['Todas', () => true], toca: ['Les toca', x => ['toca', 'atrasada'].includes(x.i.estado)],
    activas: ['Activas', x => x.i.activa], inactivas: ['Inactivas', x => x.i.estado === 'inactiva']
  };
  const q = ui.cq.toLowerCase();
  const list = all.filter(F[ui.cf][1]).filter(x => !q || x.c.name.toLowerCase().includes(q) || digits(x.c.phone).includes(digits(q) || '~'))
    .sort((p, r) => ui.cf === 'toca' ? (p.i.falta ?? 0) - (r.i.falta ?? 0) : p.c.name.localeCompare(r.c.name, 'es'));
  V.innerHTML = `<div class="between"><h1>Clientas</h1><button class="btn sm" data-act="newClient">+ Nueva</button></div>
    <input id="csearch" type="search" placeholder="Buscar por nombre o teléfono" value="${esc(ui.cq)}" style="margin:12px 0 10px">
    <div class="chips">${Object.entries(F).map(([k, [t, fn]]) => `<button class="chip${ui.cf === k ? ' on' : ''}" data-act="cf" data-f="${k}">${t} · ${all.filter(fn).length}</button>`).join('')}</div>
    ${list.length ? `<div class="list" style="margin-top:10px">${list.map(cliRow).join('')}</div>`
      : `<div class="empty">${S.clients.length ? 'Nadie en esta lista.' : 'Aún no hay clientas.<br><br><button class="btn pri" data-act="newClient">Agregar clienta</button> <button class="btn" data-act="importar">Pasar desde mis notas</button>'}</div>`}`;
}
function cliRow({c, i}) {
  const [t, cl] = ESTADO[i.estado];
  const det = i.next ? `Próxima: ${fCorta(i.next.date)} ${h12(i.next.time)}`
    : i.due ? (i.falta < 0 ? `Le tocaba hace ${-i.falta} día${i.falta === -1 ? '' : 's'}` : i.falta === 0 ? 'Le toca hoy' : `Le toca el ${fCorta(i.due)}`)
    : i.last ? `Última: ${fCorta(i.last)}` : 'Sin visitas registradas';
  return `<button class="item" data-act="client" data-id="${c.id}"><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${det}</div></div><span class="st ${cl}">${t}</span></button>`;
}
function verClienta(id) {
  const c = cli(id); if (!c) return;
  const i = info(c);
  const hist = [...i.ap].sort((p, q) => byAt(q, p));
  openSheet(c.name, `
    <p><span class="st ${ESTADO[i.estado][1]}">${ESTADO[i.estado][0]}</span> <span class="small muted">· retoque cada ${c.freq || '—'} días</span></p>
    ${c.phone ? `<div class="row"><a class="btn sm" href="tel:${digits(c.phone)}">Llamar ${esc(c.phone)}</a>${waBtn('toca', null, c, 'Recordarle su retoque')}</div>` : '<p class="muted small">Sin teléfono</p>'}
    <div class="kpis" style="margin-top:12px">
      <div class="kpi"><div class="l">Visitas</div><div class="v">${i.done.length}</div></div>
      <div class="kpi"><div class="l">Total gastado</div><div class="v">${money(i.gastado)}</div></div>
      <div class="kpi"><div class="l">Última visita</div><div class="v" style="font-size:20px">${i.last ? fCorta(i.last) : '—'}</div></div>
      <div class="kpi"><div class="l">Le toca</div><div class="v" style="font-size:20px">${i.next ? 'Ya tiene cita' : i.due ? fCorta(i.due) : '—'}</div></div>
    </div>
    ${c.notes ? `<div class="msg">${esc(c.notes)}</div>` : ''}
    <div class="row" style="margin-top:12px"><button class="btn pri" data-act="newAppt" data-cid="${c.id}">Agendar cita</button><button class="btn" data-act="editClient" data-id="${c.id}">Editar</button></div>
    <div class="sec"><h3>Historial</h3></div>
    ${hist.length ? `<div class="list">${hist.map(a => `<button class="item" data-act="appt" data-id="${a.id}"><div class="grow"><div class="t">${fCorta(a.date)} ${pd(a.date).getFullYear()} · ${h12(a.time)}</div><div class="s">${esc(svc(a.serviceId)?.name || '')} · ${money(a.price)}</div></div><span class="st ${STATUS[a.status].c}">${STATUS[a.status].t}</span></button>`).join('')}</div>` : '<p class="muted">Sin citas todavía.</p>'}
    <button class="btn sm ghost danger" style="margin-top:14px" data-act="delClient" data-id="${c.id}">Eliminar clienta</button>`);
}
function formClienta(c) {
  const n = !c; c = c || {freq: 21};
  const fr = [7, 10, 14, 21, 28, 35, 42];
  openSheet(n ? 'Nueva clienta' : 'Editar clienta', `<form data-form="client" data-id="${c.id || ''}">
    <label class="f">Nombre<input name="name" value="${esc(c.name || '')}" required autocomplete="off"></label>
    <label class="f">WhatsApp<span class="h">10 dígitos. Si es de EE. UU. u otro país, escríbelo con su clave (ej. 1 619…).</span><input name="phone" type="tel" inputmode="tel" value="${esc(c.phone || '')}"></label>
    <label class="f">¿Cada cuánto viene?<select name="freq">${fr.map(x => `<option value="${x}"${+c.freq === x ? ' selected' : ''}>Cada ${x === 7 ? 'semana' : x % 7 ? x + ' días' : x / 7 + ' semanas'}</option>`).join('')}
      ${!fr.includes(+c.freq) ? `<option value="${c.freq}" selected>Cada ${c.freq} días</option>` : ''}</select></label>
    <label class="f">Última cita<span class="h">Úsalo para clientas que ya tenías antes de esta app.</span><input type="date" name="ultima" value="${esc(c.ultima || '')}"></label>
    <label class="f">Notas<textarea name="notes" placeholder="Curvatura, grosor, largo, alergias…">${esc(c.notes || '')}</textarea></label>
    <button class="btn pri block" style="margin-top:16px">Guardar</button></form>`);
}

/* ============ 6. AVISOS ============ */
function vAvisos() {
  marcarViejos();
  const {ya, prox} = avisos(), cerrar = porCerrar();
  const toca = S.clients.map(c => ({c, i: info(c)})).filter(x => ['toca', 'atrasada'].includes(x.i.estado)).sort((p, q) => p.i.falta - q.i.falta);
  const hhmm = d => h12(`${pad(d.getHours())}:${pad(d.getMinutes())}`);
  const card = (x, now) => `<div class="card" style="margin-top:8px">
    <div class="between"><b>${esc(x.c.name)}</b><span class="small muted">cita ${fCorta(x.a.date)} ${h12(x.a.time)}</span></div>
    <div class="small muted">${KINDS[x.k]}${now ? '' : ' · se envía ' + (ymd(x.when) === ymd(new Date()) ? 'hoy ' : 'mañana ') + hhmm(x.when)}</div>
    ${now ? `<div class="msg">${esc(texto(sugerido(x.k), x.a, x.c))}</div><div class="row end" style="margin-top:8px"><button class="btn sm ghost" data-act="omit" data-id="${x.a.id}" data-k="${x.k}">Omitir</button>${waBtn(x.k, x.a, x.c, 'Enviar')}</div>` : ''}</div>`;
  V.innerHTML = `<h1>Avisos</h1><p class="muted small">Los mensajes ya van escritos. Solo toca <b>Enviar</b> y en WhatsApp presiona la flecha.</p>
    <div class="sec"><h3>Para enviar ahora</h3><span class="small muted">${ya.length}</span></div>
    ${ya.length ? ya.map(x => card(x, true)).join('') : '<div class="card empty">Todo enviado ✓</div>'}
    ${cerrar.length ? `<div class="sec"><h3>¿Cómo les fue?</h3><span class="small muted">citas pasadas</span></div><div class="list">${cerrar.map(a => `<div class="item"><div class="grow"><div class="t">${esc(cli(a.clientId)?.name || '—')}</div><div class="s">${fCorta(a.date)} ${h12(a.time)} · ${money(a.price)}</div></div>
      <button class="btn sm" data-act="st" data-id="${a.id}" data-s="noasistio">No vino</button><button class="btn sm pri" data-act="cobrar" data-id="${a.id}">Atendida</button></div>`).join('')}</div>` : ''}
    <div class="sec"><h3>Próximas 24 horas</h3><span class="small muted">${prox.length}</span></div>
    ${prox.length ? prox.map(x => card(x, false)).join('') : '<p class="muted small">Nada programado.</p>'}
    <div class="sec"><h3>Les toca cita</h3><span class="small muted">${toca.length}</span></div>
    ${toca.length ? `<div class="list">${toca.map(({c, i}) => `<div class="item"><div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${i.falta < 0 ? `Atrasada ${-i.falta} día${i.falta === -1 ? '' : 's'}` : i.falta === 0 ? 'Le toca hoy' : 'Le toca el ' + fCorta(i.due)} · última ${fCorta(i.last)}</div></div>${waBtn('toca', null, c, 'Escribirle')}</div>`).join('')}</div>` : '<p class="muted small">Ninguna por ahora.</p>'}
    <p class="small muted" style="margin-top:18px">Horarios: confirmación al agendar · un día antes (10 a.m.) · 8 a.m. del día · 4 horas antes · 1 hora antes · 20 minutos antes. Si dos avisos caen casi a la misma hora, se manda solo uno.</p>`;
}

/* ============ 7. RESUMEN ============ */
function stats(desde, hasta) { // fechas 'YYYY-MM-DD' inclusivas
  const ap = S.appts.filter(a => a.date >= desde && a.date <= hasta);
  const done = ap.filter(a => a.status === 'completada');
  const prim = new Map();
  for (const a of S.appts.filter(a => a.status === 'completada').sort(byAt)) if (!prim.has(a.clientId)) prim.set(a.clientId, a.date);
  const atendidas = new Set(done.map(a => a.clientId));
  const nuevas = [...atendidas].filter(id => prim.get(id) >= desde && prim.get(id) <= hasta && !cli(id)?.ultima).length;
  const porSvc = {};
  for (const a of done) { const n = svc(a.serviceId)?.name || 'Otro'; porSvc[n] = porSvc[n] || {n: 0, $: 0}; porSvc[n].n++; porSvc[n].$ += +a.price || 0; }
  return {
    ingresos: done.reduce((s, a) => s + (+a.price || 0), 0), citas: done.length, clientas: atendidas.size, nuevas,
    canceladas: ap.filter(a => a.status === 'cancelada').length, faltas: ap.filter(a => a.status === 'noasistio').length,
    pendientes: ap.filter(a => VIVAS.includes(a.status)).length,
    porCobrar: ap.filter(a => VIVAS.includes(a.status)).reduce((s, a) => s + (+a.price || 0), 0), porSvc
  };
}
const activasAl = fin => { const ini = ymd(addD(pd(fin), -S.settings.activaDias)); const set = new Set(S.appts.filter(a => a.status === 'completada' && a.date > ini && a.date <= fin).map(a => a.clientId)); for (const c of S.clients) if (c.ultima && c.ultima > ini && c.ultima <= fin) set.add(c.id); return set.size; };
function delta(a, b, fmt = x => x) {
  if (!b && !a) return '<span class="d muted">—</span>';
  const d = a - b;
  return `<span class="d ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${fmt(Math.abs(d))} vs. semana anterior</span>`;
}
function vResumen() {
  const m = ui.wk, f = addD(m, 6), s = stats(ymd(m), ymd(f)), p = stats(ymd(addD(m, -7)), ymd(addD(m, -1)));
  const mi = new Date(m.getFullYear(), m.getMonth(), 1), mf = new Date(m.getFullYear(), m.getMonth() + 1, 0), ms = stats(ymd(mi), ymd(mf));
  const act = activasAl(ymd(f)), actP = activasAl(ymd(addD(m, -1)));
  const toca = S.clients.filter(c => ['toca', 'atrasada'].includes(info(c).estado)).length;
  const sem = []; for (let i = 7; i >= 0; i--) { const w = addD(m, -7 * i); sem.push({w, $: stats(ymd(w), ymd(addD(w, 6))).ingresos}); }
  const max = Math.max(1, ...sem.map(x => x.$));
  const tit = `${m.getDate()} ${MESES[m.getMonth()].slice(0,3)} – ${f.getDate()} ${MESES[f.getMonth()].slice(0,3)}`;
  V.innerHTML = `<h1>Resumen</h1>
    <div class="nav"><button class="icon" data-act="wk" data-n="-1" aria-label="Semana anterior">${LSVG}</button><h2>${ddiff(m, monday(today())) === 0 ? 'Esta semana' : tit}</h2>
      <button class="icon" data-act="wk" data-n="1" aria-label="Semana siguiente">${RSVG}</button></div>
    <div class="kpis">
      <div class="kpi hero"><div class="l">Ingresos de la semana (citas atendidas)</div><div class="v">${money(s.ingresos)}</div>${delta(s.ingresos, p.ingresos, money)}</div>
      <div class="kpi"><div class="l">Clientas atendidas</div><div class="v">${s.clientas}</div>${delta(s.clientas, p.clientas)}</div>
      <div class="kpi"><div class="l">Clientas activas</div><div class="v">${act}</div><span class="d muted">vinieron en los últimos ${S.settings.activaDias} días</span></div>
      <div class="kpi"><div class="l">Clientas nuevas</div><div class="v">${s.nuevas}</div></div>
      <div class="kpi"><div class="l">Cancelaciones / faltas</div><div class="v">${s.canceladas} / ${s.faltas}</div></div>
    </div>
    ${s.pendientes ? `<p class="small muted">Además hay ${s.pendientes} cita${s.pendientes > 1 ? 's' : ''} por atender esta semana (${money(s.porCobrar)}).</p>` : ''}
    ${toca ? `<div class="alert">${toca} clienta${toca > 1 ? 's' : ''} ya ${toca > 1 ? 'necesitan' : 'necesita'} cita. <a href="#" data-act="tab" data-t="avisos">Ver y escribirles</a></div>` : ''}
    <div class="sec"><h3>Últimas 8 semanas</h3><span class="small muted">ingresos</span></div>
    <div class="card bars">${sem.map((x, i) => `<div class="b${i === 7 ? ' cur' : ''}"><span>${x.w.getDate()} ${MESES[x.w.getMonth()].slice(0,3)}</span><i style="width:${x.$ / max * 100}%"></i><span>${money(x.$)}</span></div>`).join('')}</div>
    <div class="sec"><h3>${MESES[mi.getMonth()].replace(/^./, c => c.toUpperCase())} completo</h3></div>
    <div class="kpis"><div class="kpi"><div class="l">Ingresos del mes</div><div class="v">${money(ms.ingresos)}</div></div>
      <div class="kpi"><div class="l">Clientas del mes</div><div class="v">${ms.clientas}</div><span class="d muted">${ms.citas} citas</span></div></div>
    ${Object.keys(s.porSvc).length ? `<div class="sec"><h3>Servicios de la semana</h3></div><div class="list">${Object.entries(s.porSvc).sort((a, b) => b[1].$ - a[1].$).map(([n, v]) => `<div class="item"><div class="grow">${esc(n)}</div><span class="muted">${v.n}×</span><b>${money(v.$)}</b></div>`).join('')}</div>` : ''}
    <p class="small muted" style="margin-top:14px">Los ingresos cuentan solo citas marcadas como “Atendida”. Márcalas desde Avisos o desde la cita.</p>`;
}

/* ============ 8. AJUSTES ============ */
function vAjustes() {
  const st = S.settings;
  V.innerHTML = `<h1>Ajustes</h1>
  <form data-form="settings">
    <div class="sec"><h3>Tu negocio</h3></div><div class="card">
      <div class="row"><img class="logo-prev" src="${st.logo || 'logo.png'}" alt="Logotipo"><label class="btn sm">Cambiar logotipo<input type="file" accept="image/*" id="logoIn" hidden></label>${st.logo ? '<button type="button" class="btn sm ghost" data-act="noLogo">Usar el de MB Studio</button>' : ''}</div>
      <label class="f">Nombre del negocio<input name="negocio" value="${esc(st.negocio)}"></label>
      <label class="f">Tu nombre (firma de los mensajes)<input name="duena" value="${esc(st.duena)}"></label>
      <label class="f">Dirección del local<span class="h">Se usa para el enlace de “Cómo llegar” con tráfico en vivo.</span><input name="direccion" value="${esc(st.direccion)}" placeholder="Calle, colonia, Cabo San Lucas"></label>
      <label class="f">O pega tu enlace de Google Maps<input name="mapa" value="${esc(st.mapa)}" placeholder="${MAPA_LOCAL}"></label>
      <label class="f">Clima de<select name="lugar">${Object.entries(LUGARES).map(([k, l]) => `<option value="${k}"${st.lugar === k ? ' selected' : ''}>${l.n}</option>`).join('')}</select></label>
      <div class="two"><label class="f">Clave de país<input name="pais" inputmode="numeric" value="${esc(st.pais)}"></label>
      <label class="f">Activa si vino en los últimos (días)<input name="activaDias" type="number" inputmode="numeric" value="${st.activaDias}"></label></div>
    </div>
    <div class="sec"><h3>Servicios y precios</h3><button type="button" class="btn sm" data-act="addSvc">+ Agregar</button></div>
    <div class="card">${S.services.map(s => `<div class="imp" style="flex-wrap:wrap"><input type="text" name="sv_name_${s.id}" value="${esc(s.name)}" style="flex:2 1 160px">
      <input type="text" inputmode="numeric" name="sv_price_${s.id}" value="${s.price}" style="flex:1 1 70px" aria-label="Precio">
      <input type="text" inputmode="numeric" name="sv_dur_${s.id}" value="${s.dur}" style="flex:1 1 60px" aria-label="Minutos">
      <button type="button" class="btn sm ghost danger" data-act="delSvc" data-id="${s.id}">Quitar</button></div>`).join('')}
      <p class="small muted">Nombre · precio · minutos.</p></div>
    <div class="sec"><h3>Mensajes de WhatsApp</h3></div>
    <div class="card"><p class="small muted">Puedes usar: {saludo} {nombre} {cuando} {fecha} {hora} {servicio} {negocio} {duena} {clima} {trafico} {ultima}</p>
      ${Object.keys(TPL).map(k => `<label class="f">${KINDS[k]}<textarea name="tpl_${k}" rows="4">${esc(st.tpl[k])}</textarea></label>`).join('')}
      <button type="button" class="btn sm ghost" data-act="tplReset">Restaurar mensajes originales</button></div>
    <div class="sec"><h3>Mis mensajes extra</h3><button type="button" class="btn sm" data-act="addMsg">+ Agregar</button></div>
    <div class="card">${st.custom.length ? st.custom.map(x => `<label class="f">Nombre del mensaje<input name="cm_name_${x.id}" value="${esc(x.name)}"></label>
      <textarea name="cm_text_${x.id}" rows="4">${esc(x.text)}</textarea><button type="button" class="btn sm ghost danger" data-act="delMsg" data-id="${x.id}">Quitar</button>`).join('')
      : '<p class="small muted">Escribe aquí otros mensajes que mandes seguido (promociones, cuidados después de la cita…). Aparecerán como opción al enviar.</p>'}</div>
    <button class="btn pri block" style="margin-top:14px">Guardar ajustes</button>
  </form>
  <div class="sec"><h3>Notificaciones</h3><span class="st ${st.push.ok ? 'st-ok' : 'st-done'}">${st.push.ok ? 'Activadas' : 'Apagadas'}</span></div>
  <div class="card">
    <p class="small muted">A la hora de cada recordatorio te llega una notificación aunque la app esté cerrada. La tocas, eliges el mensaje y lo mandas por WhatsApp. Si en 10 minutos no lo envías, te llega otra.</p>
    <label class="f">Dirección del servidor<input id="pServer" value="${esc(st.push.server)}" placeholder="https://mb-agenda.….workers.dev" autocomplete="off" autocapitalize="off"></label>
    <label class="f">Clave<input id="pToken" value="${esc(st.push.token)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
    <p class="f" style="margin-bottom:4px">Avisarme para:</p>
    ${['dia_antes', 'dia', 'h4', 'h1', 'm20'].map(k => `<label class="row" style="min-height:40px"><input type="checkbox" data-pk="${k}"${st.push.kinds[k] ? ' checked' : ''}> ${KINDS[k]}</label>`).join('')}
    <div class="stackgap" style="margin-top:12px">
      <button type="button" class="btn pri block" data-act="pushOn">Activar notificaciones en este iPhone</button>
      <button type="button" class="btn block" data-act="pushTest"${st.push.ok ? '' : ' disabled'}>Enviar notificación de prueba</button>
    </div>
    <p id="pEstado" class="small muted" style="margin-top:8px">${esc(pushEstado)}</p>
  </div>
  ${seccionRespaldo()}
  <div class="sec"><h3>Tus datos</h3></div>
  <div class="card stackgap">
    <button class="btn block" data-act="importar">Pasar clientas desde mis notas</button>
    <button class="btn block" data-act="backup">Descargar respaldo en archivo</button>
    <label class="btn block">Restaurar desde archivo<input type="file" accept=".json,application/json" id="restoreIn" hidden></label>
    <p class="small muted">Tus datos viven solo en este teléfono. Descarga un respaldo cada semana y guárdalo en iCloud Drive o mándatelo por WhatsApp.</p>
    <button class="btn block ghost danger" data-act="wipe">Borrar todo</button>
  </div>
  <p class="small muted" style="margin-top:16px">Clima: Open-Meteo. ${S.clients.length} clientas · ${S.appts.length} citas guardadas.</p>`;
}
function guardarAjustes(f) {
  const fd = Object.fromEntries(new FormData(f)), st = S.settings;
  for (const k of ['negocio', 'duena', 'direccion', 'mapa', 'lugar']) st[k] = (fd[k] || '').trim();
  st.pais = digits(fd.pais) || '52';
  st.activaDias = Math.max(7, +fd.activaDias || 35);
  for (const s of S.services) {
    s.name = (fd['sv_name_' + s.id] || s.name).trim();
    s.price = +digits(fd['sv_price_' + s.id]) || 0;
    s.dur = +digits(fd['sv_dur_' + s.id]) || 60;
  }
  for (const k of Object.keys(TPL)) st.tpl[k] = fd['tpl_' + k] ?? st.tpl[k];
  for (const x of st.custom) { x.name = (fd['cm_name_' + x.id] ?? x.name).trim() || 'Mi mensaje'; x.text = fd['cm_text_' + x.id] ?? x.text; }
  guardarPushCampos();
  save(); syncPush(true); loadWx(); toast('Ajustes guardados'); render();
}
function subirLogo(file) {
  const r = new FileReader();
  r.onload = () => {
    const img = new Image();
    img.onload = () => {
      const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N;
      const x = cv.getContext('2d'), s = Math.min(img.width, img.height);
      x.fillStyle = '#fff'; x.fillRect(0, 0, N, N);
      x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, N, N);
      S.settings.logo = cv.toDataURL('image/png'); save(); render(); toast('Logotipo guardado');
    };
    img.src = r.result;
  };
  r.readAsDataURL(file);
}

/* Importar clientas desde texto pegado de las notas */
let imp = [];
function importar() {
  openSheet('Pasar clientas de tus notas', `
    <p class="small">1. Abre tu agenda anterior, selecciona el texto de tus notas y cópialo.<br>2. Pégalo aquí abajo. La app busca nombres y teléfonos.<br>3. Revisa la lista y toca <b>Importar</b>.</p>
    <textarea id="impTxt" rows="8" placeholder="Ej.&#10;Ana López 624 123 4567 volumen&#10;Karla - 6241112233"></textarea>
    <button class="btn pri block" data-act="impLeer" style="margin-top:10px">Buscar clientas</button>
    <div id="impRes"></div>`);
}
function leerNotas(txt) {
  const out = [], tel = /(\+?\d[\d\s\-().]{8,}\d)/;
  let pendiente = null;
  for (let line of txt.split(/\r?\n/)) {
    line = line.trim(); if (!line) continue;
    const m = line.match(tel), ph = m ? digits(m[1]) : '';
    const okTel = ph.length >= 10 && ph.length <= 13;
    let name = (okTel ? line.replace(m[1], ' ') : line).replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ\s.]/g, ' ').replace(/\s+/g, ' ').trim()
      .split(' ').filter(w => w.length > 1 || /^[A-ZÁÉÍÓÚÑ]$/.test(w)).slice(0, 4).join(' ');
    if (okTel && name.length >= 2) { out.push({name, phone: ph, on: true}); pendiente = null; }
    else if (okTel && pendiente) { pendiente.phone = ph; pendiente.on = true; pendiente = null; }
    else if (!okTel && name.length >= 2 && name.length <= 40) { pendiente = {name, phone: '', on: false}; out.push(pendiente); }
  }
  const tels = new Set(S.clients.map(c => digits(c.phone).slice(-10)).filter(Boolean));
  return out.map(x => ({...x, dup: x.phone && tels.has(x.phone.slice(-10)), on: x.on && !(x.phone && tels.has(x.phone.slice(-10)))}));
}
function impRender() {
  $('#impRes').innerHTML = imp.length ? `<div class="sec"><h3>Encontré ${imp.length}</h3><span class="small muted">${imp.filter(x => x.on).length} marcadas</span></div>
    <p class="small muted">Las líneas sin teléfono vienen sin marcar: revísalas. Puedes corregir los nombres.</p>
    ${imp.map((x, i) => `<div class="imp"><input type="checkbox" data-imp="${i}"${x.on ? ' checked' : ''} aria-label="Importar">
      <input type="text" data-impn="${i}" value="${esc(x.name)}"><input type="tel" data-impt="${i}" value="${esc(x.phone)}" placeholder="Teléfono" style="max-width:140px"></div>
      ${x.dup ? '<div class="small muted">Ya existe una clienta con ese teléfono.</div>' : ''}`).join('')}
    <label class="f">Cada cuánto vienen (para todas)<select id="impFreq"><option value="14">Cada 2 semanas</option><option value="21" selected>Cada 3 semanas</option><option value="7">Cada semana</option><option value="28">Cada 4 semanas</option></select></label>
    <button class="btn pri block" data-act="impOk" style="margin-top:12px">Importar marcadas</button>`
    : '<p class="muted">No encontré nombres ni teléfonos. Prueba pegando más texto.</p>';
}
function descargar(nombre, txt) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([txt], {type: 'application/json'}));
  a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
}

/* ============ 9. NOTIFICACIONES (FASE 2) ============ */
let pushEstado = '';
const P = () => S.settings.push;
const srv = () => (P().server || '').trim().replace(/\/+$/, '');
async function api(path, body) {
  const r = await fetch(srv() + path, {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Token': P().token.trim()}, body: JSON.stringify(body || {})});
  if (r.status === 401) throw new Error('La clave no es correcta');
  if (!r.ok) throw new Error('El servidor respondió ' + r.status);
  return r.json();
}
/* Lista de recordatorios que el servidor debe avisar (próximos 7 días) */
function pendientesPush() {
  const now = Date.now(), lim = now + 7 * 864e5, out = [];
  for (const a of S.appts) {
    if (!VIVAS.includes(a.status) || at(a) <= now) continue;
    const c = cli(a.clientId); if (!c) continue;
    a.sent = a.sent || {};
    for (const [k, w] of plan(a)) {
      if (k === 'agendada' || !P().kinds[k] || a.sent[k] || w < creadoDe(a) || +w > lim || now - w > 2 * 36e5) continue;
      out.push({id: a.id + ':' + k, at: +w, title: `Enviar recordatorio a ${c.name.split(' ')[0]}`,
        body: `${KINDS[k]} · cita ${fCorta(a.date)}, ${h12(a.time)}\nToca para elegir el mensaje y enviarlo.`, url: `#enviar-${a.id}-${k}`});
    }
  }
  return out.sort((p, q) => p.at - q.at);
}
function pushPronto() { if (!S.settings.push?.ok) return; clearTimeout(window.__pushT); window.__pushT = setTimeout(() => syncPush(), 1500); }
async function syncPush(forzar) {
  if (!P().ok || !srv() || !navigator.onLine) return;
  const items = pendientesPush(), firma = JSON.stringify(items);
  if (!forzar && localStorage.getItem('agendaMelanne.pushSync') === firma) return;
  try { await api('/schedule', {items}); localStorage.setItem('agendaMelanne.pushSync', firma); }
  catch (e) { pushEstado = 'No se pudo sincronizar: ' + e.message; }
}
function guardarPushCampos() {
  const s = $('#pServer'), t = $('#pToken');
  if (s) P().server = s.value.trim(); if (t) P().token = t.value.trim();
  document.querySelectorAll('[data-pk]').forEach(x => P().kinds[x.dataset.pk] = x.checked);
}
const aB64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
async function activarPush() {
  guardarPushCampos(); save();
  const estado = m => { pushEstado = m; const e = $('#pEstado'); if (e) e.textContent = m; };
  if (!srv() || !P().token) return estado('Primero escribe la dirección del servidor y la clave.');
  const instalada = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  if (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator))
    return estado(instalada ? 'Este iPhone no permite notificaciones de apps web. Actualiza a iOS 16.4 o más reciente.' : 'Abre la app desde el ícono de MB Studio en la pantalla de inicio (no desde Safari) y vuelve a intentar.');
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') return estado('No diste permiso. Ve a Configuración del iPhone → Notificaciones → MB Studio → Permitir notificaciones.');
  try {
    estado('Activando…');
    const reg = await navigator.serviceWorker.ready;
    const r = await fetch(srv() + '/key'); if (!r.ok) throw new Error('No encontré el servidor. Revisa la dirección.');
    const {key} = await r.json();
    let sub = await reg.pushManager.getSubscription();
    if (sub && sub.options?.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') !== key) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: aB64(key)});
    await api('/subscribe', {subscription: sub.toJSON()});
    P().ok = true; save(); await syncPush(true);
    estado('Notificaciones activadas ✅ Toca “Enviar notificación de prueba”.'); render();
  } catch (e) { estado('No se pudo activar: ' + (e.message || e)); }
}
/* Al tocar una notificación se abre la app con el mensaje listo */
function irA(h) {
  if (!h) return;
  const m = /^#enviar-([a-z0-9]+)-(\w+)$/.exec(h);
  if (m) {
    const a = S.appts.find(x => x.id === m[1]);
    ui.tab = 'avisos'; closeSheet(); render();
    if (a && VIVAS.includes(a.status)) compose(m[2], a.id, a.clientId); else toast('Esa cita ya no está activa');
  } else if (h === '#avisos') { ui.tab = 'avisos'; render(); }
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

/* ============ 10. RESPALDO CIFRADO EN LA NUBE ============ */
// La contraseña vive solo en este iPhone (fuera de los datos respaldados). El servidor recibe todo ya cifrado.
const BK = 'agendaMelanne.bk';
const bk = () => { try { return JSON.parse(localStorage.getItem(BK)) || {}; } catch { return {}; } };
const setBk = o => { try { localStorage.setItem(BK, JSON.stringify({...bk(), ...o})); } catch {} };
const toB64 = u8 => { let t = ''; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(t); };
const fromB64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function llaveDe(pass, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']);
}
async function cifrarDatos(pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await llaveDe(pass, salt), new TextEncoder().encode(JSON.stringify(S))));
  return {v: 1, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct), n: S.clients.length, c: S.appts.length};
}
async function descifrarDatos(b, pass) {
  const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: fromB64(b.iv)}, await llaveDe(pass, fromB64(b.salt)), fromB64(b.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}
const fechaHora = ms => { const d = new Date(ms); return `${fCorta(ymd(d))} ${h12(`${pad(d.getHours())}:${pad(d.getMinutes())}`)}`; };
let bkEstado = '';
function bkMsg(m) { bkEstado = m; const e = $('#bkEstado'); if (e) e.textContent = m; }
async function respaldar(manual) {
  const b = bk();
  if (!b.on || !b.pass || !srv() || !P().token) { if (manual) bkMsg('Falta la dirección del servidor y la clave (sección Notificaciones).'); return; }
  if (!navigator.onLine) { if (manual) bkMsg('Sin internet. Se respaldará cuando vuelva la conexión.'); return; }
  try {
    if (manual) bkMsg('Respaldando…');
    await api('/backup', await cifrarDatos(b.pass));
    setBk({last: Date.now(), dirty: false});
    bkMsg('Último respaldo: ' + fechaHora(Date.now()) + ' ✅');
  } catch (e) { bkMsg('No se pudo respaldar: ' + e.message); }
}
function respaldoPronto() {
  let b; try { b = bk(); } catch { return; }   // al primer arranque aún no existe bk()
  if (!b.on) return;
  if (!b.dirty) setBk({dirty: true});
  clearTimeout(window.__bkT);
  const espera = Math.max(15e3, (b.last || 0) + 30 * 6e4 - Date.now());   // máximo un respaldo cada 30 min
  window.__bkT = setTimeout(() => respaldar(), espera);
}
function seccionRespaldo() {
  const b = bk();
  return `<div class="sec"><h3>Respaldo en la nube</h3><span class="st ${b.on ? 'st-ok' : 'st-done'}">${b.on ? 'Activado' : 'Apagado'}</span></div>
  <div class="card">
    <p class="small muted">Copia automática y <b>cifrada</b> en tu servidor cada vez que hay cambios (máximo cada 30 min). Se guarda una copia por día de los últimos 35 días. Solo se abre con tu contraseña de respaldo.</p>
    ${b.on ? `<p>Último respaldo: <b>${b.last ? fechaHora(b.last) : 'todavía no'}</b></p>
      <div class="stackgap"><button type="button" class="btn pri block" data-act="bkAhora">Respaldar ahora</button>
      <button type="button" class="btn block" data-act="bkRestaurar">Restaurar desde la nube</button>
      <button type="button" class="btn block ghost danger" data-act="bkOff">Apagar respaldo automático</button></div>`
    : `<label class="f">Crea una contraseña de respaldo<span class="h">Mínimo 6 caracteres.</span><input type="password" id="bkP1" autocomplete="new-password"></label>
      <label class="f">Repítela<input type="password" id="bkP2" autocomplete="new-password"></label>
      <div class="alert">Anota en <b>Notas</b> esta contraseña junto con la dirección y la clave del servidor. <b>Si la olvidas, nadie puede abrir los respaldos.</b></div>
      <div class="stackgap" style="margin-top:12px"><button type="button" class="btn pri block" data-act="bkOn">Activar respaldo automático</button>
      <button type="button" class="btn block" data-act="bkRestaurar">Restaurar desde la nube (iPhone nuevo)</button></div>`}
    <p id="bkEstado" class="small muted" style="margin-top:8px">${esc(bkEstado)}</p>
  </div>`;
}
async function bkActivar() {
  guardarPushCampos(); save();
  const p1 = $('#bkP1').value, p2 = $('#bkP2').value;
  if (p1.length < 6) return bkMsg('La contraseña debe tener al menos 6 caracteres.');
  if (p1 !== p2) return bkMsg('Las contraseñas no coinciden.');
  if (!srv() || !P().token) return bkMsg('Primero escribe la dirección del servidor y la clave (sección Notificaciones).');
  setBk({on: true, pass: p1, last: 0, dirty: true});
  await respaldar(true); render();
}
async function bkRestaurar() {
  guardarPushCampos(); save();
  if (!srv() || !P().token) return bkMsg('Primero escribe la dirección del servidor y la clave (sección Notificaciones).');
  let items;
  try { items = (await api('/backup/list')).items; } catch (e) { return bkMsg('No se pudo leer la nube: ' + e.message); }
  if (!items.length) return bkMsg('Todavía no hay respaldos en la nube.');
  openSheet('Restaurar desde la nube', `<p class="small muted">Elige la copia. Lo que hay ahora en este iPhone se reemplazará.</p>
    <div class="list">${items.map((x, i) => `<label class="item"><input type="radio" name="bkSel" value="${esc(x.key)}"${i ? '' : ' checked'}><div class="grow"><div class="t">${x.at ? fechaHora(x.at) : esc(x.key.slice(3))}${i ? '' : ' · la más reciente'}</div><div class="s">${+x.n || 0} clientas · ${+x.c || 0} citas</div></div></label>`).join('')}</div>
    <label class="f">Contraseña de respaldo<input type="password" id="bkPass" value="${esc(bk().pass || '')}" autocomplete="current-password"></label>
    <button class="btn pri block" style="margin-top:14px" data-act="bkRestaurarOk">Restaurar esta copia</button>
    <p id="bkR" class="small muted"></p>`);
}
async function bkRestaurarOk() {
  const key = document.querySelector('[name=bkSel]:checked')?.value, pass = $('#bkPass').value, out = $('#bkR');
  out.textContent = 'Descargando y abriendo…';
  try {
    const blob = await (await fetch(srv() + '/backup/get', {method: 'POST', headers: {'Content-Type': 'application/json', 'X-Token': P().token}, body: JSON.stringify({key})})).json();
    if (!blob.ct) throw new Error(blob.error || 'copia vacía');
    let d;
    try { d = await descifrarDatos(blob, pass); } catch { out.textContent = 'Contraseña incorrecta.'; return; }
    if (!Array.isArray(d.clients) || !Array.isArray(d.appts)) throw new Error('copia dañada');
    if (!(await pregunta(`Esta copia tiene <b>${d.clients.length} clientas</b> y <b>${d.appts.length} citas</b>. ¿Reemplazar lo que hay en este iPhone?`, [{t: 'No'}, {t: 'Restaurar', v: 1, cls: 'pri'}]))) return;
    restaurarDatos(d);
    setBk({on: true, pass, last: Date.now(), dirty: false});
    closeSheet(); render(); toast('Datos restaurados ✅');
  } catch (e) { out.textContent = 'No se pudo restaurar: ' + e.message; }
}
/* Reemplaza los datos conservando lo que es propio de este iPhone (servidor y notificaciones) */
function restaurarDatos(d) {
  const push = S.settings.push;
  S = d;
  S.settings = {...DEF().settings, ...S.settings, push};
  S.settings.tpl = {...TPL, ...(S.settings.tpl || {})};
  S.settings.custom = S.settings.custom || [];
  save(); syncPush(true);
}

/* ============ EVENTOS ============ */
const ACT = {
  tab: d => { ui.tab = d.t; closeSheet(); render(); scrollTo(0, 0); },
  view: d => { ui.view = d.v; render(); },
  hoy: () => { ui.cur = today(); render(); },
  mv: d => { const n = +d.n, c = new Date(ui.cur); if (ui.view === 'dia') c.setDate(c.getDate() + n); else if (ui.view === 'semana') c.setDate(c.getDate() + 7 * n); else { c.setDate(1); c.setMonth(c.getMonth() + n); } ui.cur = c; render(); },
  goDay: d => { ui.cur = pd(d.d); ui.view = 'dia'; render(); scrollTo(0, 0); },
  wk: d => { ui.wk = addD(ui.wk, 7 * d.n); render(); },
  close: closeSheet,
  newAppt: d => formCita(null, {clientId: d.cid}),
  appt: d => verCita(d.id),
  editAppt: d => formCita(S.appts.find(a => a.id === d.id)),
  cancelAppt: d => cancelar(d.id),
  delAppt: async d => { if (await pregunta('¿Borrar esta cita para siempre? Si solo se canceló, mejor usa “Cancelar cita”.', [{t: 'No'}, {t: 'Borrar', v: 1, cls: 'pri'}])) { S.appts = S.appts.filter(a => a.id !== d.id); save(); closeSheet(); render(); } },
  compose: d => compose(d.k, d.id, d.cid),
  pushOn: () => activarPush(),
  bkOn: () => bkActivar(),
  bkAhora: () => { guardarPushCampos(); save(); respaldar(true); },
  bkRestaurar: () => bkRestaurar(),
  bkRestaurarOk: () => bkRestaurarOk(),
  bkOff: async () => { if (await pregunta('¿Apagar el respaldo automático? Las copias que ya están en la nube se borran solas en 35 días.', [{t: 'No'}, {t: 'Apagar', v: 1, cls: 'pri'}])) { setBk({on: false, pass: ''}); render(); } },
  pushTest: async () => { try { const r = await api('/test'); toast(r.results?.some(x => x === 201 || x === 200) ? 'Prueba enviada: revisa tus notificaciones' : 'El servidor no tiene este iPhone registrado: toca Activar'); } catch (e) { toast(e.message); } },
  wpick: (d, el) => { document.querySelectorAll('#wopts .chip').forEach(b => b.classList.toggle('on', b === el)); $('#wtxt').value = texto(d.k, S.appts.find(x => x.id === sheet.dataset.a) || null, cli(sheet.dataset.c)); wUpdate(); },
  addMsg: () => { S.settings.custom.push({id: 'm' + uid(), name: 'Mi mensaje', text: 'Hola {nombre} 💕 '}); save(); render(); },
  delMsg: d => { S.settings.custom = S.settings.custom.filter(x => x.id !== d.id); save(); render(); },
  addExtra: d => { $('#extras').insertAdjacentHTML('beforeend', extraRow({name: d.n || '', price: d.p ?? ''})); calcTotal(); if (!d.n) $('#extras .ex:last-child input').focus(); },
  delExtra: (d, el) => { el.closest('.ex').remove(); calcTotal(); },
  cobrar: d => {
    const a = S.appts.find(x => x.id === d.id);
    $('#askBody').innerHTML = `<h3>¿Cuánto se cobró?</h3><p class="small muted">${esc(cli(a.clientId)?.name || '')} · ${esc(svc(a.serviceId)?.name || '')}. Cámbialo si al final fue otro precio.</p>
      <input id="cobro" type="number" inputmode="numeric" value="${a.price}"><div class="row end" style="margin-top:14px"><button class="btn" data-x="0">Cancelar</button><button class="btn pri" data-x="1">Guardar</button></div>`;
    $('#askBody').onclick = e => {
      const b = e.target.closest('[data-x]'); if (!b) return;
      if (b.dataset.x === '1') { const v = +$('#cobro').value || 0; if (v !== a.price) { a.base = v - (a.extras || []).reduce((s, x) => s + x.price, 0); a.price = v; } ACT.st({id: a.id, s: 'completada'}); }
      ask.close();
    };
    ask.showModal(); setTimeout(() => $('#cobro').select(), 50);
  },
  st: d => { const a = S.appts.find(x => x.id === d.id); a.sent = a.sent || {}; a.status = d.s; if (d.s === 'confirmada') a.sent.agendada = a.sent.agendada || 'omitido'; save(); toast(STATUS[d.s].t); const eraCita = sheet.open && sheetCtx === 'appt'; closeSheet(); render(); if (d.s === 'confirmada' && eraCita) verCita(a.id); },
  omit: d => { const a = S.appts.find(x => x.id === d.id); a.sent[d.k] = 'omitido'; save(); render(); },
  cambiaCli: () => { $('#cliSel').innerHTML = buscaCli(); $('[name=clientId]').value = ''; $('#cq').focus(); },
  pickCli: d => { const c = cli(d.id); $('[name=clientId]').value = c.id; $('#cliSel').innerHTML = selCli(c); },
  client: d => verClienta(d.id),
  newClient: () => formClienta(null),
  editClient: d => formClienta(cli(d.id)),
  delClient: async d => { const n = S.appts.filter(a => a.clientId === d.id).length; if (await pregunta(`¿Eliminar a esta clienta${n ? ` y sus ${n} citas` : ''}?`, [{t: 'No'}, {t: 'Eliminar', v: 1, cls: 'pri'}])) { S.clients = S.clients.filter(c => c.id !== d.id); S.appts = S.appts.filter(a => a.clientId !== d.id); save(); closeSheet(); render(); } },
  cf: d => { ui.cf = d.f; render(); },
  addSvc: () => { S.services.push({id: uid(), name: 'Nuevo servicio', price: 0, dur: 60, freq: 21}); save(); render(); },
  delSvc: async d => { if (S.services.length > 1 && await pregunta('¿Quitar este servicio? Las citas pasadas lo conservan como “Otro”.', [{t: 'No'}, {t: 'Quitar', v: 1, cls: 'pri'}])) { S.services = S.services.filter(s => s.id !== d.id); save(); render(); } },
  tplReset: async () => { if (await pregunta('¿Restaurar todos los mensajes originales?', [{t: 'No'}, {t: 'Restaurar', v: 1, cls: 'pri'}])) { S.settings.tpl = {...TPL}; save(); render(); } },
  noLogo: () => { S.settings.logo = ''; save(); render(); },
  importar,
  impLeer: () => { imp = leerNotas($('#impTxt').value); impRender(); },
  impOk: () => {
    const fr = +$('#impFreq').value; let n = 0;
    for (const x of imp) if (x.on && x.name.trim()) { S.clients.push({id: uid(), name: x.name.trim(), phone: x.phone, freq: fr, notes: '', created: Date.now()}); n++; }
    save(); closeSheet(); ui.tab = 'clientas'; render(); toast(`${n} clientas importadas`);
  },
  backup: () => { descargar(`agenda-respaldo-${ymd(new Date())}.json`, JSON.stringify(S)); toast('Respaldo descargado'); },
  wipe: async () => { if (await pregunta('¿Borrar <b>todas</b> las clientas y citas? Descarga un respaldo antes.', [{t: 'No'}, {t: 'Borrar todo', v: 1, cls: 'pri'}])) { S = DEF(); save(); render(); } }
};
document.addEventListener('click', e => {
  const s = e.target.closest('[data-sent]');
  if (s) { // se abrió WhatsApp: marcar como enviado
    const a = S.appts.find(x => x.id === s.dataset.sent);
    if (a) { a.sent = a.sent || {}; a.sent[s.dataset.kind] = Date.now(); if (s.dataset.kind === 'cancelada') { a.status = 'cancelada'; toast('Cita cancelada'); } }
    else if (s.dataset.kind === 'toca') { const c = cli(s.dataset.cid); if (c) c.tocaEnviado = Date.now(); }
    save(); setTimeout(() => { if (sheetCtx === 'compose') closeSheet(); render(); }, 400);
    return;
  }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.tagName === 'A') e.preventDefault();
  ACT[el.dataset.act]?.(el.dataset, el, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-form]'); if (!f) return;
  e.preventDefault();
  const t = f.dataset.form;
  if (t === 'appt') guardarCita(f, e.submitter?.value || 'solo');
  else if (t === 'settings') guardarAjustes(f);
  else if (t === 'client') {
    const fd = Object.fromEntries(new FormData(f));
    const freq = fd.freq;
    const id = f.dataset.id, c = id ? cli(id) : {id: uid(), created: Date.now()};
    Object.assign(c, {name: fd.name.trim(), phone: fd.phone.trim(), freq: +freq || 21, ultima: fd.ultima || '', notes: fd.notes.trim()});
    if (!id) S.clients.push(c);
    save(); toast('Clienta guardada'); verClienta(c.id); render();
  }
});
document.addEventListener('input', e => {
  if (e.target.id === 'cq') cqRender(e.target.value);
  if (e.target.id === 'wtxt') wUpdate();
  if (e.target.closest?.('form[data-form=appt]')) calcTotal();
  if (e.target.id === 'csearch') { ui.cq = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#csearch'); n.focus(); n.setSelectionRange(pos, pos); }
  const i = e.target.dataset;
  if (i.impn) imp[i.impn].name = e.target.value;
  if (i.impt) imp[i.impt].phone = digits(e.target.value);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.imp) imp[t.dataset.imp].on = t.checked;
  if (t.id === 'logoIn' && t.files[0]) subirLogo(t.files[0]);
  if (t.id === 'restoreIn' && t.files[0]) {
    t.files[0].text().then(async txt => {
      try {
        const d = JSON.parse(txt); if (!Array.isArray(d.clients) || !Array.isArray(d.appts)) throw 0;
        if (await pregunta(`Este respaldo tiene ${d.clients.length} clientas y ${d.appts.length} citas. ¿Reemplazar lo que hay ahora?`, [{t: 'No'}, {t: 'Restaurar', v: 1, cls: 'pri'}])) { restaurarDatos(d); render(); toast('Respaldo restaurado'); }
      } catch { toast('Ese archivo no es un respaldo válido'); }
    });
  }
  if (t.name === 'serviceId' && t.form?.dataset.form === 'appt') { const s = svc(t.value); if (s) { t.form.price.value = s.price; t.form.dur.value = s.dur; calcTotal(); } }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) { loadWx(); render(); syncPush(); } });
setInterval(() => { if (!sheet.open && !ask.open && document.activeElement?.tagName !== 'INPUT') render(); else badge(); }, 60e3);

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', e => irA(e.data?.ir));
}
window.addEventListener('hashchange', () => irA(location.hash));
render();
loadWx();
irA(location.hash);
syncPush();
if (bk().on && (bk().dirty || Date.now() - (bk().last || 0) > 864e5)) respaldoPronto();
}
