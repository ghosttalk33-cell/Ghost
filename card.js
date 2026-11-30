// Ghost: plaatjes (1080×1080) maken voor berichten: deal, weetje, peptide van de week, prijsdaling.
// Werkt zonder ingewikkelde installatie (ook in Termux): resvg (WebAssembly) en het lettertype DejaVu Sans.
// Ontbreken die pakketten (nog), dan geeft render() null en gaan berichten gewoon zonder plaatje.

const fs = require('fs');

let ready = null, Resvg = null, fonts = null, failedAt = 0;
async function init() {
  if (ready === true) return true;
  // Nog niet geïnstalleerd? Na een minuut opnieuw proberen (server.js installeert het op de achtergrond).
  if (ready === false && Date.now() - failedAt < 60e3) return false;
  try {
    const m = require('@resvg/resvg-wasm');
    await m.initWasm(fs.readFileSync(require.resolve('@resvg/resvg-wasm/index_bg.wasm')));
    Resvg = m.Resvg;
    fonts = ['DejaVuSans.ttf', 'DejaVuSans-Bold.ttf'].map(f => fs.readFileSync(require.resolve('dejavu-fonts-ttf/ttf/' + f)));
    ready = true;
  } catch { ready = false; failedAt = Date.now(); }
  return ready;
}

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Emoji kan het lettertype niet tekenen: weglaten.
const clean = s => String(s ?? '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();

// Tekst over regels verdelen (ongeveer: DejaVu Sans is ~0,58 × lettergrootte breed per teken).
function wrap(text, size, width, maxLines, bold) {
  const per = Math.max(4, Math.floor(width / (size * (bold ? 0.63 : 0.58))));
  const words = clean(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if (!cur) cur = w;
    else if ((cur + ' ' + w).length <= per) cur += ' ' + w;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '') + ' …'; }
  return lines;
}
const textLines = (lines, x, y, size, lh, attrs) =>
  lines.map((l, i) => `<text x="${x}" y="${y + i * lh}" font-size="${size}" ${attrs}>${esc(l)}</text>`).join('');

// Lettergrootte zo kiezen dat een titel op maximaal 2 regels past.
function fitTitle(title, width) {
  for (const size of [104, 92, 80, 70, 62, 54]) { const l = wrap(title, size, width, 9, true); if (l.length <= 2) return { size, lines: l }; }
  return { size: 54, lines: wrap(title, 54, width, 2, true) };
}

const THEMES = {
  deal: { label: 'DEAL', a: '#071a33', b: '#0b4f86', acc: '#22d3ee' },
  tip: { label: 'WIST JE DAT', a: '#140b33', b: '#4b2a8c', acc: '#c4b5fd' },
  spotlight: { label: 'PEPTIDE VAN DE WEEK', a: '#1f1406', b: '#8a5a0b', acc: '#fcd34d' },
  drop: { label: 'PRIJSDALING', a: '#06221a', b: '#0d7a55', acc: '#6ee7b7' },
};

function svg(kind, d) {
  const t = THEMES[kind] || THEMES.deal;
  const W = 1080, X = 90, TW = W - 2 * X;
  let y = 290, body = '';
  const title = fitTitle(d.title || '', TW);
  body += textLines(title.lines, X, y, title.size, title.size * 1.12, 'font-weight="bold" fill="#ffffff"');
  y += (title.lines.length - 1) * title.size * 1.12 + 70;
  if (d.subtitle) { body += textLines(wrap(d.subtitle, 44, TW, 2), X, y, 44, 56, `fill="${t.acc}"`); y += 56 * Math.min(2, wrap(d.subtitle, 44, TW, 2).length) + 40; }
  if (d.oldPrice) {
    body += `<text x="${X}" y="${y + 70}" font-size="64" fill="#ffffff" fill-opacity="0.55">${esc(d.oldPrice)}</text>`;
    const w = clean(d.oldPrice).length * 64 * 0.58;
    body += `<line x1="${X - 6}" y1="${y + 48}" x2="${X + w + 6}" y2="${y + 48}" stroke="#ff6b6b" stroke-width="7"/>`;
    y += 110;
  }
  if (d.price) {
    body += `<text x="${X}" y="${y + 150}" font-size="170" font-weight="bold" fill="#ffffff">${esc(d.price)}</text>`;
    if (d.badge) body += `<rect x="${W - X - 230}" y="${y + 30}" width="230" height="110" rx="55" fill="${t.acc}"/><text x="${W - X - 115}" y="${y + 105}" font-size="62" font-weight="bold" fill="${t.a}" text-anchor="middle">${esc(d.badge)}</text>`;
    y += 200;
    if (d.perMg) { body += `<text x="${X}" y="${y + 40}" font-size="52" fill="${t.acc}">${esc(d.perMg)}</text>`; y += 90; }
  }
  if (d.text) {
    const room = Math.max(2, Math.floor((900 - y) / 58));
    body += textLines(wrap(d.text, 44, TW, Math.min(room, 9)), X, y + 20, 44, 58, 'fill="#ffffff" fill-opacity="0.92"');
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.a}"/><stop offset="1" stop-color="${t.b}"/></linearGradient>
  </defs>
  <rect width="${W}" height="${W}" fill="url(#g)"/>
  <circle cx="${W - 60}" cy="80" r="260" fill="${t.acc}" fill-opacity="0.08"/>
  <circle cx="60" cy="${W - 40}" r="200" fill="#ffffff" fill-opacity="0.05"/>
  <rect x="${X}" y="92" width="${clean(t.label).length * 29 + 60}" height="68" rx="34" fill="${t.acc}"/>
  <text x="${X + 28}" y="139" font-size="38" font-weight="bold" fill="${t.a}" letter-spacing="2">${esc(t.label)}</text>
  ${body}
  <rect x="0" y="${W - 130}" width="${W}" height="130" fill="#000000" fill-opacity="0.28"/>
  <text x="${X}" y="${W - 52}" font-size="46" font-weight="bold" fill="#ffffff">${esc(clean(d.footer || ''))}</text>
  <text x="${W - X}" y="${W - 52}" font-size="30" fill="#ffffff" fill-opacity="0.6" text-anchor="end">${esc(clean(d.note || 'Research use only'))}</text>
</svg>`;
}

// kind: deal | tip | spotlight | drop · data: { title, subtitle, price, oldPrice, badge, perMg, text, footer, note }
async function render(kind, data) {
  if (!(await init())) return null;
  try {
    return new Resvg(svg(kind, data), { fitTo: { mode: 'width', value: 1080 }, font: { fontBuffers: fonts, loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' } }).render().asPng();
  } catch { return null; }
}

module.exports = { render, available: init, _svg: svg };
