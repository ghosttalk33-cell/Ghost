/* PeptidePraat: de app. Zonder bibliotheken. */
(() => {
'use strict';

const C = JSON.parse(document.getElementById('config').textContent);
const wortel = document.getElementById('app');
const groot = matchMedia('(min-width: 860px)');
const aanraak = matchMedia('(pointer: coarse)');
const S = { sessie: null, chats: [], beheer: 0, chat: null, tab: 'chats' };

/* ---------- Hulp ---------- */

/** Element maken. Tekst gaat altijd als tekst op de pagina, nooit als HTML. */
function h(tag, eig, ...kind) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(eig || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (['value', 'checked', 'disabled', 'hidden', 'autoplay', 'controls'].includes(k)) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kind.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  return e;
}

const PADEN = {
  chats: 'M4 5h16v11H9l-5 4z', leden: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 6.3M18 14.6c2.1.8 3.5 2.7 3.5 5.4',
  beheer: 'M12 3l7.5 3v5.5c0 4.6-3.1 7.9-7.5 9.5-4.4-1.6-7.5-4.9-7.5-9.5V6zM9 12l2.2 2.2L15.2 10', ik: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.6-4 3.6-6 7.5-6s6.9 2 7.5 6',
  terug: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', stuur: 'M4 12l16-8-6 16-3-6.5z', mic: 'M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3',
  sluit: 'M6 6l12 12M18 6L6 18', zoek: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', punten: 'M12 5.5v.01M12 12v.01M12 18.5v.01', onder: 'M6 9l6 6 6-6',
  vast: 'M9 4h6l-1 6 3.5 3.5h-11L10 10zM12 13.5V20', antwoord: 'M10 6L4 11.5 10 17M4.5 11.5H14c3.5 0 6 2.3 6 6', kopie: 'M9 9h11v11H9zM5 15H4V4h11v1', pen: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19z',
  weg: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', vlag: 'M6 21V4h12l-2.5 4L18 12H6', oog: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.500 12 18.500 2.500 12 2.500 12zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  foto: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.500 9v.01', bestand: 'M6 3h8l4 4v14H6zM14 3v4h4', poll: 'M5 20V10M12 20V4M19 20v-7', klok: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM12 7.500V12l3 2',
  door: 'M14 6l6 5.500-6 5.500M19.500 11.500H10c-3.500 0-6 2.300-6 6', omhoog: 'M12 19V5M6 11l6-6 6 6', omlaag: 'M12 5v14M6 13l6 6 6-6', ster: 'M12 4l2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z', lijst: 'M8 6h12M8 12h12M8 18h12M4 6v.01M4 12v.01M4 18v.01',
  camera: 'M4 7.500h3.500L9 5h6l1.500 2.500H20V19H4zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z', stop: 'M7 7h10v10H7z', slot: 'M6.500 11h11v9h-11zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  deel: 'M12 15V3.5M8 7l4-4 4 4M8 10.500H5.500V21h13V10.500H16', telefoon: 'M7 2.500h10v19H7zM11 18.500h2',
  map: 'M3.500 7.500a2 2 0 0 1 2-2h4l2 2.500h7a2 2 0 0 1 2 2v7.500a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z',
  megafoon: 'M4 10v4h3l8 4.500v-13L7 10zM7 14l1.500 5.500h2.500L9.800 15.300M18 9.500a3.500 3.500 0 0 1 0 5', microscoop: 'M10 3.500l4 1.500-3 8-4-1.500zM6 11l6.500 2.500M13.500 7.500a6 6 0 0 1 1.500 11.500M5 20.500h14M8 17h5',
  boek: 'M12 6.500C10 5 7 4.500 3.500 5v13.500c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500zM12 6.500V20', plek: 'M12 21c4.500-4.800 6.500-8 6.500-11a6.500 6.500 0 0 0-13 0c0 3 2 6.200 6.500 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  praat: 'M4 5h16v11.500h-8.500L7 20v-3.500H4zM8.500 10.800v.01M12 10.800v.01M15.500 10.800v.01', speel: 'M8 5l11 7-11 7z', pauze: 'M8.500 5.500v13M15.500 5.500v13', zon: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400', maan: 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z',
  bel: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4', 'bel-uit': 'M6 16V11a6 6 0 0 1 9-5.200M18 11v5l1.500 2h-15M10 20.500h4M4 4l16 16', vink: 'M4 12.500l5 5L20 7', vinken: 'M1.500 12.500l5 5L17 7M11.500 16l1.500 1.500L23 7',
};
const NS = 'http://www.w3.org/2000/svg';
function icoon(naam, klasse) {
  const s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i ' + (klasse || '')); s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', PADEN[naam]); s.append(p);
  return s;
}
const icoonknop = (naam, label, fn, klasse) => h('button', { type: 'button', class: 'kn-icoon ' + (klasse || ''), 'aria-label': label, title: label, onclick: fn }, icoon(naam));

function toast(tekst) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast', role: 'status' }, tekst);
  // In een open venster moet de melding in dat venster staan, anders zit hij erachter.
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t);
  setTimeout(() => t.remove(), 4000);
}

/** Popup bovenin als er iets binnenkomt terwijl je in de app zit. */
function popup(m) {
  if (m.pad && S.sessie.ik?.toegang === 'wacht') return kijkofertoegang();
  if (!m.chat && !m.pad || m.chat && S.chat?.id === m.chat && !document.hidden) return S.chat && ververs(S.chat).catch(() => {});
  document.querySelector('.popup')?.remove();
  const c = S.chats.find(x => x.id === m.chat);
  const p = h('button', { type: 'button', class: 'popup', 'aria-live': 'polite', onclick: () => { p.remove(); ga(m.pad || '/chat/' + m.chat); } }, c ? chatbeeld(c, 'k') : null,
    h('span', { class: 'vul' }, h('strong', { class: 'kap' }, m.titel), h('span', { class: 'kap' }, m.kort || m.tekst)));
  let y0 = 0;
  p.addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  p.addEventListener('touchmove', e => { if (y0 - e.touches[0].clientY > 24) p.remove(); }, { passive: true });
  document.body.append(p); tril([40, 40, 40]);
  setTimeout(() => p.remove(), 5000);
  haalchats().then(tekenlijst).catch(() => {});
}

async function sessie() {
  const r = await fetch(C.app + '?pp=sessie', { cache: 'no-store', credentials: 'same-origin' });
  if (!r.ok) throw new Error('De app is even niet bereikbaar.');
  S.sessie = await r.json();
  return S.sessie;
}

async function api(methode, pad, data, opnieuw) {
  const u = new URL(C.api);
  const [weg, vraag] = pad.split('?');
  if (u.searchParams.has('rest_route')) u.searchParams.set('rest_route', u.searchParams.get('rest_route') + weg);
  else u.pathname += weg;
  new URLSearchParams(vraag || '').forEach((v, k) => u.searchParams.set(k, v));
  const kop = { 'X-PCB': '1' };
  if (S.sessie?.nonce) kop['X-WP-Nonce'] = S.sessie.nonce;
  const form = data instanceof FormData;
  if (data && !form) kop['Content-Type'] = 'application/json';
  let r;
  try {
    r = await fetch(u, { method: methode, headers: kop, body: data ? (form ? data : JSON.stringify(data)) : undefined, cache: 'no-store', credentials: 'same-origin' });
  } catch (_) {
    throw new Error('Geen verbinding.');
  }
  const j = await r.json().catch(() => null);
  if (r.ok && j !== null) return j;
  if (j?.code === 'rest_cookie_invalid_nonce' && !opnieuw) {
    await sessie();
    if (!S.sessie.ik) { teken(); throw new Error('Je bent uitgelogd. Log opnieuw in.'); }
    return api(methode, pad, data, true);
  }
  const f = new Error(j?.message || (r.status === 413 ? 'Dit bestand is te groot.' : 'Er ging iets mis. Probeer het opnieuw.'));
  f.status = r.status; f.code = j?.code;
  throw f;
}
const get = pad => api('GET', pad);
const post = (pad, data) => api('POST', pad, data || {});
/** Actie met foutmelding in beeld; geeft null bij een fout. */
const doe = async p => { try { return await p; } catch (e) { toast(e.message); return null; } };

const ga = pad => { if (location.hash === '#' + pad) teken(); else location.hash = pad; };

const KLEUREN = ['#a8473c', '#1d4f91', '#1f6b4f', '#8a4b08', '#6a3d9a', '#0b6477', '#8c2f6b', '#4d5a1f'];
const NAAMKLEUR_DONKER = ['#ff9aa6', '#9cc3ff', '#8fd9b8', '#f0b878', '#cfb2f2', '#86d3e4', '#f0a5d3', '#cbd98f'];
/* Licht, donker of net als de telefoon. */
const systeemdonker = matchMedia('(prefers-color-scheme: dark)');
const thema = () => { try { return localStorage.getItem('pcb-thema') || 'auto'; } catch (_) { return 'auto'; } };
const isdonker = () => thema() === 'auto' ? systeemdonker.matches : thema() === 'donker';
function zetthema(t) {
  if (t) try { localStorage.setItem('pcb-thema', t); } catch (_) {}
  document.documentElement.dataset.thema = isdonker() ? 'donker' : 'licht';
  document.querySelectorAll('meta[name=theme-color]').forEach(m => { m.content = isdonker() ? '#060b16' : '#f6f8fc'; });
}
zetthema();
const letters = () => { try { return localStorage.getItem('pcb-letters') || '100%'; } catch (_) { return '100%'; } };
document.documentElement.style.fontSize = letters();
systeemdonker.addEventListener('change', () => zetthema());
const naamkleur = id => (isdonker() ? NAAMKLEUR_DONKER : KLEUREN)[id % 8];
function avatar(lid, klasse) {
  if (lid.avatar) return h('img', { class: 'ava ' + (klasse || ''), src: lid.avatar, alt: '', loading: 'lazy' });
  const w = lid.naam.split(' ').filter(Boolean);
  return h('span', { class: 'ava ' + (klasse || ''), style: 'background:' + KLEUREN[lid.id % 8], 'aria-hidden': 'true' }, ([...w[0]][0] + (w[1] ? [...w[1]][0] : '')).toUpperCase());
}
/** Bekende groepsicoontjes krijgen een eigen tekening. Elke andere emoji blijft gewoon een emoji. */
const GROEPICOON = { '📣': 'megafoon', '💬': 'praat', '🔬': 'microscoop', '📚': 'boek', '📍': 'plek' };
const chatbeeld = (c, k) => c.ander ? avatar(c.ander, k) : h('span', { class: 'ava groep t' + c.id % 6 + ' ' + (k || ''), 'aria-hidden': 'true' }, GROEPICOON[c.icoon || '💬'] ? icoon(GROEPICOON[c.icoon || '💬']) : c.icoon);
const tril = ms => { try { navigator.vibrate?.(ms); } catch (_) {} };
const skelet = n => h('div', { class: 'skelet', role: 'status', 'aria-label': 'Laden' }, Array.from({ length: n }, () => h('div', {}, h('i'), h('span', {}, h('b'), h('b')))));
const rolbadge = r => r && h('span', { class: 'rol ' + r }, r === 'baas' ? 'Beheerder' : 'Moderator');

const dag = t => new Date(t).toDateString();
const klok = t => new Date(t).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });
function dagnaam(t) {
  const d = new Date(t), v = new Date(); v.setDate(v.getDate() - 1);
  if (dag(t) === new Date().toDateString()) return 'Vandaag';
  if (dag(t) === v.toDateString()) return 'Gisteren';
  return d.toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
const kortetijd = t => dag(t) === new Date().toDateString() ? klok(t) : new Date(t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' });
const moment = t => new Date(t).toLocaleString('nl-NL', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Links klikbaar maken en *vet* tonen. */
function opmaak(tekst, noemt = []) {
  if (noemt.length) {
    const namen = noemt.map(l => l.naam).sort((a, b) => b.length - a.length).map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return tekst.split(new RegExp('(@(?:' + namen.join('|') + '))(?![\\p{L}\\p{N}])', 'giu')).map((deel, i) => {
      if (i % 2 === 0) return opmaak(deel);
      const l = noemt.find(x => x.naam.toLowerCase() === deel.slice(1).toLowerCase()), ik = S.sessie.ik;
      return h('button', { type: 'button', class: 'noem' + (l && l.id === ik?.id ? ' ik' : ''), onclick: () => l && ik && toonlid(l.id) }, deel);
    });
  }
  const uit = [];
  let rest = 0;
  for (const m of tekst.matchAll(/https?:\/\/[^\s<>"]+|(?<![\p{L}\p{N}*])\*([^*\n]+)\*(?![\p{L}\p{N}*])/gu)) {
    uit.push(tekst.slice(rest, m.index));
    if (m[1]) uit.push(h('strong', {}, m[1]));
    else {
      const url = m[0].replace(/[.,;:!?)\]'*]+$/, '');
      uit.push(h('a', { href: url, target: '_blank', rel: 'noopener nofollow ugc' }, url), m[0].slice(url.length));
    }
    rest = m.index + m[0].length;
  }
  uit.push(tekst.slice(rest));
  return uit;
}

/* ---------- Vensters ---------- */

function blad(...inhoud) {
  const d = h('dialog', { class: 'blad', onclick: e => { if (e.target === d) d.close(); }, onclose: () => d.remove() }, h('div', { class: 'stapel' }, h('span', { class: 'greep' }), inhoud));
  veegdicht(d);
  document.body.append(d);
  d.showModal();
  return d;
}
/** Venster omlaag vegen om te sluiten, zoals in andere apps. */
function veegdicht(d) {
  let y0 = null, dy = 0;
  const vak = d.firstChild;
  d.addEventListener('touchstart', e => { y0 = vak.scrollTop <= 0 && !e.target.closest('input,textarea,select') ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
  d.addEventListener('touchmove', e => {
    if (y0 === null) return;
    dy = e.touches[0].clientY - y0;
    if (dy < 0 || vak.scrollTop > 0) { d.style.translate = ''; dy = 0; return; }
    if (e.cancelable) e.preventDefault();
    d.style.translate = '0 ' + dy + 'px';
  }, { passive: false });
  const los = () => {
    if (dy > 90) { d.style.transition = 'translate .18s ease-in'; d.style.translate = '0 100%'; setTimeout(() => d.close(), 170); }
    else if (dy) { d.style.transition = 'translate .2s'; d.style.translate = ''; setTimeout(() => { d.style.transition = ''; }, 220); }
    y0 = null; dy = 0;
  };
  d.addEventListener('touchend', los); d.addEventListener('touchcancel', los);
}
function vraag(titel, tekst, knop, gevaar, liever) {
  return new Promise(klaar => {
    let ja = false;
    const d = blad(h('h2', {}, titel), tekst && h('p', {}, tekst), h('div', { class: 'knoppen' },
      liever && h('button', { type: 'button', class: 'knop', onclick: () => d.close() }, liever),
      h('button', { type: 'button', class: 'knop' + (gevaar ? ' gevaar' : liever ? ' licht' : ''), onclick: () => { ja = true; d.close(); } }, knop),
      !liever && h('button', { type: 'button', class: 'knop licht', onclick: () => d.close() }, 'Annuleren')));
    d.addEventListener('close', () => klaar(ja));
  });
}
/** Keuzemenu. Elke keuze: [icoon, tekst, functie, gevaar]. */
function menu(boven, keuzes) {
  const d = blad(boven, h('div', { class: 'keuzes' }, keuzes.filter(Boolean).map(([i, t, fn, gevaar]) =>
    h('button', { type: 'button', class: gevaar ? 'gevaar' : '', onclick: () => { d.close(); fn(); } }, icoon(i), t))));
  return d;
}
/** Foto op volledig scherm: knijpen of dubbeltikken om in te zoomen, vegen voor de volgende, omlaag om te sluiten. */
function beeld(src, lijst = [src]) {
  let nr = Math.max(0, lijst.indexOf(src)), z = 1, x = 0, y = 0, tik = 0, begin = null;
  const vingers = new Map();
  const img = h('img', { alt: 'Foto op volledig scherm', draggable: 'false' });
  const zet = zacht => { img.style.transition = zacht ? 'transform .2s' : ''; img.style.transform = `translate(${x}px,${y}px) scale(${z})`; };
  const teller = h('span', { class: 'teller', hidden: lijst.length < 2 });
  const opslaan = h('a', { class: 'kn-icoon opslaan', 'aria-label': 'Foto opslaan', title: 'Foto opslaan' }, icoon('omlaag'));
  const naar = n => { nr = (n + lijst.length) % lijst.length; z = 1; x = y = 0; zet(); img.src = opslaan.href = lijst[nr]; opslaan.download = 'peptidepraat-foto.jpg'; teller.textContent = nr + 1 + ' van ' + lijst.length; };
  const grens = () => { const mx = innerWidth * (z - 1) / 2, my = innerHeight * (z - 1) / 2; x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y)); };
  const stand = () => { const p = [...vingers.values()]; begin = { x, y, z, px: p.reduce((a, q) => a + q.x, 0) / p.length, py: p.reduce((a, q) => a + q.y, 0) / p.length, ver: p[1] ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }; };
  const vak = h('div', { class: 'foto-vak',
    onpointerdown: e => { vingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); vak.setPointerCapture(e.pointerId); stand(); },
    onpointermove: e => {
      if (!vingers.has(e.pointerId)) return;
      vingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const p = [...vingers.values()], px = p.reduce((a, q) => a + q.x, 0) / p.length, py = p.reduce((a, q) => a + q.y, 0) / p.length;
      if (p[1] && begin.ver) z = Math.max(1, Math.min(6, begin.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / begin.ver));
      x = begin.x * z / begin.z + px - begin.px; y = begin.y * z / begin.z + py - begin.py;
      if (z > 1) grens(); else if (!p[1]) { if (Math.abs(x) > Math.abs(y)) y = 0; else x = 0; }
      zet();
    },
    onpointerup: e => {
      const los = vingers.size === 1; vingers.delete(e.pointerId);
      if (!los) return stand();
      if (z === 1) {
        if (y > 110) return d.close();
        if (Math.abs(x) > 70 && lijst.length > 1) return naar(nr + (x < 0 ? 1 : -1));
        const stil = Math.hypot(x, y) < 8; x = y = 0; zet(true);
        if (!stil) return;
      }
      if (Math.hypot(e.clientX - begin.px, e.clientY - begin.py) > 8) return;
      if (Date.now() - tik < 320) { tik = 0; if (z > 1) { z = 1; x = y = 0; } else { z = 2.5; x = (innerWidth / 2 - e.clientX) * 1.5; y = (innerHeight / 2 - e.clientY) * 1.5; grens(); } zet(true); } else tik = Date.now();
    },
    onpointercancel: e => { vingers.delete(e.pointerId); if (z === 1) x = y = 0; zet(true); },
    onwheel: e => { e.preventDefault(); z = Math.max(1, Math.min(6, z * (e.deltaY < 0 ? 1.15 : .87))); grens(); zet(); } }, img);
  const d = h('dialog', { class: 'beeld', 'aria-label': 'Foto', onclose: () => d.remove(), onkeydown: e => { if (lijst.length > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) naar(nr + (e.key === 'ArrowRight' ? 1 : -1)); } }, vak, teller, opslaan, icoonknop('sluit', 'Sluiten', () => d.close(), 'sluit'));
  naar(nr);
  document.body.append(d);
  d.showModal();
}

const veld = (label, el, uitleg) => h('label', { class: 'veld' }, label, el, uitleg && h('small', {}, uitleg));
const vink = (label, naam, aan) => h('label', { class: 'vink' }, h('input', { type: 'checkbox', name: naam, checked: !!aan }), h('span', {}, label));
/** Formulier dat de knop vergrendelt en fouten onder de velden toont. */
function formulier(velden, knop, verstuur) {
  const fout = h('p', { class: 'fout', role: 'alert' }), k = h('button', { class: 'knop' }, knop);
  const f = h('form', { class: 'stapel', onsubmit: async e => {
    e.preventDefault();
    fout.textContent = ''; k.disabled = true;
    const d = Object.fromEntries(new FormData(f));
    f.querySelectorAll('input[type=checkbox][name]').forEach(x => { d[x.name] = x.checked ? 1 : 0; });
    try { await verstuur(d, f); } catch (er) { fout.textContent = er.message; }
    k.disabled = false;
  } }, velden, fout, k);
  return f;
}

/* ---------- Welkom, inloggen en aanmelden ---------- */

// In localStorage, zodat de uitnodiging er nog is als iemand eerst de app installeert en daar pas een account maakt.
const uitnodiging = () => { try { return localStorage.getItem('pcb-uitnodiging') || ''; } catch (_) { return ''; } };

function regellijst() {
  return h('ol', { class: 'regels' }, S.sessie.regels.split('\n').filter(r => r.trim()).map(r => h('li', {}, r)));
}

const spamtip = wat => h('p', { class: 'spamtip' }, h('strong', {}, wat + ' ontvangen? Kijk in je spam.'), S.sessie.afzender && [' De mail komt van ', h('span', { class: 'heel' }, S.sessie.afzender), '.']);

function welkomscherm(stap) {
  const s = S.sessie;
  const naar = p => () => { location.hash = p; };
  const merk = klein => h('div', { class: 'merk' }, h('img', { src: C.map + 'icoon-192.png?i=3', alt: '' }), h('h1', {}, s.naam), !klein && h('p', {}, s.welkom));
  const na = async () => { try { localStorage.removeItem('pcb-uitnodiging'); } catch (_) {} await sessie(); await haalchats(); location.hash = '/'; teken(); vraagopslag(); };
  let kern;

  if (stap === 'installeren') {
    kern = [merk(true), installatiehulp(), h('button', { type: 'button', class: 'knop licht', onclick: naar(s.ik ? '/' : '/welkom') }, s.ik ? 'Terug naar de chats' : 'Terug')];
    if (!s.ik && !alsapp()) {
      kern.splice(2, 0, h('div', { class: 'kaart' }, h('h2', {}, 'Daarna maak je je account'),
        h('p', {}, 'Open de app op je telefoon en tik op "Lid worden". Heb je al een account? Dan log je daar in.')));
    }
    // Een iPhone geeft de app een eigen opslag. Zet de uitnodiging daarom in het startadres.
    if (ios && uitnodiging()) document.querySelector('link[rel=manifest]').href = C.app + '?pp=manifest&u=' + encodeURIComponent(uitnodiging());
  } else if (s.ik) {
    const ban = s.ik.toegang === 'ban';
    kern = [merk(true), h('div', { class: 'kaart' },
      h('h2', {}, ban ? 'Je hebt geen toegang meer' : 'Je aanmelding is binnen'),
      h('p', {}, ban ? 'De beheerder heeft je toegang ingetrokken.' : 'De beheerder kijkt er zo snel mogelijk naar. Laat je een melding sturen, dan weet je het meteen. Je krijgt ook een mail.'),
      !ban && kanpush() && Notification.permission !== 'granted' && h('button', { type: 'button', class: 'knop', onclick: async e => { const kn = e.currentTarget; if (await doe(pushaan().then(() => 1))) kn.remove(); } }, 'Stuur me een melding'),
      !ban && h('button', { type: 'button', class: 'knop licht', onclick: kijkofertoegang }, 'Opnieuw kijken'),
      !ban && downloadknop(),
      h('button', { type: 'button', class: 'knop licht', onclick: uitloggen }, 'Uitloggen'),
      h('button', { type: 'button', class: 'tekstknop', onclick: accountweg }, 'Mijn account verwijderen'))];
  } else if (stap === 'inloggen') {
    kern = [merk(true), h('div', { class: 'kaart' }, h('h2', {}, 'Inloggen'),
      formulier([
        veld('E-mailadres', h('input', { name: 'email', type: 'text', inputmode: 'email', autocomplete: 'username', autocapitalize: 'none', required: true })),
        veld('Wachtwoord', h('input', { name: 'wachtwoord', type: 'password', autocomplete: 'current-password', required: true })),
      ], 'Inloggen', async d => { await post('/login', d); await na(); }),
      h('button', { type: 'button', class: 'tekstknop', onclick: naar('/vergeten') }, 'Wachtwoord vergeten'),
      h('p', { class: 'klein' }, 'Gebruik je tweestapsverificatie? ', h('a', { href: C.login }, 'Log in via de website'), '.')),
      h('button', { type: 'button', class: 'tekstknop', onclick: naar('/welkom') }, 'Terug')];
  } else if (stap === 'vergeten') {
    kern = [merk(true), h('div', { class: 'kaart' }, h('h2', {}, 'Wachtwoord vergeten'),
      formulier([veld('E-mailadres', h('input', { name: 'email', type: 'email', autocomplete: 'email', required: true }))], 'Stuur mij een code',
        async (d, f) => {
          await post('/vergeten', d);
          const code = h('input', { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true });
          f.replaceWith(h('p', {}, 'Als dit adres bij ons bekend is, staat er zo een code van 6 cijfers in je mail. Ben je beheerder, dan krijg je een link.'), spamtip('Geen mail'),
            formulier([veld('Code', code), veld('Nieuw wachtwoord', h('input', { name: 'wachtwoord', type: 'password', minlength: 10, autocomplete: 'new-password', required: true }), 'Minstens 10 tekens.')], 'Opslaan en inloggen', async g => {
              await post('/herstel', { ...g, email: d.email });
              toast('Je nieuwe wachtwoord is opgeslagen.');
              try { await post('/login', { email: d.email, wachtwoord: g.wachtwoord }); } catch (e) { location.hash = '/inloggen'; throw e; }
              await na();
            }));
          code.focus();
        })),
      h('button', { type: 'button', class: 'tekstknop', onclick: naar('/inloggen') }, 'Terug naar inloggen')];
  } else if (stap === 'aanmelden') {
    const kaart = h('div', { class: 'kaart' });
    const stap2 = g => {
      const code = h('input', { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, required: true });
      kaart.replaceChildren(h('h2', {}, 'Vul je code in'), h('p', {}, 'We hebben een code van 6 cijfers gestuurd naar ' + g.email + '.'), spamtip('Geen code'),
        formulier([veld('Code', code)], 'Account maken', async d => { await post('/registreer', { ...g, code: d.code }); await na(); }),
        h('button', { type: 'button', class: 'tekstknop', onclick: () => stap1(g) }, 'Gegevens aanpassen of nieuwe code'));
      code.focus();
    };
    const stap1 = g => kaart.replaceChildren(h('h2', {}, 'Lid worden'), formulier([
      veld('Naam in de app', h('input', { name: 'naam', maxlength: 30, autocomplete: 'nickname', required: true, value: g.naam || '' }), 'Een bijnaam mag. Iedereen kan deze zien.'),
      veld('E-mailadres', h('input', { name: 'email', type: 'email', autocomplete: 'email', required: true, value: g.email || '' }), 'Alleen voor inloggen. Andere leden zien dit niet.'),
      veld('Wachtwoord', h('input', { name: 'wachtwoord', type: 'password', minlength: 10, autocomplete: 'new-password', required: true, value: g.wachtwoord || '' }), 'Minstens 10 tekens.'),
      h('details', {}, h('summary', {}, 'Lees de huisregels'), h('div', { style: 'padding-top:.75rem' }, regellijst())),
      vink(['Ik ben 18 jaar of ouder en ga akkoord met de huisregels en de ', h('a', { href: C.privacy, target: '_blank', rel: 'noopener' }, 'privacyverklaring'), '.'], 'akkoord', g.akkoord),
    ], 'Stuur mij een code', async d => {
      if (!d.akkoord) throw new Error('Zet het vinkje om verder te gaan.');
      const alles = { ...d, uitnodiging: uitnodiging() };
      await post('/code', { naam: d.naam, email: d.email, uitnodiging: alles.uitnodiging });
      stap2(alles);
    }));
    stap1({});
    kern = [merk(true), kaart, h('button', { type: 'button', class: 'tekstknop', onclick: naar('/welkom') }, 'Terug')];
  } else {
    const dicht = s.registratie === 'link' && !uitnodiging();
    const eerstapp = mobiel && !alsapp();
    const lid = dicht ? h('p', {}, h('strong', {}, 'Lid worden kan alleen met een uitnodigingslink.')) : h('button', { type: 'button', class: 'knop' + (eerstapp ? ' licht' : ''), onclick: naar('/aanmelden') }, 'Lid worden');
    const al = h('button', { type: 'button', class: 'knop licht', onclick: naar('/inloggen') }, 'Ik heb al een account');
    kern = [merk(), h('div', { class: 'stapel' }, eerstapp
      ? [downloadknop(''), h('p', { class: 'klein', style: 'text-align:center' }, 'Je account maak je daarna in de app. Liever in je browser? Dat kan ook:'), lid, al]
      : [lid, al, downloadknop()]),
      S.chats.length ? h('div', { class: 'kaart' }, h('h3', {}, 'Zonder account lezen'), S.chats.map(c =>
        h('a', { class: 'rij', href: '#/chat/' + c.id, style: 'color:inherit;text-decoration:none' }, chatbeeld(c), h('span', { class: 'vul' }, h('strong', {}, c.naam), h('span', { class: 'klein kap', style: 'display:block' }, c.laatst ? c.laatst.tekst : c.omschrijving))))) : null,
      h('div', { class: 'kaart' }, h('h3', {}, 'Huisregels'), regellijst()),
      h('p', { class: 'klein' }, h('a', { href: C.site }, 'Naar de website'), ' · ', h('a', { href: C.privacy }, 'Privacy'))];
  }
  sluitchat();
  wortel.replaceChildren(h('main', { class: 'welkom' }, kern));
  window.scrollTo(0, 0);
}

async function uitloggen() {
  await pushuit().catch(() => {});
  await doe(post('/uitloggen'));
  try { localStorage.removeItem('pcb-concept'); } catch (_) {}
  location.hash = '/';
  location.reload();
}

function accountweg() {
  const d = blad(h('h2', {}, 'Account verwijderen'), h('p', {}, 'Je profiel, berichten, foto\'s en stemmen worden gewist. Dit kan niet ongedaan worden gemaakt.'),
    formulier([veld('Typ je wachtwoord om door te gaan', h('input', { name: 'wachtwoord', type: 'password', autocomplete: 'current-password', required: true }))], 'Definitief verwijderen', async g => {
      await post('/account-weg', g);
      location.hash = '/'; location.reload();
    }), h('button', { type: 'button', class: 'knop licht', onclick: () => d.close() }, 'Annuleren'));
}

/* ---------- Hoofdscherm ---------- */

let schil, links, rechts;

function maakschil() {
  if (schil?.isConnected) return;
  links = h('div', { class: 'links' });
  rechts = h('main', { class: 'rechts' });
  schil = h('div', { class: 'schil' }, links, rechts);
  wortel.replaceChildren(schil);
}

function nav() {
  const t = (id, naam, tel) => h('a', { href: '#/' + (id === 'chats' ? '' : id), 'aria-current': S.tab === id ? 'page' : null }, icoon(id), naam, tel ? h('span', { class: 'tel', 'aria-label': tel + ' nieuw' }, tel > 99 ? '99+' : tel) : null);
  const n = S.chats.reduce((a, c) => a + (c.gedempt ? 0 : c.ongelezen), 0);
  if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
  document.title = (n ? '(' + n + ') ' : '') + S.sessie.naam;
  return h('nav', { class: 'nav', 'aria-label': 'Hoofdmenu' }, t('chats', 'Chats', n), t('leden', 'Leden'), S.sessie.ik.staf && t('beheer', 'Beheer', S.beheer), t('ik', 'Ik'));
}

function groet() {
  const u = new Date().getHours();
  return (u < 6 ? 'Goedenacht' : u < 12 ? 'Goedemorgen' : u < 18 ? 'Goedemiddag' : 'Goedenavond') + ', ' + S.sessie.ik.naam.split(' ')[0];
}

let vorigetitel = '';
function zetlinks(titel, inhoud, extra, terug) {
  const thuis = !terug && titel === S.sessie.naam, wissel = vorigetitel !== titel;
  vorigetitel = titel;
  links.replaceChildren(h('header', { class: 'kop' + (terug ? ' submap' : '') }, terug && icoonknop('terug', 'Terug naar alle chats', terug), thuis && h('img', { class: 'logo', src: C.map + 'icoon-192.png?i=3', alt: '' }), h('div', { class: 'vul' }, h('h1', { class: 'kap' }, titel), thuis && h('p', { class: 'klein kap' }, groet())), extra), h('div', { class: 'paneel' + (wissel ? ' in' : ''), onscroll: e => links.firstChild.classList.toggle('glas', e.target.scrollTop > 6) }, inhoud), nav());
}

async function haalchats() {
  const r = await get('/chats');
  S.chats = r.chats; S.beheer = r.beheer; S.lijstpuls = r.puls;
}

function chatregel(c) {
  const l = c.laatst;
  return h('a', { class: 'regel' + (c.ongelezen ? ' nieuw' : ''), href: '#/chat/' + c.id, 'aria-current': S.chat?.id === c.id ? 'true' : null, oncontextmenu: c.soort === 'prive' && l ? e => { e.preventDefault(); menu([h('h2', {}, c.naam)], [weggesprek(c, () => l.id)]); } : null }, chatbeeld(c),
    h('span', { class: 'vul' },
      h('span', { class: 'rij', style: 'justify-content:space-between' }, h('span', { class: 'naam kap' }, c.naam), l && h('time', {}, kortetijd(l.tijd))),
      h('span', { class: 'rij', style: 'justify-content:space-between' },
        h('span', { class: 'klein kap' }, concepten[c.id] && S.chat?.id !== c.id ? [h('b', { class: 'concept' }, 'Concept: '), concepten[c.id]] : l ? (l.ik ? 'Jij: ' : l.van && c.soort === 'groep' ? l.van + ': ' : '') + l.tekst : c.omschrijving),
        c.genoemd ? h('span', { class: 'tel', 'aria-label': 'Je bent genoemd' }, '@') : null,
        c.ongelezen ? h('span', { class: 'tel' + (c.gedempt ? ' stil' : ''), 'aria-label': c.ongelezen + ' ongelezen' }, c.ongelezen > 99 ? '99+' : c.ongelezen) : null)));
}

let installeer = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installeer = e; if (location.hash === '#/installeren') teken(); else if (S.tab === 'chats' && schil?.isConnected) tekenlijst(); });
const alsapp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mobiel = ios || /Android/i.test(navigator.userAgent);
const kanpush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!S.sessie.push;
// Browsers binnen Telegram, Facebook en Instagram kunnen geen apps op het beginscherm zetten.
const inapp = /FBAN|FBAV|Instagram|Telegram|; wv\)/i.test(navigator.userAgent) || !!window.TelegramWebviewProxy;

/** Meteen installeren als de browser dat kan, anders de stappen voor dit toestel laten zien. */
async function download() {
  if (!installeer) return ga('/installeren');
  const i = installeer; installeer = null; // De browser staat één keer vragen toe.
  await i.prompt();
  const keus = await i.userChoice;
  if (keus.outcome === 'accepted') toast(S.sessie.ik ? 'Gelukt! De app staat zo tussen je andere apps.' : 'Gelukt! Open de app en maak daar je account.');
  teken();
}
/** Gewone link naar de app, zonder uitnodigingscode: de beheerder beslist wie erin mag. */
const nodiguit = () => {
  const tekst = 'Praat mee in de app van ' + S.sessie.naam + '!';
  if (navigator.share && aanraak.matches) navigator.share({ title: S.sessie.naam, text: tekst, url: C.app }).catch(() => {});
  else kopieer(tekst + ' ' + C.app);
};
const downloadknop = klasse => !alsapp() && h('button', { type: 'button', class: 'knop ' + (klasse ?? 'licht'), onclick: download }, 'Download de app');

/** Uitleg in stappen voor het toestel dat iemand in handen heeft. */
function installatiehulp() {
  const android = /Android/i.test(navigator.userAgent);
  const stap = (i, titel, uitleg) => h('li', {}, h('span', { class: 'stapicoon' }, icoon(i)), h('div', {}, h('strong', {}, titel), uitleg && h('p', { class: 'klein' }, uitleg)));
  const kopie = h('button', { type: 'button', class: 'knop s licht', onclick: () => kopieer(C.app + (!S.sessie.ik && uitnodiging() ? '#/uitnodiging/' + uitnodiging() : '')) }, 'Kopieer het adres');
  const kaart = (titel, ...rest) => h('div', { class: 'kaart' }, h('h2', {}, titel), rest);
  if (alsapp()) return kaart('De app staat al op je beginscherm', h('p', {}, 'Je hoeft niets meer te doen.'));
  if (inapp) {
    return kaart('Open de app eerst in ' + (ios ? 'Safari' : 'Chrome'), h('p', {}, 'Je kijkt nu binnen een andere app. Daar kan installeren niet.'), h('ol', { class: 'stappen' },
      stap('kopie', 'Kopieer het adres', 'Met de knop hieronder.'),
      stap('telefoon', 'Open ' + (ios ? 'Safari' : 'Chrome'), 'Plak het adres bovenin en ga ernaartoe.'),
      stap('vink', 'Tik daar op "Download de app"')), kopie);
  }
  if (installeer) {
    return kaart('Download de app op je ' + (android ? 'telefoon' : 'computer'), h('p', {}, 'Eén tik en het staat erop. Gratis, en zonder Play Store.'),
      downloadknop(''));
  }
  if (ios) {
    return kaart('Download de app op je iPhone', h('p', {}, 'Klaar in een halve minuut. Gratis, en zonder App Store.'), h('ol', { class: 'stappen' },
      stap('deel', 'Tik op het deel-knopje', 'Het vierkantje met de pijl omhoog. Zie je het niet? Tik dan eerst op de drie puntjes.'),
      stap('plus', 'Kies "Zet op beginscherm"', 'Veeg de lijst iets omhoog als je het niet ziet.'),
      stap('vink', 'Tik op "Voeg toe"'),
      stap('ik', 'Open de app', (S.sessie.ik ? 'Log daar één keer in.' : 'Maak daar je account.') + ' Zet daarna bij "Ik" je meldingen aan.')),
      h('p', { class: 'klein' }, 'Lukt het niet? Open dit adres in Safari.'), kopie);
  }
  if (android) {
    return kaart('Download de app op je telefoon', h('p', {}, 'Klaar in een halve minuut. Gratis, en zonder Play Store.'), h('ol', { class: 'stappen' },
      stap('punten', 'Tik op het menu van je browser', 'De drie puntjes of streepjes, boven of onder in beeld.'),
      stap('plus', 'Kies "App installeren"', 'Bij sommige telefoons heet dit "Toevoegen aan startscherm".'),
      stap('vink', 'Bevestig met "Installeren"')),
      h('p', { class: 'klein' }, 'Lukt het niet? Open dit adres in Chrome.'), kopie);
  }
  return kaart('Download de app op je telefoon', h('ol', { class: 'stappen' },
    stap('telefoon', 'Pak je telefoon en ga naar', C.app.replace(/^https?:\/\//, '').replace(/\/$/, '')),
    stap('vink', 'Tik op "Download de app"', 'Je ziet dan de stappen voor jouw telefoon.')),
    h('p', { class: 'klein' }, 'Op de computer werkt de app gewoon in je browser.'), kopie);
}

/** Een weggetikte tip komt na 3 dagen nog eens terug. */
const weggetikt = k => { try { return Date.now() - (+localStorage.getItem('pcb-tip-' + k) || 0) < 3 * 864e5; } catch (_) { return false; } };

function tip() {
  const kaart = (k, titel, tekst, knop, fn) => h('div', { class: 'kaart tip' }, h('h3', {}, titel), h('p', { class: 'klein' }, tekst), h('div', { class: 'knoppen' },
    knop && h('button', { type: 'button', class: 'knop s', onclick: fn }, knop),
    h('button', { type: 'button', class: 'knop s licht', onclick: () => { try { localStorage.setItem('pcb-tip-' + k, Date.now()); } catch (_) {} tekenlijst(); } }, 'Niet nu')));
  if (!alsapp() && !weggetikt('app') && (installeer || mobiel)) {
    return kaart('app', 'Download de app', 'Dan open je hem net als elke andere app, en krijg je meldingen.', 'Download de app', download);
  }
  if (kanpush() && Notification.permission === 'default' && !weggetikt('push')) {
    return kaart('push', 'Meldingen aanzetten?', 'Dan krijg je een popup bij een nieuw bericht, net als bij WhatsApp.', 'Aanzetten', async () => { await doe(pushaan()); tekenlijst(); });
  }
  return null;
}

/** Groepen met dezelfde map staan samen onder één regel in de lijst. */
const mappad = m => m ? '/map/' + encodeURIComponent(m) : '/';
function mapregel(naam, groepen) {
  const nieuw = groepen.filter(c => c.ongelezen), telt = nieuw.filter(c => !c.gedempt), eerst = (telt[0] || nieuw[0]);
  const n = (telt.length ? telt : nieuw).reduce((a, c) => a + c.ongelezen, 0), l = groepen.find(c => c.laatst)?.laatst;
  return h('a', { class: 'regel' + (n ? ' nieuw' : ''), href: '#' + mappad(naam) }, h('span', { class: 'ava groep map t5', 'aria-hidden': 'true' }, icoon(naam === 'Provincies' ? 'plek' : 'map')),
    h('span', { class: 'vul' },
      h('span', { class: 'rij', style: 'justify-content:space-between' }, h('span', { class: 'naam kap' }, naam), l && h('time', {}, kortetijd(l.tijd))),
      h('span', { class: 'rij', style: 'justify-content:space-between' },
        h('span', { class: 'klein kap' }, eerst?.laatst ? eerst.naam + ': ' + eerst.laatst.tekst : inmap(groepen).map(c => c.naam).join(', ')),
        n ? h('span', { class: 'tel' + (telt.length ? '' : ' stil'), 'aria-label': n + ' ongelezen' }, n > 99 ? '99+' : n) : h('span', { class: 'verder', 'aria-hidden': 'true' }, icoon('terug')))));
}
const zelfdeprovincie = c => { const p = S.sessie.ik?.provincie, n = x => x.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '').replace(/^noordbrabant$/, 'brabant').replace(/^fryslan$/, 'friesland'); return !!p && c.soort !== 'prive' && n(c.naam) === n(p); };
/** Op alfabet, met je eigen provincie bovenaan. */
const inmap = l => { const o = opnaam(l); return [...o.filter(zelfdeprovincie), ...o.filter(c => !zelfdeprovincie(c))]; };
const opnaam = l => [...l].sort((a, b) => a.naam.localeCompare(b.naam, 'nl'));

let hoofdpos = 0, vorigemap = '';
function tekenlijst() {
  if (S.tab !== 'chats' || !schil?.isConnected) return;
  const s = S.sessie, in_ = S.chats.filter(c => c.map && c.map === S.map);
  if (!in_.length) S.map = '';
  const zelfde = vorigemap === S.map, nu = links.querySelector('.paneel')?.scrollTop || 0;
  if (!zelfde && !vorigemap) hoofdpos = nu;
  const boven = zelfde ? nu : S.map ? 0 : hoofdpos;
  vorigemap = S.map;
  const nieuw = s.ik.baas && icoonknop('plus', 'Nieuwe groep of kanaal', () => chatformulier(null, S.map));
  if (S.map) zetlinks(S.map, inmap(in_).map(c => zelfdeprovincie(c) ? [chatregel(c), h('p', { class: 'eigen klein' }, icoon('ster'), 'Jouw provincie')] : chatregel(c)), nieuw, () => ga('/'));
  else {
    const gehad = new Set();
    zetlinks(s.naam, [tip(), S.chats.length ? S.chats.map(c => {
      if (!c.map) return chatregel(c);
      if (gehad.has(c.map)) return null;
      gehad.add(c.map);
      return mapregel(c.map, S.chats.filter(x => x.map === c.map));
    }) : h('p', { class: 'inhoud' }, 'Er zijn nog geen chats.')], [icoonknop('zoek', 'Zoeken in alle chats', zoekalles, 'stil'), nieuw]);
  }
  links.querySelector('.paneel').scrollTop = boven;
}

/* ---------- Leden ---------- */

function tekenleden() {
  const lijst = h('div', {}, skelet(6));
  let nr = 0;
  const zoek = async q => {
    const mijn = ++nr;
    const r = await doe(get('/leden?zoek=' + encodeURIComponent(q)));
    if (!r || mijn !== nr) return;
    lijst.replaceChildren(h('p', { class: 'klein', style: 'padding:.25rem 1rem' }, r.aantal + (r.aantal === 1 ? ' lid' : ' leden')),
      ...r.leden.map(l => h('button', { type: 'button', class: 'regel', onclick: () => toonlid(l.id) }, avatar(l), h('span', { class: 'vul' },
        h('span', { class: 'rij', style: 'gap:.5rem' }, h('span', { class: 'naam kap' }, l.naam), rolbadge(l.rol)),
        l.toegang === 'ban' ? h('span', { class: 'klein' }, 'Verbannen') : l.toegang === 'wacht' ? h('span', { class: 'klein' }, 'Wacht op goedkeuring') : l.stil ? h('span', { class: 'klein' }, 'Mag niet schrijven tot ' + moment(l.stil * 1000)) : null))));
  };
  let t;
  zetlinks('Leden', [h('div', { class: 'kaart uitnodig' }, h('span', { class: 'ava groep k t2', 'aria-hidden': 'true' }, icoon('deel')), h('div', { class: 'vul' }, h('h3', {}, 'Vrienden uitnodigen'), h('p', { class: 'klein' }, 'Kies zelf wie je de app stuurt. We lezen je contacten niet.')), h('button', { type: 'button', class: 'knop s', onclick: nodiguit }, 'Delen')), h('div', { style: 'padding:.75rem 1rem .5rem' }, h('input', { type: 'search', placeholder: 'Zoek een lid', 'aria-label': 'Zoek een lid', oninput: e => { clearTimeout(t); t = setTimeout(zoek, 250, e.target.value); } })), lijst]);
  zoek('');
}

/** De baas past naam, tekst of foto van een lid aan. */
function lidprofiel(l) {
  let nieuw; // undefined: laten staan, 0: weghalen, anders het nummer van de nieuwe foto
  const beeld = h('div', {}, avatar(l, 'xl'));
  const weg = h('button', { type: 'button', class: 'knop licht s', hidden: !l.avatar, onclick: () => { nieuw = 0; weg.hidden = true; beeld.replaceChildren(avatar({ ...l, avatar: '' }, 'xl')); } }, 'Foto weghalen');
  const foto = h('input', { type: 'file', accept: 'image/*', class: 'verborgen', tabindex: -1, 'aria-label': 'Foto van dit lid', onchange: async () => {
    if (!foto.files[0]) return;
    const m = await doe(uploadfoto(foto.files[0], 400));
    if (m) { nieuw = m.id; weg.hidden = false; beeld.replaceChildren(avatar({ ...l, avatar: m.url }, 'xl')); }
  } });
  const d = blad(h('h2', {}, 'Profiel van ' + l.naam),
    h('div', { class: 'profiel' }, beeld, h('div', { class: 'knoppen' }, foto, h('button', { type: 'button', class: 'knop licht s', onclick: () => foto.click() }, 'Andere foto'), weg)),
    formulier([
      veld('Naam in de app', h('input', { name: 'naam', maxlength: 30, required: true, value: l.naam })),
      veld('Over dit lid', h('textarea', { name: 'bio', maxlength: 200, value: l.bio }), 'Zichtbaar voor alle leden.'),
    ], 'Opslaan', async g => {
      if (g.naam.trim() === l.naam) delete g.naam;
      await post('/lid/' + l.id + '/profiel', { ...g, ...(nieuw !== undefined && { avatar: nieuw }) });
      d.close(); toast('Profiel aangepast.');
      await doe(haalchats());
      if (S.chat) ververs(S.chat).catch(() => {}); else teken();
    }));
}

async function toonlid(id) {
  const l = await doe(get('/lid/' + id));
  if (!l) return;
  const ik = S.sessie.ik, zelf = id === ik.id;
  const actie = async (naam, extra) => {
    if (await doe(post('/lid/' + id + '/actie', { actie: naam, ...extra }))) { toast('Gedaan.'); if (S.tab === 'leden' || S.tab === 'beheer') teken(); }
  };
  const mag = ik.staf && !zelf && l.rol !== 'baas' && (l.rol !== 'mod' || ik.baas);
  menu([h('div', { class: 'rij' }, avatar(l, 'xl'), h('div', { class: 'vul' }, h('h2', {}, l.naam), rolbadge(l.rol), h('p', { class: 'klein' }, 'Lid sinds ' + new Date(l.sinds).toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' })))), l.bio && h('p', { style: 'white-space:pre-wrap' }, l.bio)], [
    !zelf && l.toegang !== 'ban' && !l.blok && (S.sessie.dm || ik.staf || l.rol) && ['chats', 'Stuur een privébericht', async () => { const r = await doe(post('/dm/' + id)); if (r) ga('/chat/' + r.chat); }],
    !zelf && !l.rol && !ik.staf && ['bel-uit', l.blok ? 'Niet meer blokkeren' : 'Blokkeren', async () => { if (await doe(post('/lid/' + id + '/blok', { aan: l.blok ? 0 : 1 }))) toast(l.blok ? 'Niet meer geblokkeerd.' : 'Dit lid kan je geen privéberichten meer sturen.'); }],
    ik.baas && !zelf && ['pen', 'Profiel aanpassen', () => lidprofiel(l)],
    mag && l.toegang === 'wacht' && ['vink', 'Goedkeuren', () => actie('goedkeuren')],
    mag && l.toegang === 'ok' && (l.stil ? ['bel', 'Mag weer schrijven', () => actie('stil-uit')] : ['klok', 'Tijdelijk niet laten schrijven', () => menu(h('h2', {}, 'Hoelang mag ' + l.naam + ' niet schrijven?'), [[1, '1 uur'], [24, '1 dag'], [168, '1 week'], [720, '30 dagen']].map(([u, t]) => ['klok', t, () => actie('stil', { uren: u })]))]),
    mag && ik.baas && l.toegang === 'ok' && ['beheer', l.rol === 'mod' ? 'Geen moderator meer' : 'Moderator maken', () => actie(l.rol === 'mod' ? 'mod-weg' : 'mod')],
    mag && l.toegang === 'ban' && ['vink', 'Weer toelaten', () => actie('unban')],
    mag && l.toegang !== 'ban' && ['sluit', 'Verbannen', async () => { if (await vraag(l.naam + ' verbannen?', 'Dit lid kan niets meer lezen of schrijven. Oude berichten blijven staan.', 'Verbannen', true)) actie('ban'); }, true],
    mag && ['weg', 'Verbannen en berichten wissen', async () => { if (await vraag('Alles van ' + l.naam + ' wissen?', 'Dit lid wordt verbannen en alle berichten in de groepen worden gewist. Wissen kan niet ongedaan worden gemaakt.', 'Verbannen en wissen', true)) actie('ban-wis'); }, true],
  ]);
}

/* ---------- Ik ---------- */

async function abonnement() {
  if (!kanpush()) return null;
  const r = await navigator.serviceWorker.getRegistration(C.app);
  return r ? r.pushManager.getSubscription() : null;
}
async function pushaan() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Meldingen zijn geblokkeerd. Zet ze aan bij de instellingen van je telefoon of browser.');
  const r = await navigator.serviceWorker.ready;
  const ruw = atob(S.sessie.push.replace(/-/g, '+').replace(/_/g, '/'));
  let a;
  try {
    a = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(ruw, c => c.charCodeAt(0)) });
  } catch (_) {
    throw new Error('Meldingen aanzetten lukt niet in deze browser.');
  }
  await post('/push', { endpoint: a.endpoint });
  const goed = await post('/push-test', { endpoint: a.endpoint }).catch(() => null);
  toast('Meldingen staan aan.' + (goed ? ' Je krijgt zo een testmelding.' : ''));
}
async function pushuit() {
  const a = await abonnement();
  if (a) { await post('/push-uit', { endpoint: a.endpoint }); await a.unsubscribe(); }
}

async function tekenik() {
  const ik = S.sessie.ik;
  const foto = h('input', { type: 'file', accept: 'image/*', class: 'verborgen', id: 'avatarkeuze', tabindex: -1, onchange: async () => {
    if (!foto.files[0]) return;
    const m = await doe(uploadfoto(foto.files[0], 400));
    if (m && await doe(post('/profiel', { avatar: m.id }))) { await sessie(); teken(); }
  } });
  const meld = h('div', { class: 'kaart' }, h('h3', {}, 'Meldingen'));
  zetlinks('Ik', h('div', { class: 'inhoud' },
    h('div', { class: 'profiel' }, avatar(ik, 'xl'), h('div', { class: 'stapel' }, h('div', {}, h('strong', { style: 'font-size:1.25rem' }, ik.naam), ' ', rolbadge(ik.rol)), foto, h('button', { type: 'button', class: 'knop licht s', onclick: () => foto.click() }, 'Profielfoto kiezen'))),
    formulier([
      veld('Naam in de app', h('input', { name: 'naam', maxlength: 30, required: true, value: ik.naam })),
      veld('Over mij', h('textarea', { name: 'bio', maxlength: 200, value: ik.bio }), 'Zichtbaar voor alle leden. Zet hier geen gezondheidsgegevens neer.'),
    ], 'Opslaan', async d => { await post('/profiel', d); await sessie(); toast('Opgeslagen.'); teken(); }),
    h('div', { class: 'kaart' }, h('h3', {}, 'Jouw provincie'), provinciekeuze(), h('p', { class: 'klein' }, 'Je groep staat dan bovenaan bij Provincies. Andere leden zien dit niet.')),
    meld,
    h('div', { class: 'kaart' }, h('h3', {}, 'Weergave'), h('div', { class: 'segment', role: 'group', 'aria-label': 'Weergave' }, [['auto', 'telefoon', 'Automatisch'], ['licht', 'zon', 'Licht'], ['donker', 'maan', 'Donker']].map(([t, i, n]) =>
      h('button', { type: 'button', 'aria-pressed': thema() === t ? 'true' : 'false', onclick: e => { zetthema(t); tril(8); e.currentTarget.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === e.currentTarget)); } }, icoon(i), n))),
      h('h3', {}, 'Letters'), h('div', { class: 'segment', role: 'group', 'aria-label': 'Grootte van de letters' }, [['100%', 'Gewoon'], ['112.5%', 'Groot'], ['125%', 'Extra groot']].map(([m, n]) =>
        h('button', { type: 'button', 'aria-pressed': letters() === m ? 'true' : 'false', onclick: e => { try { localStorage.setItem('pcb-letters', m); } catch (_) {} document.documentElement.style.fontSize = m; e.currentTarget.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === e.currentTarget)); } }, n)))),
    h('details', { class: 'kaart' }, h('summary', {}, 'Wachtwoord wijzigen'), formulier([
      veld('Huidig wachtwoord', h('input', { name: 'oud', type: 'password', autocomplete: 'current-password', required: true })),
      veld('Nieuw wachtwoord', h('input', { name: 'nieuw', type: 'password', minlength: 10, autocomplete: 'new-password', required: true }), 'Minstens 10 tekens. Je andere apparaten worden uitgelogd.'),
    ], 'Wijzigen', async (g, f) => { await post('/wachtwoord', g); f.reset(); await sessie(); toast('Je wachtwoord is gewijzigd.'); })),
    downloadknop(),
    h('details', { class: 'kaart' }, h('summary', {}, 'Huisregels'), regellijst()),
    h('div', { class: 'stapel' }, h('p', { class: 'klein' }, 'Ingelogd als ' + ik.email),
      h('div', { class: 'knoppen' }, h('button', { type: 'button', class: 'knop licht', onclick: uitloggen }, 'Uitloggen'), !ik.baas && h('button', { type: 'button', class: 'knop gevaar', onclick: accountweg }, 'Account verwijderen')),
      h('p', { class: 'klein' }, h('a', { href: C.site }, 'Naar de website'), ' · ', h('a', { href: C.privacy }, 'Privacy')))));
  if (!kanpush()) {
    meld.append(h('p', { class: 'klein' }, ios && !alsapp() ? 'Zet de app eerst op je beginscherm (Delen, dan "Zet op beginscherm"). Open hem daar en zet hier de meldingen aan.' : 'Deze browser ondersteunt geen meldingen.'));
    return;
  }
  const aan = !!(await abonnement().catch(() => null)) && Notification.permission === 'granted';
  const stand = (r, naam) => h('button', { type: 'button', 'aria-pressed': !!ik.rustig === !!r ? 'true' : 'false', onclick: async e => {
    const kn = e.currentTarget;
    if (!await doe(post('/push-stand', { rustig: r }))) return;
    ik.rustig = r; kn.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === kn));
  } }, naam);
  meld.append(...[
    h('p', { class: 'klein' }, aan ? 'Meldingen staan aan op dit apparaat. In een chat kun je ze per groep dempen.' : Notification.permission === 'denied' ? 'Meldingen zijn geblokkeerd. Zet ze aan bij de instellingen van je telefoon: Apps, deze app of je browser, Meldingen.' : 'Krijg een popup bij een nieuw bericht, net als bij WhatsApp.'),
    aan && h('div', { class: 'segment twee', role: 'group', 'aria-label': 'Hoe vaak' }, stand(0, 'Elk bericht'), stand(1, 'Rustig')),
    aan && h('p', { class: 'klein' }, 'Rustig: in groepen hooguit één melding per 10 minuten. Privéberichten, antwoorden aan jou en berichten met @jouw naam komen altijd.'),
    h('div', { class: 'knoppen' },
      aan && h('button', { type: 'button', class: 'knop s', onclick: async () => { if (await doe(abonnement().then(a => post('/push-test', { endpoint: a?.endpoint || '' })))) toast('Verstuurd. Je ziet hem binnen een paar tellen.'); } }, 'Testmelding'),
      h('button', { type: 'button', class: 'knop s ' + (aan ? 'licht' : ''), onclick: async () => { await doe(aan ? pushuit() : pushaan()); teken(); } }, aan ? 'Uitzetten' : 'Aanzetten')),
  ].filter(Boolean));
}

/* ---------- Beheer ---------- */

async function kopieer(tekst) {
  try { await navigator.clipboard.writeText(tekst); toast('Gekopieerd.'); } catch (_) { toast('Kopiëren lukt niet. Selecteer de tekst zelf.'); }
}

async function tekenbeheer() {
  zetlinks('Beheer', h('div', { class: 'laden' }));
  const b = await doe(get('/beheer'));
  if (!b || S.tab !== 'beheer') return;
  const ik = S.sessie.ik;
  const lidactie = async (id, actie) => { if (await doe(post('/lid/' + id + '/actie', { actie }))) { await doe(haalchats()); teken(); } };
  const link = h('input', { readonly: true, value: b.uitnodiging, 'aria-label': 'Uitnodigingslink', onfocus: e => e.target.select() });
  const i = b.inst;
  zetlinks('Beheer', h('div', { class: 'inhoud' },
    h('div', { class: 'kaart cijfers' }, [['leden', 'leden'], ['actief', 'schrijvers deze week'], ['berichten', 'berichten deze week']].map(([k, t]) => h('div', {}, h('b', {}, b.cijfers[k]), h('span', { class: 'klein' }, t)))),

    b.wachten.length ? h('section', { class: 'stapel' }, h('h3', {}, 'Wil lid worden (' + b.wachten.length + ')'), b.wachten.map(l =>
      h('div', { class: 'kaart' }, h('div', { class: 'rij' }, avatar(l, 'k'), h('div', { class: 'vul' }, h('strong', {}, l.naam), h('p', { class: 'klein' }, moment(l.sinds)))),
        h('div', { class: 'knoppen' }, h('button', { type: 'button', class: 'knop s', onclick: () => lidactie(l.id, 'goedkeuren') }, 'Toelaten'), h('button', { type: 'button', class: 'knop s licht', onclick: () => lidactie(l.id, 'afwijzen') }, 'Afwijzen'))))) : null,

    b.rapporten.length ? h('section', { class: 'stapel' }, h('h3', {}, 'Gemelde berichten (' + b.rapporten.length + ')'), b.rapporten.map(r =>
      h('div', { class: 'kaart' }, h('p', { class: 'klein' }, r.door + ' meldde een bericht van ' + r.van.naam + (r.reden ? ': "' + r.reden + '"' : '.')), h('p', { style: 'overflow-wrap:anywhere' }, r.tekst),
        r.media.filter(m => m.soort === 'foto').map(m => h('button', { type: 'button', onclick: () => beeld(m.url) }, h('img', { src: m.url, alt: 'Foto bij het bericht', style: 'max-height:10rem;border-radius:.5rem' }))),
        h('div', { class: 'knoppen' },
          h('button', { type: 'button', class: 'knop s', onclick: async () => { if (await doe(post('/bericht/' + r.bericht + '/weg'))) { await doe(haalchats()); teken(); } } }, 'Bericht verwijderen'),
          h('button', { type: 'button', class: 'knop s licht', onclick: () => toonlid(r.van.id) }, 'Lid bekijken'),
          h('button', { type: 'button', class: 'knop s licht', onclick: async () => { if (await doe(post('/rapport/' + r.id + '/klaar'))) { await doe(haalchats()); teken(); } } }, 'Laten staan'))))) : null,

    b.welkom.length ? h('div', { class: 'kaart' }, h('h3', {}, 'Welkomstberichten'), h('p', { class: 'klein' }, b.welkom.length === 1 ? 'In één groep staat nog niets. Er ligt een welkomstbericht klaar.' : 'In ' + b.welkom.length + ' groepen staat nog niets. Er liggen welkomstberichten klaar.'),
      h('button', { type: 'button', class: 'knop', onclick: () => welkomstberichten(b.welkom) }, 'Bekijken en plaatsen')) : null,

    b.gepland.length ? h('section', { class: 'stapel' }, h('h3', {}, 'Ingepland'), b.gepland.map(g =>
      h('div', { class: 'kaart' }, h('p', { class: 'klein' }, moment(g.tijd) + ' in ' + g.chat), h('p', {}, g.tekst),
        h('button', { type: 'button', class: 'knop s licht', style: 'justify-self:start', onclick: async () => { if (await vraag('Gepland bericht verwijderen?', '', 'Verwijderen', true) && await doe(post('/bericht/' + g.id + '/weg'))) teken(); } }, 'Verwijderen')))) : null,

    h('div', { class: 'kaart' }, h('h3', {}, 'Mensen uitnodigen'), h('p', { class: 'klein' }, 'Wie zich via deze link aanmeldt, is meteen lid. Deel hem bijvoorbeeld in je Telegram-groep.'),
      h('div', { class: 'kopieer' }, link, h('button', { type: 'button', class: 'knop s', onclick: () => navigator.share && aanraak.matches ? navigator.share({ title: S.sessie.naam, url: b.uitnodiging }).catch(() => {}) : kopieer(b.uitnodiging) }, 'Delen')),
      ik.baas && h('button', { type: 'button', class: 'tekstknop', onclick: async () => { if (await vraag('Nieuwe link maken?', 'De oude link werkt dan niet meer.', 'Nieuwe link') && await doe(post('/uitnodiging/nieuw'))) teken(); } }, 'Nieuwe link maken')),

    ik.baas && h('section', { class: 'stapel' }, h('h3', {}, 'Groepen en kanalen'),
      h('div', { style: 'margin:0 -1rem' }, S.chats.filter(c => c.soort !== 'prive').sort((x, y) => x.volgorde - y.volgorde).map(c => h('button', { type: 'button', class: 'regel', onclick: () => chatformulier(c) }, chatbeeld(c, 'k'), h('span', { class: 'vul' }, h('span', { class: 'naam' }, c.naam), h('span', { class: 'klein', style: 'display:block' }, c.soort === 'kanaal' ? 'Alleen jij en je moderators plaatsen' : c.dicht ? 'Gesloten' : 'Iedereen praat mee', c.map && ' · ' + c.map)), icoon('pen')))),
      h('div', { class: 'knoppen' }, h('button', { type: 'button', class: 'knop licht', onclick: () => chatformulier() }, 'Groep toevoegen'), h('button', { type: 'button', class: 'knop licht', onclick: () => volgorde(i.sorteer) }, 'Volgorde'))),

    b.overzicht && overzicht(b.overzicht),
    ik.baas && logboek(),

    i && h('details', { class: 'kaart' }, h('summary', {}, 'Instellingen'), formulier([
      veld('Naam van de community', h('input', { name: 'naam', maxlength: 50, required: true, value: i.naam })),
      veld('Welkomsttekst', h('textarea', { name: 'welkom', maxlength: 500, value: i.welkom })),
      veld('Afzender van je mails', h('input', { name: 'afzender', type: 'email', value: i.afzender }), 'Leden zien dit adres als ze op een mail wachten. Hiermee verander je niet hoe de mail wordt verstuurd.'),
      veld('Wie mag lid worden', keuze('registratie', i.registratie, [['keuren', 'Ik keur nieuwe leden goed'], ['open', 'Iedereen, meteen'], ['link', 'Alleen met uitnodigingslink']])),
      veld('Als iemand een dosering typt', keuze('dosering', i.dosering, [['waarschuwen', 'Eerst waarschuwen'], ['blokkeren', 'Niet laten versturen'], ['uit', 'Niets doen']]), 'Geldt in groepen, niet voor jou en je moderators. "Flesje van 5 mg" mag gewoon, "5 mg per dag" niet.'),
      vink('Leden mogen elkaar privéberichten sturen', 'dm', i.dm),
      vink('Leden mogen links plaatsen', 'links', i.links),
      vink('Nieuwe artikelen van de website automatisch in Mededelingen zetten', 'artikelen', i.artikelen),
      vink('Links naar de app op de website tonen (menu, community en privacy)', 'website', i.website),
      veld('Verboden woorden', h('textarea', { name: 'woorden', value: i.woorden }), 'Eén per regel. Een website kan ook, zoals shop.nl.'),
      veld('Huisregels', h('textarea', { name: 'regels', rows: 9, value: i.regels }), 'Eén regel per regel.'),
    ], 'Opslaan', async d => { await post('/instellingen', d); await sessie(); toast('Opgeslagen.'); teken(); }))));
}
/** Klaargezette berichten nalopen, aanpassen en in één keer plaatsen en vastzetten. */
function welkomstberichten(lijst) {
  const d = blad(h('h2', { tabindex: -1, autofocus: true, style: 'outline:0' }, 'Welkomstberichten'), h('p', { class: 'klein' }, 'Pas aan wat je wilt. Een leeg vak wordt overgeslagen. De berichten komen onder jouw naam te staan en worden vastgezet. Leden krijgen er geen melding van.'),
    formulier(lijst.map(w => veld(w.naam, h('textarea', { name: 'w' + w.id, rows: 7, maxlength: 4000, value: w.tekst }))), 'Alles plaatsen', async (g, f) => {
      for (const w of [...lijst].reverse()) { // Mededelingen als laatste, dan staat die bovenaan.
        const vak = f.elements['w' + w.id];
        if (!vak || !g['w' + w.id].trim()) continue;
        const r = await post('/chat/' + w.id + '/bericht', { tekst: g['w' + w.id], stil: 1 });
        vak.closest('label').remove(); // Bij een fout halverwege niet nog eens plaatsen.
        await post('/bericht/' + r.bericht.id + '/vast', { aan: 1 });
      }
      d.close(); toast('De welkomstberichten staan erin.');
      await doe(haalchats()); teken();
    }), h('button', { type: 'button', class: 'knop licht', onclick: () => d.close() }, 'Annuleren'));
}

const keuze = (naam, waarde, opties) => { const s = h('select', { name: naam }, opties.map(([v, t]) => h('option', { value: v }, t))); s.value = waarde; return s; };

/** Zelfde lijst als pcb_is_provincie() op de server. */
const isprovincie = n => /^((noord|zuid)holland|(noord)?brabant|utrecht|zeeland|gelderland|overijssel|drenthe|friesland|fryslan|groningen|flevoland|limburg)$/.test(n.normalize('NFD').toLowerCase().replace(/[^a-z]/g, ''));

function chatformulier(c, inmap = '') {
  const n = c || { soort: 'groep', naam: '', omschrijving: '', icoon: '💬', map: inmap };
  const mappen = [...new Set(['Provincies', ...S.chats.map(x => x.map), n.map].filter(Boolean))];
  let gekozen = !!c || !!inmap;
  const mapkeuze = keuze('map', n.map, [['', 'Nee, los in de lijst'], ...mappen.map(m => [m, 'In de map ' + m]), ['+', 'In een nieuwe map']]);
  const mapnaam = veld('Naam van de nieuwe map', h('input', { name: 'mapnieuw', maxlength: 30 }));
  mapnaam.hidden = true;
  mapkeuze.addEventListener('change', () => { gekozen = true; mapnaam.hidden = mapkeuze.value !== '+'; if (!mapnaam.hidden) mapnaam.querySelector('input').focus(); });
  const d = blad(h('h2', {}, c ? c.naam + ' aanpassen' : 'Nieuwe groep of kanaal'), formulier([
    veld('Soort', keuze('soort', n.soort, [['groep', 'Groep: iedereen praat mee'], ['kanaal', 'Kanaal: alleen jij en je moderators plaatsen']])),
    veld('Naam', h('input', { name: 'naam', maxlength: 60, required: true, value: n.naam, oninput: e => { if (!gekozen) mapkeuze.value = isprovincie(e.target.value) ? 'Provincies' : ''; } })),
    veld('In een map?', mapkeuze, 'Groepen in dezelfde map staan samen onder één regel. Zo blijft de lijst kort.'), mapnaam,
    veld('Omschrijving', h('input', { name: 'omschrijving', maxlength: 200, value: n.omschrijving })),
    veld('Emoji als plaatje', h('input', { name: 'icoon', maxlength: 8, value: n.icoon })),
    vink('Altijd bovenaan in de lijst', 'boven', n.boven),
    vink('Kanaal ook zonder account te lezen', 'openbaar', n.openbaar),
    vink('Groep tijdelijk sluiten: leden kunnen lezen, niet schrijven', 'dicht', n.dicht),
  ], c ? 'Opslaan' : 'Maken', async g => {
    const r = await post('/chats/bewaar', { ...g, map: g.map === '+' ? g.mapnieuw : g.map, id: c ? c.id : 0 });
    await haalchats(); d.close();
    if (c) teken(); else ga('/chat/' + r.id);
  }), c && h('button', { type: 'button', class: 'knop gevaar', onclick: async () => {
    if (!await vraag(c.naam + ' verwijderen?', 'Alle berichten en foto\'s in deze chat worden gewist. Dit kan niet ongedaan worden gemaakt.', 'Definitief verwijderen', true)) return;
    if (await doe(post('/chats/' + c.id + '/weg'))) { d.close(); if (S.chat?.id === c.id) sluitchat(); await doe(haalchats()); teken(); }
  } }, 'Verwijderen'));
}

/* ---------- Chat ---------- */

function sluitchat() {
  rechts?.querySelectorAll('audio,video').forEach(a => a.pause());
  if (S.chat) { S.chat.dood = true; S.chat.stopopname?.(); S.chat = null; }
}

function leegrechts() {
  sluitchat();
  const leeg = () => { if (!S.chat) rechts.replaceChildren(h('div', { class: 'leeg' }, h('img', { src: C.map + 'icoon-192.png?i=3', alt: '' }), h('p', {}, 'Kies een chat om te beginnen.'))); };
  if (groot.matches) leeg(); else setTimeout(leeg, 400); // Eerst rustig het beeld uit laten schuiven.
}

/** Een half getypt bericht blijft op dit toestel bewaard tot je het verstuurt. */
let concepten = {};
try { concepten = JSON.parse(localStorage.getItem('pcb-concept')) || {}; } catch (_) {}
function bewaarconcept(id, tekst) {
  if (tekst.trim()) concepten[id] = tekst; else delete concepten[id];
  try { localStorage.setItem('pcb-concept', JSON.stringify(concepten)); } catch (_) {}
}

async function openchat(id) {
  if (S.chat?.id === id) return;
  sluitchat();
  const uitlijst = S.chats.find(c => c.id === id);
  const k = S.chat = { id, map: new Map(), els: new Map(), wacht: [], versie: 0, meer: false, info: uitlijst, vast: [], ongelezen: uitlijst?.ongelezen || 0, concept: concepten[id] || '', bijlagen: [], antwoord: null, bewerk: null, nieuw: 0, actief: Date.now() };
  k.lijst = h('div', { class: 'berichten', role: 'log', 'aria-label': 'Berichten', onscroll: () => {
    if (k.lijst.scrollTop < 300 && k.meer && !k.laadt) ouder(k);
    naaronderknop(k);
    if (onderaan(k)) gelezen(k);
  } }, skelet(5));
  new ResizeObserver(() => { if (k.plak) k.lijst.scrollTop = k.lijst.scrollHeight; }).observe(k.lijst); // toetsenbord open of balk erbij
  k.tel = h('span', { class: 'tel' });
  k.onder = h('button', { type: 'button', class: 'naar-onder', hidden: true, 'aria-label': 'Naar het nieuwste bericht', onclick: () => { k.lijst.scrollTo({ top: k.lijst.scrollHeight, behavior: 'smooth' }); } }, icoon('onder'), k.tel);
  k.kop = h('header', { class: 'kop chat' }); k.vastplek = h('div', { hidden: true }); k.invoer = h('footer', { class: 'invoer' });
  rechts.replaceChildren(k.kop, k.vastplek, k.lijst, k.onder, k.invoer);
  if (k.info) tekenkop(k);
  let r;
  try { r = await get('/chat/' + id); } catch (e) {
    if (k.dood) return;
    k.kop.replaceChildren(icoonknop('terug', 'Terug', () => ga(mappad(uitlijst?.map)), 'terug'));
    k.lijst.replaceChildren(h('div', { class: 'dag' }, e.message));
    return;
  }
  if (k.dood) return;
  verwerk(k, r);
  k.meer = r.meer;
  k.eersteNieuw = eersteongelezen(k);
  k.lijst.replaceChildren();
  tekenkop(k); tekeninvoer(k); tekenberichten(k);
  const streep = k.lijst.querySelector('.dag.nieuw');
  if (streep) streep.scrollIntoView({ block: 'center' }); else k.lijst.scrollTop = k.lijst.scrollHeight;
  // Foto's laden later en duwen de lijst omlaag; blijf dan onderaan.
  k.lijst.addEventListener('load', () => { if (k.plak) k.lijst.scrollTop = k.lijst.scrollHeight; }, true);
  naaronderknop(k); gelezen(k);
  if (S.springnaar?.chat === id) { const n = S.springnaar.id; S.springnaar = null; spring(k, n); }
}

function eersteongelezen(k) {
  if (!k.ongelezen || !S.sessie.ik) return 0;
  const l = lijstvan(k).filter(b => b.van.id !== S.sessie.ik.id && !b.weg);
  return l.length >= k.ongelezen ? l[l.length - k.ongelezen].id : l[0]?.id || 0;
}

function verwerk(k, r) {
  for (const b of r.berichten) k.map.set(b.id, b);
  k.info = r.chat; k.versie = Math.max(k.versie, r.nu);
  if (r.vast) k.vast = r.vast;
  k.typt = r.typt || [];
  if (r.puls !== undefined) k.pulsadres = r.puls;
  if (r.ander_las !== undefined) k.anderlas = r.ander_las;
}
const lijstvan = k => [...k.map.values()].sort((a, b) => a.id - b.id);
const onderaan = k => k.lijst.scrollHeight - k.lijst.scrollTop - k.lijst.clientHeight < 80;
function naaronderknop(k) {
  k.plak = onderaan(k);
  if (k.plak) k.nieuw = 0;
  k.onder.hidden = k.plak;
  k.tel.textContent = k.nieuw; k.tel.hidden = !k.nieuw;
}

async function ouder(k) {
  k.laadt = true;
  const eerste = Math.min(...k.map.keys());
  const r = await doe(get('/chat/' + k.id + '?voor=' + eerste));
  if (r && !k.dood) {
    for (const b of r.berichten) k.map.set(b.id, b);
    k.meer = r.meer;
    const hoog = k.lijst.scrollHeight, top = k.lijst.scrollTop;
    tekenberichten(k);
    k.lijst.scrollTop = top + k.lijst.scrollHeight - hoog;
  }
  k.laadt = false;
}

async function spring(k, id) {
  if (!k.map.has(id)) {
    const r = await doe(get('/chat/' + k.id + '?vanaf=' + id + '&voor=' + Math.min(...k.map.keys())));
    if (!r || k.dood) return;
    for (const b of r.berichten) k.map.set(b.id, b);
    tekenberichten(k);
  }
  const e = k.els.get(id)?.el;
  if (!e) return toast('Dit bericht is niet meer te vinden.');
  e.scrollIntoView({ block: 'center' });
  e.classList.remove('flits'); void e.offsetWidth; e.classList.add('flits');
}

function gelezen(k) {
  if (!S.sessie.ik || S.sessie.ik.toegang !== 'ok' || document.hidden || !onderaan(k)) return;
  const tot = Math.max(0, ...k.map.keys());
  if (tot <= (k.gelezen || 0)) return;
  k.gelezen = tot;
  // Melding van deze chat weghalen; die heb je nu gezien.
  navigator.serviceWorker?.getRegistration(C.app).then(r => r?.getNotifications?.({ tag: 'chat-' + k.id })).then(l => l?.forEach(n => n.close())).catch(() => {});
  post('/chat/' + k.id + '/gelezen', { tot }).then(() => {
    const c = S.chats.find(x => x.id === k.id);
    if (c?.ongelezen) { c.ongelezen = 0; tekenlijst(); }
  }).catch(() => { k.gelezen = 0; });
}

function tekenkop(k) {
  const c = k.info;
  const typt = k.typt?.length ? k.typt.join(' en ') + (k.typt.length > 1 ? ' typen' : ' typt') : '';
  const onder = c.soort === 'prive' ? 'Privébericht' : c.omschrijving;
  k.kop.replaceChildren(icoonknop('terug', 'Terug', () => ga(mappad(c.map)), 'terug'),
    h('button', { type: 'button', class: 'naar-info', onclick: () => c.ander && S.sessie.ik ? toonlid(c.ander.id) : chatmenu(k) }, chatbeeld(c, 'k'), h('span', { class: 'vul' }, h('h2', { class: 'kap' }, c.naam), typt ? h('span', { class: 'klein kap typt' }, c.soort === 'prive' ? 'typt' : typt, h('i'), h('i'), h('i')) : onder && h('span', { class: 'klein kap', style: 'display:block' }, onder))),
    icoonknop('zoek', 'Zoeken in deze chat', () => zoekin(k)), S.sessie.ik && icoonknop('punten', 'Meer', () => chatmenu(k)));
  const v = k.vast[0];
  const nieuw = v ? h('button', { type: 'button', class: 'vastbalk', onclick: () => k.vast.length > 1 ? menu(h('h2', {}, 'Vastgezet'), k.vast.map(x => ['vast', x.tekst, () => spring(k, x.id)])) : spring(k, v.id) }, icoon('vast'), h('span', { class: 'kap vul' }, v.tekst), k.vast.length > 1 && h('span', { class: 'klein' }, k.vast.length)) : h('div', { hidden: true });
  k.vastplek.replaceWith(nieuw); k.vastplek = nieuw;
}

/** Menuregel om een privégesprek te verwijderen, alleen bij jezelf. */
function weggesprek(c, tot) {
  return ['weg', 'Gesprek verwijderen', async () => {
    const t = tot(); // Wat je nu ziet; een bericht dat hierna binnenkomt blijft staan.
    if (!await vraag('Gesprek met ' + c.naam + ' verwijderen?', 'Het verdwijnt alleen bij jou. ' + c.naam + ' kan de berichten nog wel lezen.', 'Verwijderen', true)) return;
    if (!await doe(post('/chat/' + c.id + '/wis', { tot: t }))) return;
    if (S.chat?.id === c.id) { sluitchat(); ga('/'); }
    bewaarconcept(c.id, '');
    await doe(haalchats()); tekenlijst(); toast('Gesprek verwijderd.');
  }, true];
}

function chatmenu(k) {
  const c = k.info, l = S.chats.find(x => x.id === k.id), ik = S.sessie.ik;
  menu([h('div', { class: 'rij' }, chatbeeld(c), h('div', { class: 'vul' }, h('h2', {}, c.naam), c.omschrijving && h('p', { class: 'klein' }, c.omschrijving)))], [
    ik && ['bel' + (l?.gedempt ? '' : '-uit'), l?.gedempt ? 'Meldingen weer aan' : 'Meldingen dempen', async () => { if (await doe(post('/chat/' + k.id + '/dempen', { aan: l?.gedempt ? 0 : 1 }))) { await doe(haalchats()); tekenlijst(); toast(l?.gedempt ? 'Meldingen staan weer aan.' : 'Deze chat is gedempt.'); } }],
    ['zoek', 'Zoeken', () => zoekin(k)],
    ik && ['foto', 'Foto\'s en bestanden', () => toonmedia(k)],
    ik?.baas && c.soort !== 'prive' && ['pen', 'Aanpassen', () => chatformulier(c)],
    ik && c.soort === 'prive' && k.map.size > 0 && weggesprek(c, () => Math.max(0, ...[...k.map.keys()].filter(Number.isInteger))),
  ]);
}

function zoekin(k) {
  const uit = h('div', { class: 'keuzes' });
  let t, nr = 0;
  const veldje = h('input', { type: 'search', placeholder: 'Zoek in ' + k.info.naam, 'aria-label': 'Zoeken', oninput: () => { clearTimeout(t); t = setTimeout(async () => {
    const mijn = ++nr, q = veldje.value.trim();
    if (q.length < 2) return uit.replaceChildren();
    const r = await doe(get('/chat/' + k.id + '/zoek?q=' + encodeURIComponent(q)));
    if (!r || mijn !== nr) return;
    uit.replaceChildren(...(r.length ? r.map(b => h('button', { type: 'button', onclick: () => { d.close(); spring(k, b.id); } }, h('span', { class: 'vul' }, h('span', { class: 'klein' }, b.naam + ', ' + kortetijd(b.tijd)), h('span', { style: 'display:block' }, b.tekst)))) : [h('p', { style: 'padding:.5rem' }, 'Niets gevonden.')]));
  }, 300); } });
  const d = blad(h('h2', {}, 'Zoeken'), veldje, uit);
  veldje.focus();
}

/** Alleen bijwerken wat veranderd is, zodat een spraakbericht of video blijft spelen. */
function tekenberichten(k) {
  const l = lijstvan(k), nodig = [];
  let vorige = null;
  for (const b of l.concat(k.wacht)) {
    if (!vorige || dag(vorige.tijd) !== dag(b.tijd)) nodig.push(['d' + dag(b.tijd), dag(b.tijd), () => h('div', { class: 'dag' }, dagnaam(b.tijd))]);
    if (b.id === k.eersteNieuw) nodig.push(['nieuw', '', () => h('div', { class: 'dag nieuw' }, 'Nieuwe berichten')]);
    const eerst = !vorige || vorige.van.id !== b.van.id || dag(vorige.tijd) !== dag(b.tijd) || b.tijd - vorige.tijd > 600000;
    const las = k.info.soort === 'prive' && k.anderlas >= b.id;
    nodig.push([b.id, JSON.stringify([b, eerst, las]), () => bericht(k, b, eerst, las)]);
    vorige = b;
  }
  if (!nodig.length) nodig.push(['leeg', '', () => h('div', { class: 'dag' }, 'Nog geen berichten')]);
  const over = new Set(k.els.keys());
  let plek = k.lijst.firstChild;
  for (const [sleutel, sig, maak] of nodig) {
    let e = k.els.get(sleutel);
    over.delete(sleutel);
    if (!e || e.sig !== sig) {
      const el = maak();
      if (!e && k.getekend && typeof sleutel !== 'string' && sleutel > k.getekend && !k.wasik) el.classList.add('erin');
      if (e) { if (plek === e.el) plek = el; e.el.replaceWith(el); }
      e = { sig, el }; k.els.set(sleutel, e);
    }
    if (plek === e.el) plek = plek.nextSibling; else k.lijst.insertBefore(e.el, plek);
  }
  for (const s of over) { k.els.get(s).el.remove(); k.els.delete(s); }
  k.getekend = Math.max(1, ...k.map.keys()); k.wasik = false;
}

function youtube(tekst) {
  const m = tekst.match(/https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^\s]*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (!m) return null;
  const kn = h('button', { type: 'button', class: 'bestand', onclick: e => { e.stopPropagation(); kn.replaceWith(h('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1', allow: 'autoplay; fullscreen; encrypted-media', title: 'YouTube-video', referrerpolicy: 'strict-origin-when-cross-origin' })); } }, '▶ YouTube-video afspelen');
  return kn;
}

function bericht(k, b, eerst, las) {
  const ik = S.sessie.ik, mijn = !!ik && b.van.id === ik.id, groep = k.info.soort !== 'prive', bezig = typeof b.id === 'string';
  const lid = !!ik && ik.toegang === 'ok';
  const open = () => { if (!bezig && !b.weg && !getSelection().toString()) berichtmenu(k, b); };
  const bel = h('div', { class: 'bel', onclick: e => { if (!e.target.closest('a,button,audio,video,iframe')) open(); } });
  if (groep && !mijn && eerst) bel.append(h('div', { class: 'wie' }, h('span', { style: 'color:' + naamkleur(b.van.id) }, b.van.naam), rolbadge(b.van.rol)));
  if (b.weg) bel.append(h('div', { class: 'tekst' }, 'Bericht verwijderd'));
  else {
    if (b.door) bel.append(h('div', { class: 'klein door' }, icoon('door'), 'Doorgestuurd uit ' + b.door));
    if (b.citaat) bel.append(h('button', { type: 'button', class: 'citaat', onclick: () => spring(k, b.citaat.id) }, h('b', {}, b.citaat.naam), b.citaat.tekst));
    const fotos = b.media.filter(m => m.soort === 'foto');
    if (fotos.length) bel.append(h('div', { class: 'fotos' + (fotos.length > 1 ? ' meer-fotos' : '') }, fotos.map(m => h('button', { type: 'button', 'aria-label': 'Foto vergroten', onclick: () => beeld(m.url, fotos.map(f => f.url)) }, h('img', { src: m.url, alt: 'Foto van ' + b.van.naam, width: m.b || null, height: m.h || null })))));
    for (const m of b.media) {
      if (m.soort === 'video') bel.append(h('video', { src: m.url + '#t=0.1', controls: true, playsinline: true, preload: 'metadata' }));
      if (m.soort === 'spraak') bel.append(spraakspeler(m.url));
      if (m.soort === 'pdf') bel.append(h('a', { class: 'bestand', href: m.url, target: '_blank', rel: 'noopener' }, icoon('bestand'), h('span', {}, m.naam || 'Document')));
    }
    if (b.poll) {
      const p = b.poll, kan = lid && !bezig;
      bel.append(h('div', { class: 'poll' }, h('strong', {}, p.vraag), p.opties.map((o, i) => {
        const pct = p.totaal ? Math.round(o.aantal / p.totaal * 100) : 0;
        return h('button', { type: 'button', disabled: !kan, 'aria-pressed': p.mijn === i ? 'true' : 'false', onclick: async () => { if (await doe(post('/bericht/' + b.id + '/stem', { optie: i }))) ververs(k); } },
          p.mijn >= 0 && h('i', { style: 'width:' + pct + '%' }), h('span', {}, o.tekst), p.mijn >= 0 && h('span', {}, pct + '%'));
      }), h('span', { class: 'klein' }, p.totaal + (p.totaal === 1 ? ' stem' : ' stemmen'))));
    }
    if (b.tekst) { bel.append(h('div', { class: 'tekst' }, opmaak(b.tekst, b.noemt))); const y = youtube(b.tekst); if (y) bel.append(y); }
    const em = Object.entries(b.emoji || {});
    if (em.length) bel.append(h('div', { class: 'reacties' }, em.map(([e, n]) => h('button', { type: 'button', disabled: !lid, 'aria-pressed': b.mijn === e ? 'true' : 'false', onclick: () => reageer(k, b, e) }, e + ' ' + n))));
  }
  bel.append(h('div', { class: 'voet' }, b.vast ? icoon('vast') : null, b.bewerkt ? 'bewerkt' : null, h('time', {}, klok(b.tijd)), mijn && !b.weg && (bezig ? icoon('klok') : icoon(las ? 'vinken' : 'vink', las ? 'gelezen' : ''))));
  if (!bezig && !b.weg) bel.append(h('button', { type: 'button', class: 'meer', 'aria-label': 'Opties bij dit bericht', onclick: open }, icoon('onder')));
  const kant = groep && !mijn ? (eerst ? (lid ? h('button', { type: 'button', style: 'align-self:start', 'aria-label': 'Profiel van ' + b.van.naam, onclick: () => toonlid(b.van.id) }, Object.assign(avatar(b.van), { style: (b.van.avatar ? '' : 'background:' + KLEUREN[b.van.id % 8] + ';') + 'width:2rem;height:2rem;font-size:.8125rem' })) : avatar(b.van)) : h('span', { class: 'plek' })) : null;
  const groots = !b.weg && !b.media.length && !b.poll && !b.citaat && b.tekst && b.tekst.length <= 14 && /^(?=.*\p{Extended_Pictographic})[\p{Extended_Pictographic}\u200d\ufe0f\u{1F3FB}-\u{1F3FF}\s]+$/u.test(b.tekst);
  const el = h('article', { class: 'b' + (mijn ? ' mijn' : '') + (eerst ? ' eerst' : '') + (b.weg ? ' weg' : '') + (groots ? ' groots' : '') + (bezig ? ' erin' : '') }, kant, bel);
  if (!bezig && !b.weg) gebaren(el, bel, open, k.info.schrijven && (() => { k.antwoord = b; k.bewerk = null; tekeninvoer(k); k.tekst.focus(); }));
  return el;
}

/** Lang indrukken opent het menu, naar rechts vegen is beantwoorden. */
function gebaren(el, bel, open, antwoord) {
  let x0, y0, dx = 0, richting, t, lang;
  const pijl = antwoord && h('span', { class: 'veegpijl', 'aria-hidden': 'true' }, icoon('antwoord'));
  if (pijl) el.append(pijl);
  const terug = () => { clearTimeout(t); if (dx) { bel.style.transition = 'translate .22s cubic-bezier(.2,.8,.2,1)'; bel.style.translate = ''; if (pijl) pijl.style.opacity = 0; } dx = 0; };
  el.addEventListener('touchstart', e => {
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; richting = lang = false; bel.style.transition = '';
    if (e.touches.length === 1 && !e.target.closest('a,.speler,video,iframe,.poll,.reacties')) t = setTimeout(() => { lang = true; tril(15); open(); }, 430);
  }, { passive: true });
  el.addEventListener('touchmove', e => {
    const x = e.touches[0].clientX - x0, y = e.touches[0].clientY - y0;
    if (!richting && Math.hypot(x, y) > 10) { clearTimeout(t); richting = Math.abs(x) > Math.abs(y) * 1.4 && x0 > 28 ? 'x' : 'y'; }
    if (richting !== 'x' || !antwoord || e.target.closest('.speler')) return;
    const was = dx; dx = Math.max(0, Math.min(78, x * .7));
    if (was < 52 && dx >= 52) tril(10);
    bel.style.translate = dx + 'px 0'; pijl.style.opacity = Math.min(1, dx / 52);
  }, { passive: true });
  el.addEventListener('touchend', e => { const ja = dx >= 52; terug(); if (lang && e.cancelable) e.preventDefault(); if (ja) antwoord(); });
  el.addEventListener('touchcancel', terug);
}

/* ---------- Spraakberichten afspelen ---------- */

const golven = new Map(); // adres -> { toppen, duur }
let decoder = null;
async function golf(url) {
  if (!golven.has(url)) golven.set(url, (async () => {
    decoder ||= new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100);
    const ruw = await (await fetch(url)).arrayBuffer();
    const buf = await new Promise((ja, nee) => { decoder.decodeAudioData(ruw, ja, nee)?.catch?.(nee); });
    const d = buf.getChannelData(0), n = 34, stap = Math.max(1, Math.floor(d.length / n)), toppen = [];
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * stap; j < (i + 1) * stap && j < d.length; j += 8) m = Math.max(m, Math.abs(d[j])); toppen.push(m); }
    const hoogst = Math.max(.02, ...toppen);
    return { toppen: toppen.map(x => x / hoogst), duur: buf.duration };
  })());
  return golven.get(url);
}
const minuten = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

function spraakspeler(url) {
  let duur = 0, snel = 1, raf;
  const a = h('audio', { src: url, preload: 'metadata' });
  const staven = Array.from({ length: 34 }, () => h('i', { style: 'height:14%' }));
  const tijd = h('span', { class: 'duur' }, '0:00');
  const knop = h('button', { type: 'button', class: 'speelknop', 'aria-label': 'Afspelen', onclick: () => {
    if (!a.paused) return a.pause();
    document.querySelectorAll('.speler audio').forEach(x => { if (x !== a) x.pause(); });
    a.play().catch(() => toast('Dit spraakbericht kan niet worden afgespeeld.'));
  } }, icoon('speel'));
  const tempo = h('button', { type: 'button', class: 'tempo', 'aria-label': 'Snelheid', onclick: () => { snel = snel === 1 ? 1.5 : snel === 1.5 ? 2 : 1; a.playbackRate = snel; tempo.textContent = String(snel).replace('.', ',') + '×'; } }, '1×');
  const lengte = () => duur || (isFinite(a.duration) ? a.duration : 0);
  const bij = () => {
    const l = lengte(), deel = l ? a.currentTime / l : 0;
    staven.forEach((s, i) => s.classList.toggle('al', deel > 0 && i / staven.length <= deel));
    tijd.textContent = minuten(a.currentTime > 0 ? a.currentTime : l);
    baan.setAttribute('aria-valuenow', Math.round(deel * 100));
    if (!a.paused) raf = requestAnimationFrame(bij);
  };
  const naar = deel => { if (lengte()) { a.currentTime = Math.max(0, Math.min(.999, deel)) * lengte(); bij(); } };
  const baan = h('div', { class: 'golf', role: 'slider', tabindex: 0, 'aria-label': 'Plek in het spraakbericht', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0,
    onclick: e => { const r = baan.getBoundingClientRect(); naar((e.clientX - r.left) / r.width); },
    onkeydown: e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); naar(a.currentTime / (lengte() || 1) + (e.key === 'ArrowRight' ? .1 : -.1)); } } }, staven);
  const stand = speelt => { knop.replaceChildren(icoon(speelt ? 'pauze' : 'speel')); knop.setAttribute('aria-label', speelt ? 'Pauzeren' : 'Afspelen'); cancelAnimationFrame(raf); bij(); };
  a.addEventListener('play', () => { a.playbackRate = snel; stand(true); });
  a.addEventListener('pause', () => stand(false));
  a.addEventListener('ended', () => {
    a.currentTime = 0; stand(false);
    // Volgt er direct nog een spraakbericht, speel dat dan ook af.
    el.closest('article')?.nextElementSibling?.querySelector('.speler audio')?.play().catch(() => {});
  });
  a.addEventListener('loadedmetadata', bij);
  const el = h('div', { class: 'speler' }, knop, h('div', { class: 'vul' }, baan, h('div', { class: 'onder' }, tijd, tempo)), a);
  // Pas uitrekenen als het in beeld komt. Lukt dat niet, dan blijven de staafjes laag en speelt het gewoon af.
  const kijk = new IntersectionObserver(l => { if (!l.some(x => x.isIntersecting)) return; kijk.disconnect();
    golf(url).then(g => { duur = g.duur; staven.forEach((s, i) => { s.style.height = 14 + 86 * g.toppen[i] + '%'; }); bij(); }).catch(() => golven.delete(url)); });
  kijk.observe(el);
  return el;
}

async function reageer(k, b, e) {
  tril(8);
  if (await doe(post('/bericht/' + b.id + '/emoji', { emoji: b.mijn === e ? '' : e }))) ververs(k);
}

function berichtmenu(k, b) {
  const ik = S.sessie.ik, mijn = !!ik && b.van.id === ik.id, lid = !!ik && ik.toegang === 'ok';
  const d = menu(lid && h('div', { class: 'emojis' }, C.emoji.map(e => h('button', { type: 'button', 'aria-pressed': b.mijn === e ? 'true' : 'false', 'aria-label': 'Reageer met ' + e, onclick: () => { d.close(); reageer(k, b, e); } }, e))), [
    k.info.schrijven && ['antwoord', 'Beantwoorden', () => { k.antwoord = b; k.bewerk = null; tekeninvoer(k); k.tekst.focus(); }],
    lid && !b.poll && (k.info.soort !== 'prive' || mijn) && ['door', 'Doorsturen', () => doorsturen(b)],
    b.tekst && ['kopie', 'Tekst kopiëren', () => kopieer(b.tekst)],
    mijn && k.info.schrijven && ['pen', 'Bewerken', () => { k.bewerk = b; k.antwoord = null; tekeninvoer(k); k.tekst.value = b.tekst; k.pas(); k.tekst.focus(); }],
    lid && ik.staf && ['vast', b.vast ? 'Losmaken' : 'Vastzetten', async () => { if (await doe(post('/bericht/' + b.id + '/vast', { aan: b.vast ? 0 : 1 }))) ververs(k); }],
    (mijn || lid && ik.staf) && k.info.soort !== 'prive' && ['oog', 'Hoeveel leden zagen dit?', async () => { const r = await doe(get('/bericht/' + b.id + '/info')); if (r) toast('Gezien door ' + r.gezien + (r.gezien === 1 ? ' lid.' : ' leden.')); }],
    lid && Object.keys(b.emoji || {}).length > 0 && ['oog', 'Wie reageerde?', async () => { const r = await doe(get('/bericht/' + b.id + '/reacties')); if (r) blad(h('h2', {}, 'Reacties'), h('div', { class: 'keuzes' }, r.map(x => h('div', { class: 'rij', style: 'padding:.5rem' }, avatar(x.lid, 'k'), h('span', { class: 'vul' }, x.lid.naam), h('span', { style: 'font-size:1.375rem' }, x.emoji))))); }],
    lid && !mijn && k.info.soort !== 'prive' && ['ik', 'Profiel van ' + b.van.naam, () => toonlid(b.van.id)],
    lid && !mijn && ['vlag', 'Melden bij de beheerder', () => meld(b)],
    (mijn || lid && ik.staf && k.info.soort !== 'prive' && (b.van.rol !== 'baas' || ik.baas)) && ['weg', 'Verwijderen', async () => { if (await vraag('Bericht verwijderen?', 'Het verdwijnt bij iedereen.', 'Verwijderen', true) && await doe(post('/bericht/' + b.id + '/weg'))) ververs(k); }, true],
  ]);
}

function meld(b) {
  const d = blad(h('h2', {}, 'Bericht melden'), h('p', { class: 'klein' }, 'De beheerder ziet dit bericht en jouw naam. ' + b.van.naam + ' krijgt geen bericht.'),
    formulier([veld('Wat is er mis?', h('textarea', { name: 'reden', maxlength: 300 }))], 'Melden', async g => { await post('/bericht/' + b.id + '/rapport', g); d.close(); toast('Bedankt, de beheerder kijkt ernaar.'); }));
}

/* ---------- Schrijven ---------- */

function tekeninvoer(k) {
  const c = k.info;
  if (k.tekst && !k.bewerk) k.concept = k.tekst.value;
  k.tekst = null;
  if (!c.schrijven) {
    k.invoer.className = 'invoer dicht';
    k.invoer.replaceChildren(S.sessie.ik ? c.waarom : h('button', { type: 'button', class: 'knop', onclick: () => ga('/welkom') }, 'Word lid om mee te praten'));
    return;
  }
  k.invoer.className = 'invoer';
  const staf = S.sessie.ik.staf;
  const bestand = h('input', { type: 'file', class: 'verborgen', multiple: true, tabindex: -1, 'aria-label': 'Bestand kiezen', onchange: () => { [...bestand.files].forEach(f => bijlage(k, f)); bestand.value = ''; } });
  const kies = (soort, camera) => { bestand.accept = soort; bestand.toggleAttribute('capture', !!camera); if (camera) bestand.setAttribute('capture', 'environment'); bestand.click(); };
  const t = k.tekst = h('textarea', { rows: 1, placeholder: 'Bericht', 'aria-label': 'Bericht', maxlength: staf ? 20000 : 4000, oninput: () => { k.pas(); noemen(k, t); if (!k.bewerk) bewaarconcept(k.id, t.value); if (t.value.trim() && !k.bewerk && Date.now() - (k.typte || 0) > 3500) { k.typte = Date.now(); post('/chat/' + k.id + '/typt', { aan: 1 }).catch(() => {}); } }, onkeydown: e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !aanraak.matches) { e.preventDefault(); verstuur(k); }
    if (e.key === 'Escape' && (k.antwoord || k.bewerk)) annuleer();
  }, onpaste: e => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); f.forEach(x => bijlage(k, x)); } } });
  const annuleer = () => { if (k.bewerk) t.value = k.concept || ''; k.antwoord = k.bewerk = null; tekeninvoer(k); };
  const knop = h('button', { type: 'button', class: 'kn-icoon stuur' });
  const kanspraak = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  k.pas = () => {
    t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 144) + 'px';
    const spraak = kanspraak && !t.value.trim() && !k.bijlagen.length && !k.bewerk;
    if (knop.dataset.s === String(spraak)) return;
    knop.dataset.s = spraak;
    knop.replaceChildren(icoon(spraak ? 'mic' : 'stuur'));
    knop.setAttribute('aria-label', spraak ? 'Spraakbericht opnemen' : 'Versturen');
    knop.onclick = spraak ? () => { if (!k.vasthouden) neemop(k); } : () => verstuur(k);
    knop.classList.toggle('praat', spraak);
    knop.onpointerdown = spraak ? e => { if (e.pointerType !== 'mouse') vasthouden(k, e); } : null;
    knop.oncontextmenu = spraak ? e => e.preventDefault() : null;
  };
  t.value = k.bewerk ? k.bewerk.tekst : k.concept || '';
  const bij = k.bewerk || k.antwoord;
  k.strook = h('div', { class: 'bijlagen', hidden: !k.bijlagen.length }, k.bijlagen.map(b => b.el));
  k.invoer.replaceChildren(...[
    bij && h('div', { class: 'bij' }, icoon(k.bewerk ? 'pen' : 'antwoord'), h('span', { class: 'vul' }, h('b', {}, k.bewerk ? 'Bewerken' : bij.van.naam), h('span', { class: 'kap', style: 'display:block' }, bij.tekst || (bij.poll ? bij.poll.vraag : 'Bijlage'))), icoonknop('sluit', 'Annuleren', annuleer)),
    k.strook, bestand, k.noemlijst = h('div', { class: 'noemlijst', hidden: true }),
    h('div', { class: 'balk' }, !k.bewerk && icoonknop('plus', 'Foto, bestand of poll', () => menu(h('h2', {}, 'Toevoegen'), [
      ['foto', 'Foto', () => kies('image/*')],
      aanraak.matches && ['camera', 'Camera', () => kies('image/*', true)],
      ['bestand', staf ? 'PDF of video' : 'PDF', () => kies(staf ? 'application/pdf,video/mp4,video/webm,video/quicktime' : 'application/pdf')],
      c.soort !== 'prive' && ['poll', 'Poll', () => pollmaken(k)],
      staf && c.soort !== 'prive' && ['klok', 'Bericht inplannen', () => plannen(k)],
      staf && c.soort !== 'prive' && ['bel-uit', 'Versturen zonder melding', () => verstuur(k, { stil: 1 })],
    ])), t, knop)].filter(Boolean));
  k.pas();
}

/** Na @ en een letter: leden om uit te kiezen. */
function noemen(k, t) {
  clearTimeout(k.noemt);
  const lijst = k.noemlijst, m = k.info.soort !== 'prive' && t.value.slice(0, t.selectionStart).match(/(?:^|[\s(])@([\p{L}\p{N}._'-]{1,20})$/u);
  if (!m) { lijst.hidden = true; return; }
  k.noemt = setTimeout(async () => {
    const r = await get('/leden?zoek=' + encodeURIComponent(m[1])).catch(() => null);
    if (!r || k.tekst !== t || !t.value.slice(0, t.selectionStart).endsWith('@' + m[1])) return;
    const leden = r.leden.filter(l => l.id !== S.sessie.ik.id && (!l.toegang || l.toegang === 'ok')).sort((a, b) => b.naam.toLowerCase().startsWith(m[1].toLowerCase()) - a.naam.toLowerCase().startsWith(m[1].toLowerCase())).slice(0, 5);
    lijst.hidden = !leden.length;
    lijst.replaceChildren(...leden.map(l => h('button', { type: 'button', onclick: () => {
      const eind = t.selectionStart, begin = eind - m[1].length;
      t.setRangeText(l.naam + ' ', begin, eind, 'end'); lijst.hidden = true; t.focus(); k.pas();
    } }, avatar(l, 'k'), h('span', { class: 'kap' }, l.naam))));
  }, 200);
}

function bijlage(k, f) {
  if (k.bijlagen.length >= 10) return toast('Maximaal 10 bestanden per bericht.');
  const foto = f.type.startsWith('image/');
  const b = { klaar: null, id: 0 };
  const src = foto ? URL.createObjectURL(f) : '';
  b.el = h('div', { class: 'bijlage bezig' }, foto ? h('img', { src, alt: f.name }) : h('span', { style: 'padding:.25rem;overflow-wrap:anywhere' }, f.name.slice(0, 40)),
    h('button', { type: 'button', 'aria-label': f.name + ' weghalen', onclick: () => haalweg() }, icoon('sluit')));
  const haalweg = () => { k.bijlagen = k.bijlagen.filter(x => x !== b); b.el.remove(); if (src) URL.revokeObjectURL(src); k.strook.hidden = !k.bijlagen.length; k.pas?.(); };
  k.bijlagen.push(b);
  k.strook.append(b.el); k.strook.hidden = false; k.pas();
  b.klaar = (foto ? uploadfoto(f, 1600) : upload(f, f.name)).then(r => { b.id = r.id; b.el.classList.remove('bezig'); }, e => { toast(e.message); haalweg(); });
}

function upload(blob, naam, extra) {
  if (blob.size > S.sessie.upload) return Promise.reject(new Error('Dit bestand is te groot. Je website staat ' + Math.floor(S.sessie.upload / 1048576) + ' MB toe.'));
  const fd = new FormData();
  fd.append('bestand', blob, naam);
  for (const [a, v] of Object.entries(extra || {})) fd.append(a, v);
  return api('POST', '/upload', fd);
}

/** Foto op het toestel verkleinen: sneller, en de locatiegegevens gaan eraf. */
async function uploadfoto(f, max) {
  let klein = null;
  try {
    const img = new Image(), src = URL.createObjectURL(f);
    img.src = src; await img.decode();
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = h('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(src);
    klein = await new Promise(r => c.toBlob(r, 'image/jpeg', .85));
  } catch (_) { /* onbekend formaat: de server beslist */ }
  return upload(klein || f, 'foto.jpg');
}

/** Vriendelijke herinnering aan de huisregel. */
const dosisvraag = () => vraag('Is dit een dosering?', 'Het lijkt erop dat er een dosering in je bericht staat. Volgens de huisregels delen we die hier niet, ook niet "wat ik zelf doe". Gaat het over een onderzoek of labrapport? Dan mag het.', 'Toch versturen', false, 'Aanpassen');

let volgnr = 0;
async function verstuur(k, extra) {
  if (k.bezig || !k.tekst) return;
  const tekst = k.tekst.value.trim();
  if (k.bewerk) {
    const b = k.bewerk;
    const gelukt = await doe(post('/bericht/' + b.id + '/bewerk', { tekst, toch: extra?.toch }).catch(e => { if (e.code !== 'pcb_dosering') throw e; dosisvraag().then(ja => ja && verstuur(k, { toch: 1 })); return null; }));
    if (gelukt) { k.tekst.value = k.concept || ''; k.bewerk = null; k.concept = k.tekst.value; tekeninvoer(k); ververs(k); }
    return;
  }
  const metpoll = extra?.poll;
  if (!tekst && !k.bijlagen.length && !metpoll) return extra && toast('Typ eerst een bericht.');
  k.bezig = true;
  await Promise.all(k.bijlagen.map(b => b.klaar));
  const bij = k.bijlagen, antwoord = k.antwoord, media = bij.map(b => b.id).filter(Boolean);
  if (!tekst && !media.length && !metpoll) { k.bezig = false; return; }
  // Meteen tonen; bij een fout komt de tekst terug in het invoerveld.
  const voor = extra?.plan ? null : { id: 't' + (++volgnr), van: S.sessie.ik, tijd: Date.now(), tekst, media: [], poll: null, emoji: {}, citaat: antwoord && { id: antwoord.id, naam: antwoord.van.naam, tekst: (antwoord.tekst || 'Bijlage').slice(0, 90) } };
  if (k.typte) { k.typte = 0; post('/chat/' + k.id + '/typt', { aan: 0 }).catch(() => {}); }
  tril(8); k.wasik = true;
  k.bijlagen = []; k.antwoord = null; k.tekst.value = ''; k.concept = ''; bewaarconcept(k.id, '');
  tekeninvoer(k);
  if (!aanraak.matches || document.activeElement === document.body) k.tekst.focus();
  if (voor) { k.wacht.push(voor); k.eersteNieuw = 0; tekenberichten(k); k.lijst.scrollTop = k.lijst.scrollHeight; }
  k.bezig = false;
  try {
    const r = await post('/chat/' + k.id + '/bericht', { tekst, media, antwoord_op: antwoord?.id || 0, ...extra });
    k.wacht = k.wacht.filter(x => x !== voor);
    k.wasik = true; // Staat al in beeld; niet nog eens laten opspringen.
    if (r.bericht) k.map.set(r.bericht.id, r.bericht); else toast('Ingepland. Je vindt het bij Beheer.');
    if (!k.dood) { tekenberichten(k); if (voor) k.lijst.scrollTop = k.lijst.scrollHeight; gelezen(k); }
    haalchats().then(tekenlijst).catch(() => {});
    return true;
  } catch (e) {
    k.wacht = k.wacht.filter(x => x !== voor);
    const dosis = e.code === 'pcb_dosering';
    if (!dosis) toast(e.message);
    if (tekst) bewaarconcept(k.id, tekst);
    if (k.dood) return false;
    k.bijlagen = bij.concat(k.bijlagen); k.antwoord = antwoord;
    if (k.tekst) k.tekst.value = [tekst, k.tekst.value].filter(Boolean).join('\n');
    tekeninvoer(k); tekenberichten(k);
    if (dosis && await dosisvraag() && !k.dood) return verstuur(k, { ...extra, toch: 1 });
    return false;
  }
}

function pollmaken(k) {
  const opties = h('div', { class: 'stapel' });
  const erbij = () => { if (opties.children.length < 8) opties.append(h('input', { maxlength: 100, placeholder: 'Antwoord ' + (opties.children.length + 1), 'aria-label': 'Antwoord ' + (opties.children.length + 1) })); };
  erbij(); erbij(); erbij();
  const d = blad(h('h2', {}, 'Poll maken'), formulier([veld('Vraag', h('input', { name: 'vraag', maxlength: 200, required: true })), opties, h('button', { type: 'button', class: 'knop licht s', onclick: erbij }, 'Antwoord toevoegen')], 'Poll plaatsen', async g => {
    const o = [...opties.children].map(i => i.value.trim()).filter(Boolean);
    if (o.length < 2) throw new Error('Geef minstens 2 antwoorden.');
    if (await verstuur(k, { poll: { vraag: g.vraag, opties: o } })) d.close();
  }));
}

function plannen(k) {
  if (!k.tekst.value.trim() && !k.bijlagen.length) return toast('Typ eerst je bericht en kies dan een tijd.');
  const n = new Date(Date.now() + 3600000); n.setMinutes(n.getMinutes() - n.getTimezoneOffset());
  const d = blad(h('h2', {}, 'Bericht inplannen'), formulier([veld('Wanneer', h('input', { name: 'wanneer', type: 'datetime-local', required: true, value: n.toISOString().slice(0, 16) }))], 'Inplannen', async g => {
    if (await verstuur(k, { plan: new Date(g.wanneer).getTime() })) d.close();
  }));
}

/** Microfoon ingedrukt houden: loslaten verstuurt, naar links vegen gooit weg, omhoog vegen zet vast. Kort tikken neemt ook op. */
function vasthouden(k, e) {
  const x0 = e.clientX, y0 = e.clientY, g = { los: false };
  k.vasthouden = null;
  const t = setTimeout(() => { k.vasthouden = g; tril(20); neemop(k, g); }, 220);
  const beweeg = m => { if (k.vasthouden === g) g.beweeg?.(m.clientX - x0, m.clientY - y0); };
  const einde = m => {
    clearTimeout(t); removeEventListener('pointermove', beweeg); removeEventListener('pointerup', einde); removeEventListener('pointercancel', einde);
    if (k.vasthouden !== g) return;
    g.los = true; g.klaar?.(m.type === 'pointercancel');
    setTimeout(() => { if (k.vasthouden === g) k.vasthouden = null; }, 50); // De klik die hierna komt telt niet.
  };
  addEventListener('pointermove', beweeg); addEventListener('pointerup', einde); addEventListener('pointercancel', einde);
}

async function neemop(k, hou) {
  if (k.stopopname) return;
  k.stopopname = () => {};
  document.querySelectorAll('.speler audio').forEach(a => a.pause());
  let stroom;
  try { stroom = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); } catch (e) {
    k.stopopname = null;
    return toast(e.name === 'NotFoundError' ? 'Er is geen microfoon gevonden.' : 'De microfoon is geblokkeerd. Zet hem aan bij de instellingen van je telefoon: Apps, deze app of je browser, Rechten.');
  }
  if (k.dood) return stroom.getTracks().forEach(t => t.stop());
  // AAC speelt overal af, ook op oudere iPhones. Kan dat niet, dan opus.
  const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stroom, type ? { mimeType: type, audioBitsPerSecond: 48000 } : {});
  const delen = [], begin = Date.now();
  let daarna = 'weg';
  tril(20);
  const tijd = h('span', {}, '0:00');
  const balkjes = Array.from({ length: 24 }, () => h('i'));
  let meter = null, geluid = null;
  try { // Meebewegende staafjes; zonder dit werkt opnemen ook.
    geluid = new (window.AudioContext || window.webkitAudioContext)();
    const an = geluid.createAnalyser(), punten = new Uint8Array(256), hist = Array(24).fill(0);
    an.fftSize = 256; geluid.createMediaStreamSource(stroom).connect(an);
    meter = setInterval(() => { an.getByteTimeDomainData(punten); hist.push(Math.min(1, Math.max(...punten.map(x => Math.abs(x - 128))) / 60)); hist.shift(); balkjes.forEach((b, i) => { b.style.height = 12 + 88 * hist[i] + '%'; }); }, 90);
  } catch (_) {}
  const klokje = setInterval(() => { const s = Math.floor((Date.now() - begin) / 1000); tijd.textContent = minuten(s); if (s >= 300) stop('luister'); }, 250);
  const stop = wat => { if (rec.state === 'inactive') return; daarna = wat; rec.stop(); };
  k.stopopname = () => stop('weg');
  rec.ondataavailable = e => { if (e.data.size) delen.push(e.data); };
  rec.onstop = () => {
    clearInterval(klokje); clearInterval(meter); geluid?.close().catch(() => {}); stroom.getTracks().forEach(t => t.stop());
    k.stopopname = null;
    if (k.dood) return;
    tekeninvoer(k);
    if (daarna === 'weg') return;
    if (Date.now() - begin < 700) return toast('Houd de microfoon wat langer vast.');
    const opname = new Blob(delen, { type: rec.mimeType });
    if (daarna === 'luister') luisterterug(k, opname); else stuurspraak(k, opname);
  };
  rec.start(1000);
  const punt = h('span', { class: 'punt' }), golf_ = h('span', { class: 'golf vul', 'aria-hidden': 'true' }, balkjes), balk = k.invoer.querySelector('.balk');
  const vak = h('div', { class: 'opname' });
  k.invoer.append(vak);
  const zetvast = () => {
    if (hou) hou.beweeg = hou.klaar = null;
    hou = null; balk.hidden = true; k.invoer.classList.remove('houdt'); vak.style.translate = '';
    vak.replaceChildren(icoonknop('weg', 'Opname weggooien', () => stop('weg'), 'weg'), punt, tijd, golf_, icoonknop('stop', 'Stoppen en beluisteren', () => stop('luister')), icoonknop('stuur', 'Spraakbericht versturen', () => stop('stuur'), 'stuur'));
  };
  if (!hou || hou.los) return zetvast();
  k.invoer.classList.add('houdt');
  vak.replaceChildren(punt, tijd, golf_, h('span', { class: 'klein' }, '‹ Veeg om te wissen'), h('span', { class: 'slotje', 'aria-hidden': 'true' }, icoon('slot'), icoon('omhoog')));
  hou.beweeg = (dx, dy) => {
    if (dx < -110) { hou.beweeg = hou.klaar = null; tril([15, 30, 15]); k.invoer.classList.remove('houdt'); stop('weg'); } else if (dy < -70) { tril(15); zetvast(); } else vak.style.translate = Math.min(0, dx / 3) + 'px 0';
  };
  hou.klaar = afgebroken => { k.invoer.classList.remove('houdt'); if (afgebroken) zetvast(); else stop('stuur'); };
}

/** Eerst terugluisteren, dan pas versturen. Hier komt een opname ook terug als versturen niet lukte. */
function luisterterug(k, opname) {
  const url = URL.createObjectURL(opname), balk = k.invoer.querySelector('.balk');
  if (!balk) return;
  const klaar = () => { vak.querySelector('audio').pause(); URL.revokeObjectURL(url); k.stopopname = null; if (!k.dood) tekeninvoer(k); };
  const vak = h('div', { class: 'opname terug' }, icoonknop('weg', 'Opname weggooien', klaar, 'weg'), spraakspeler(url), icoonknop('stuur', 'Spraakbericht versturen', () => { klaar(); stuurspraak(k, opname); }, 'stuur'));
  balk.hidden = true; k.invoer.append(vak);
}

async function stuurspraak(k, opname) {
  const antwoord = k.antwoord;
  const voor = { id: 't' + (++volgnr), van: S.sessie.ik, tijd: Date.now(), tekst: '🎤 Spraakbericht wordt verstuurd…', media: [], poll: null, emoji: {}, citaat: antwoord && { id: antwoord.id, naam: antwoord.van.naam, tekst: (antwoord.tekst || 'Bijlage').slice(0, 90) } };
  k.antwoord = null; tekeninvoer(k);
  k.wacht.push(voor); k.wasik = true; tekenberichten(k); k.lijst.scrollTop = k.lijst.scrollHeight;
  let r, fout;
  try {
    const m = await upload(opname, 'spraak', { spraak: 1 });
    r = await post('/chat/' + k.id + '/bericht', { tekst: '', media: [m.id], antwoord_op: antwoord?.id || 0 });
  } catch (e) { fout = e; }
  k.wacht = k.wacht.filter(x => x !== voor);
  if (fout) {
    toast('Versturen lukte niet. ' + fout.message + (k.dood ? '' : ' Je opname is bewaard, probeer het nog eens.'));
    if (k.dood) return;
    k.antwoord = antwoord; tekeninvoer(k); tekenberichten(k); luisterterug(k, opname);
    return;
  }
  haalchats().then(tekenlijst).catch(() => {});
  if (k.dood) return;
  k.wasik = true; k.map.set(r.bericht.id, r.bericht); tekenberichten(k); k.lijst.scrollTop = k.lijst.scrollHeight; gelezen(k);
}

/* ---------- Zoeken in alles, doorsturen, foto's per groep ---------- */

function zoekalles() {
  const uit = h('div', { class: 'keuzes' }, h('p', { class: 'klein', style: 'padding:.5rem' }, 'Zoek een groep, een lid of een woord in alle berichten.'));
  let t, nr = 0;
  const open = (chat, id) => { d.close(); S.springnaar = id && { chat, id }; if (S.chat?.id === chat && id) { S.springnaar = null; spring(S.chat, id); } ga('/chat/' + chat); };
  const veldje = h('input', { type: 'search', placeholder: 'Zoeken', 'aria-label': 'Zoeken in alle chats', oninput: () => { clearTimeout(t); t = setTimeout(async () => {
    const mijn = ++nr, q = veldje.value.trim();
    if (q.length < 2) return uit.replaceChildren();
    const [r, l] = await Promise.all([doe(get('/zoek?q=' + encodeURIComponent(q))), doe(get('/leden?zoek=' + encodeURIComponent(q)))]);
    if (!r || mijn !== nr) return;
    const groepen = S.chats.filter(c => c.naam.toLowerCase().includes(q.toLowerCase()) && c.soort !== 'prive').slice(0, 5), leden = (l?.leden || []).slice(0, 5);
    uit.replaceChildren(...[
      groepen.length && h('h3', {}, 'Groepen'), ...groepen.map(c => h('button', { type: 'button', onclick: () => open(c.id) }, chatbeeld(c, 'k'), h('span', { class: 'vul' }, c.naam))),
      leden.length && h('h3', {}, 'Leden'), ...leden.map(x => h('button', { type: 'button', onclick: () => { d.close(); toonlid(x.id); } }, avatar(x, 'k'), h('span', { class: 'vul' }, x.naam))),
      r.length && h('h3', {}, 'Berichten'), ...r.map(b => h('button', { type: 'button', onclick: () => open(b.chat, b.id) }, h('span', { class: 'vul' }, h('span', { class: 'klein' }, b.waar + ' · ' + b.naam + ', ' + kortetijd(b.tijd)), h('span', { style: 'display:block;overflow-wrap:anywhere' }, b.tekst)))),
      !groepen.length && !leden.length && !r.length && h('p', { style: 'padding:.5rem' }, 'Niets gevonden.'),
    ].filter(Boolean));
  }, 300); } });
  const d = blad(h('h2', {}, 'Zoeken'), veldje, uit);
  veldje.focus();
}

function doorsturen(b) {
  const naar = async (c, toch) => {
    try { await post('/bericht/' + b.id + '/doorsturen', { chat: c.id, toch }); } catch (e) {
      if (e.code === 'pcb_dosering') { if (await dosisvraag()) naar(c, 1); return; }
      return toast(e.message);
    }
    toast('Doorgestuurd naar ' + c.naam + '.'); haalchats().then(tekenlijst).catch(() => {}); if (S.chat?.id === c.id) ververs(S.chat).catch(() => {});
  };
  const l = S.chats.filter(c => c.schrijven);
  const d = blad(h('h2', {}, 'Doorsturen naar'), h('div', { class: 'keuzes' }, l.length ? l.map(c => h('button', { type: 'button', onclick: () => { d.close(); naar(c); } }, chatbeeld(c, 'k'), h('span', { class: 'vul' }, c.naam))) : h('p', {}, 'Er is geen chat waar je mag schrijven.')));
}

function toonmedia(k) {
  const vak = h('div', { class: 'stapel' });
  const naar = id => { d.close(); spring(k, id); };
  const laad = async (soort, voor, doel) => {
    const r = await doe(get('/chat/' + k.id + '/media?soort=' + soort + (voor ? '&voor=' + voor : '')));
    if (!r) return;
    if (!doel) { doel = h('div', { class: soort === 'foto' ? 'album' : 'keuzes' }); vak.replaceChildren(r.media.length ? doel : h('p', { class: 'klein' }, soort === 'foto' ? 'Hier staan nog geen foto\'s.' : 'Hier staan nog geen bestanden.')); }
    vak.querySelector('.meer-laden')?.remove();
    doel.append(...r.media.map(m => soort === 'foto'
      ? h('button', { type: 'button', 'aria-label': 'Foto van ' + m.van + ', ' + kortetijd(m.tijd), onclick: () => naar(m.bericht) }, h('img', { src: m.url, alt: '', loading: 'lazy' }))
      : h('button', { type: 'button', onclick: () => naar(m.bericht) }, icoon('bestand'), h('span', { class: 'vul' }, h('span', { style: 'display:block;overflow-wrap:anywhere' }, m.naam || 'Document'), h('span', { class: 'klein' }, m.van + ', ' + kortetijd(m.tijd))))));
    if (r.meer) vak.append(h('button', { type: 'button', class: 'knop licht meer-laden', onclick: () => laad(soort, r.media[r.media.length - 1].id, doel) }, 'Meer laden'));
  };
  const kn = [['foto', 'Foto\'s'], ['pdf', 'Bestanden']].map(([s, t]) => h('button', { type: 'button', 'aria-pressed': s === 'foto' ? 'true' : 'false', onclick: e => { kn.forEach(x => x.setAttribute('aria-pressed', x === e.currentTarget)); laad(s); } }, t));
  const d = blad(h('h2', {}, 'Foto\'s en bestanden'), h('div', { class: 'segment twee' }, kn), vak);
  laad('foto');
}

/* ---------- Provincie, uitleg voor nieuwe leden ---------- */

function provinciekeuze() {
  const s = keuze('provincie', S.sessie.ik.provincie, [['', 'Geen keuze'], ...S.sessie.provincies.map(p => [p, p])]);
  s.setAttribute('aria-label', 'Jouw provincie');
  s.addEventListener('change', async () => { if (await doe(post('/provincie', { provincie: s.value }))) { S.sessie.ik.provincie = s.value; toast('Opgeslagen.'); } });
  return s;
}

function uitleg() {
  let gezien; try { gezien = localStorage.getItem('pcb-uitleg'); } catch (_) {}
  if (gezien || document.querySelector('dialog')) return;
  const klaar = () => { S.sessie.ik.uitleg = false; try { localStorage.setItem('pcb-uitleg', 1); } catch (_) {} post('/uitleg-klaar').catch(() => {}); };
  const push = kanpush() && Notification.permission === 'default';
  const vak = h('div', { class: 'stapel uitleg', 'aria-live': 'polite' });
  const stappen = [
    ['praat', 'Welkom, ' + S.sessie.ik.naam + '!', [h('p', {}, 'Elke groep heeft een eigen onderwerp. Tik op een groep om mee te lezen en te praten.'), h('p', {}, 'Houd een bericht ingedrukt om te reageren, of veeg het naar rechts om te antwoorden. Met @naam noem je iemand.')], 'Volgende'],
    ['beheer', 'Zo houden we het fijn', [regellijst()], 'Begrepen'],
    [push ? 'bel' : 'plek', push ? 'Niets missen?' : 'Waar woon je?', [h('div', { class: 'veld' }, h('span', {}, 'Jouw provincie (mag leeg blijven)'), provinciekeuze()), push && h('p', {}, 'Zet meldingen aan, dan krijg je een popup bij een nieuw bericht.')], push ? 'Meldingen aanzetten' : 'Beginnen'],
  ];
  const toon = i => {
    const [ic, titel, inhoud, knop] = stappen[i], laatste = i === stappen.length - 1;
    vak.replaceChildren(h('span', { class: 'ava groep t2', 'aria-hidden': 'true' }, icoon(ic)), h('h2', {}, titel), ...inhoud.filter(Boolean),
      h('div', { class: 'stipjes', 'aria-hidden': 'true' }, stappen.map((_, j) => h('i', { class: i === j ? 'aan' : '' }))),
      h('button', { type: 'button', class: 'knop', onclick: async () => { if (!laatste) return toon(i + 1); if (push) await doe(pushaan()); d.close(); } }, knop),
      laatste && push ? h('button', { type: 'button', class: 'tekstknop', onclick: () => d.close() }, 'Nu niet') : '');
  };
  toon(0);
  const d = blad(vak);
  d.addEventListener('close', () => { klaar(); tekenlijst(); });
}

/* ---------- Extra's voor de baas ---------- */

function volgorde(sorteer) {
  let l = S.chats.filter(c => c.soort !== 'prive').sort((x, y) => x.volgorde - y.volgorde || x.id - y.id);
  const vak = h('div', { class: 'volgorde' });
  const toon = () => vak.replaceChildren(...l.map((c, i) => h('div', { class: 'rij' }, chatbeeld(c, 'k'), h('span', { class: 'vul kap' }, c.naam, c.boven ? h('span', { class: 'klein' }, ' · altijd bovenaan') : null),
    ...[[-1, 'omhoog'], [1, 'omlaag']].map(([s, n]) => { const kn = icoonknop(n, c.naam + ' ' + n, () => { [l[i], l[i + s]] = [l[i + s], l[i]]; toon(); vak.children[i + s].querySelectorAll('button')[s < 0 ? 0 : 1].focus(); }); kn.disabled = !l[i + s]; return kn; }))));
  toon();
  const d = blad(h('h2', {}, 'Volgorde van de lijst'), formulier([
    veld('Hoe wil je de lijst zien?', keuze('sorteer', sorteer, [['nieuw', 'Laatste bericht bovenaan, zoals WhatsApp'], ['vast', 'Altijd in mijn eigen volgorde']]), 'Een groep altijd bovenaan houden? Dat zet je aan bij de groep zelf.'), vak,
  ], 'Opslaan', async g => { await post('/chats/volgorde', { sorteer: g.sorteer, ids: l.map(c => c.id) }); await haalchats(); d.close(); toast('Opgeslagen.'); teken(); }));
}

function overzicht(o) {
  const hoog = Math.max(1, ...o.dagen.map(d => d.aantal)), druk = Math.max(1, ...o.druk.map(d => d.aantal));
  return h('details', { class: 'kaart' }, h('summary', {}, 'Overzicht van deze week'), h('div', { class: 'stapel', style: 'padding-top:.75rem' },
    h('div', { class: 'cijfers' }, [['nieuw', 'nieuwe leden'], ['open', 'openden de app'], ['meldingen', 'met meldingen aan']].map(([k, t]) => h('div', {}, h('b', {}, o[k]), h('span', { class: 'klein' }, t)))),
    h('h3', {}, 'Berichten per dag'),
    h('div', { class: 'dagen' }, o.dagen.map(d => h('div', { 'aria-label': new Date(d.dag).toLocaleDateString('nl-NL', { weekday: 'long' }) + ': ' + d.aantal }, h('span', { class: 'klein' }, d.aantal), h('i', { style: 'height:' + (4 + 60 * d.aantal / hoog) + 'px' }), h('span', { class: 'klein' }, new Date(d.dag).toLocaleDateString('nl-NL', { weekday: 'short' }))))),
    o.druk.length ? [h('h3', {}, 'Drukste groepen'), h('div', { class: 'druk' }, o.druk.map(d => h('div', {}, h('i', { style: 'width:' + 100 * d.aantal / druk + '%' }), h('span', { class: 'kap' }, d.naam), h('b', {}, d.aantal))))] : null));
}

function logboek() {
  const vak = h('div', { class: 'stapel', style: 'padding-top:.75rem' });
  const laad = async voor => {
    const r = await doe(get('/log' + (voor ? '?voor=' + voor : '')));
    if (!r) return;
    vak.querySelector('.meer-laden')?.remove();
    if (!voor) vak.replaceChildren(h('p', { class: 'klein' }, r.length ? 'Wat jij en je moderators deden. Na 90 dagen wordt het gewist.' : 'Nog niets gebeurd.'));
    vak.append(...r.map(l => h('div', {}, h('p', {}, h('strong', {}, l.wie), ' ' + l.tekst + (l.extra ? ' (' + l.extra + ')' : '') + '.'), h('p', { class: 'klein' }, moment(l.tijd)))));
    if (r.length === 50) vak.append(h('button', { type: 'button', class: 'knop licht meer-laden', onclick: () => laad(r[49].id) }, 'Meer laden'));
  };
  return h('details', { class: 'kaart', ontoggle: e => { if (e.target.open && !vak.firstChild) laad(); } }, h('summary', {}, 'Logboek'), vak);
}

/* ---------- Nieuwe berichten ophalen ---------- */

async function ververs(k) {
  if (!k.versie || k.dood) return;
  const was = k.info, typte = JSON.stringify(k.typt), plak = onderaan(k), hoogste = Math.max(0, ...k.map.keys()), laagste = Math.min(...k.map.keys());
  const r = await get('/chat/' + k.id + '/nieuw?versie=' + k.versie);
  if (k.dood) return;
  // Een gewijzigd ouder bericht dat nog niet geladen is, zou een gat in de lijst maken.
  if (k.meer) r.berichten = r.berichten.filter(b => b.id >= laagste);
  const vers = r.berichten.filter(b => b.id > hoogste && b.van.id !== S.sessie.ik?.id && !k.map.has(b.id)).length;
  const vastwas = JSON.stringify(k.vast);
  verwerk(k, r);
  tekenberichten(k);
  if (JSON.stringify(was) !== JSON.stringify(k.info) || vastwas !== JSON.stringify(k.vast) || typte !== JSON.stringify(k.typt)) {
    tekenkop(k);
    if (was.schrijven !== k.info.schrijven || was.waarom !== k.info.waarom) tekeninvoer(k);
  }
  if (plak) k.lijst.scrollTop = k.lijst.scrollHeight; else k.nieuw += vers;
  naaronderknop(k); gelezen(k);
}

let laatsteActie = Date.now(), lijstOp = 0;
for (const e of ['pointerdown', 'keydown', 'scroll']) addEventListener(e, () => { laatsteActie = Date.now(); }, { passive: true, capture: true });

/** Snel als je bezig bent, rustiger als je stil bent, en niets als de app dicht is. */
/** Kijkt in het kleine bestandje of er iets veranderd is. Bij twijfel: ja. */
async function veranderd(adres, was) {
  if (!adres) return [true, ''];
  try {
    const r = await fetch(adres + '?t=' + Date.now(), { cache: 'no-store', credentials: 'omit' });
    const v = r.ok ? await r.text() : '';
    return /^\d+\.\d+$/.test(v) ? [v !== was, v] : [true, ''];
  } catch (_) { return [true, '']; }
}

/** Wie meldingen al had toegestaan, krijgt ook vanzelf bericht als de aanmelding is goedgekeurd. */
const wachtmelding = async () => { if (S.sessie?.ik?.toegang === 'wacht' && kanpush() && Notification.permission === 'granted' && !await abonnement()) await pushaan(); };

async function kijkofertoegang() {
  const was = S.sessie.ik?.toegang;
  if (!await doe(sessie())) return;
  if (was !== S.sessie.ik?.toegang) { await doe(haalchats()); if (S.sessie.ik?.toegang === 'ok') location.hash = '/'; teken(); }
}

let volOp = 0, wachtOp = 0;
async function polsslag() {
  const rustig = Date.now() - laatsteActie > 60000;
  if (!document.hidden && S.sessie?.ik?.toegang === 'wacht' && Date.now() - wachtOp > 20000) { if (!wachtOp) wachtmelding().catch(() => {}); wachtOp = Date.now(); await kijkofertoegang().catch(() => {}); }
  if (!document.hidden && navigator.onLine && S.sessie && (!S.sessie.ik || S.sessie.ik.toegang === 'ok')) {
    try {
      const k = S.chat;
      if (k && !k.dood && k.versie) {
        const [ja, v] = await veranderd(k.pulsadres, k.puls);
        // Elke 45 seconden toch een echte controle, en vaker zolang er iemand typt.
        if (!k.dood && (ja || k.typt?.length || Date.now() - (k.volOp || 0) > 45000)) { await ververs(k); k.puls = v; k.volOp = Date.now(); }
      }
      if (S.sessie.ik && schil?.isConnected && Date.now() - lijstOp > (rustig ? 25000 : S.lijstpuls ? 4000 : 9000) && (!S.chat || groot.matches)) {
        lijstOp = Date.now();
        const [ja, v] = await veranderd(S.lijstpuls, S.puls);
        if (ja || Date.now() - volOp > 60000) {
        S.puls = v; volOp = Date.now();
        const was = JSON.stringify([S.chats, S.beheer]);
        await haalchats();
        if (was !== JSON.stringify([S.chats, S.beheer])) { tekenlijst(); links.querySelector('.nav')?.replaceWith(nav()); }
        }
      }
    } catch (e) {
      // Verbannen, uitgelogd of chat verwijderd: scherm opnieuw opbouwen.
      if ([401, 403, 404].includes(e.status)) { sluitchat(); await sessie().catch(() => {}); await haalchats().catch(() => {}); ga('/'); }
    }
  }
  setTimeout(polsslag, S.chat ? (rustig ? 8000 : 2500) : 5000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { lijstOp = volOp = 0; laatsteActie = Date.now(); if (S.chat) ververs(S.chat).catch(() => {}); } });

/* ---------- Navigatie ---------- */

async function teken() {
  const [, deel = '', arg] = location.hash.slice(1).split('/');
  const s = S.sessie;
  document.querySelectorAll('dialog').forEach(d => d.close());

  if (deel === 'uitnodiging') {
    if (!s.ik) try { localStorage.setItem('pcb-uitnodiging', arg || ''); } catch (_) {}
    history.replaceState(null, '', s.ik ? '#/' : mobiel && !alsapp() ? '#/welkom' : '#/aanmelden');
    return teken();
  }
  if (deel === 'installeren') return welkomscherm(deel);
  if (!s.ik || s.ik.toegang !== 'ok') {
    if (deel === 'chat' && !s.ik && S.chats.some(c => c.id === +arg)) {
      maakschil();
      schil.classList.add('chat-open');
      links.replaceChildren(h('header', { class: 'kop' }, h('h1', { class: 'vul kap' }, s.naam)), h('div', { class: 'paneel' }, S.chats.map(chatregel), h('div', { class: 'inhoud' }, h('button', { type: 'button', class: 'knop', onclick: () => ga('/welkom') }, 'Word lid'))));
      return openchat(+arg);
    }
    return welkomscherm(deel);
  }

  maakschil();
  const chat = deel === 'chat' && +arg;
  const tab = ['leden', 'beheer', 'ik'].includes(deel) && (deel !== 'beheer' || s.ik.staf) ? deel : 'chats';
  schil.classList.toggle('chat-open', !!chat);
  if (chat) {
    openchat(chat);
    if (S.tab === 'chats' || !links.firstChild) { S.tab = 'chats'; tekenlijst(); }
    return;
  }
  if (!groot.matches || !rechts.firstChild) leegrechts();
  S.tab = tab;
  try { S.map = deel === 'map' ? decodeURIComponent(arg || '') : ''; } catch (_) { S.map = ''; }
  if (tab === 'leden') tekenleden();
  else if (tab === 'beheer') tekenbeheer();
  else if (tab === 'ik') tekenik();
  else { tekenlijst(); lijstOp = 0; if (s.ik.uitleg) uitleg(); }
}
addEventListener('hashchange', teken);

const vraagopslag = () => navigator.storage?.persist?.().catch(() => {});

async function start() {
  try {
    await sessie();
    if (!S.sessie.ik || S.sessie.ik.toegang === 'ok') await haalchats();
  } catch (e) {
    wortel.replaceChildren(h('main', { class: 'welkom' }, h('div', { class: 'kaart' }, h('h2', {}, 'Geen verbinding'), h('p', {}, 'Controleer je internet en probeer het opnieuw.'), h('button', { type: 'button', class: 'knop', onclick: () => location.reload() }, 'Opnieuw proberen'))));
    return;
  }
  await teken();
  polsslag();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(C.app + '?pp=sw', { scope: C.app }).catch(() => {});
    navigator.serviceWorker.addEventListener('message', e => { if (e.data?.open) ga(e.data.open); if (e.data?.melding) popup(e.data.melding); });
    // Een abonnement kan zijn vernieuwd of bij een vorig account horen.
    if (S.sessie.ik?.toegang === 'ok') abonnement().then(a => a && Notification.permission === 'granted' && post('/push', { endpoint: a.endpoint })).catch(() => {});
  }
}
start();
})();
