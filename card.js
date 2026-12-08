// Ghost: professionele plaatjes (1080×1080) voor berichten: deal, weetje, peptide van de week, prijsdaling.
// Met de echte productfoto (vial) van de shop als die er is; de achtergrond loopt over in de kleur van de foto.
// Werkt zonder ingewikkelde installatie (ook in Termux): resvg (WebAssembly), WebP-decoder (WebAssembly) en pngjs.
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
    const mont = w => require.resolve(`@expo-google-fonts/montserrat/${w}/Montserrat_${w}.ttf`);
    fonts = [mont('500Medium'), mont('600SemiBold'), mont('800ExtraBold'),
      require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'), require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf')].map(f => fs.readFileSync(f));
    ready = true;
  } catch { ready = false; failedAt = Date.now(); }
  return ready;
}

// ---------- Foto's: WebP/PNG inlezen, randkleur bepalen ----------
// Geeft { buf, mime, bg: '#rrggbb' } of null.
function toPng(buf) {
  try {
    const { PNG } = require('pngjs');
    let img;
    if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') {
      const d = require('@cwasm/webp').decode(buf);
      img = { width: d.width, height: d.height, data: Buffer.from(d.data.buffer, d.data.byteOffset, d.data.byteLength) };
    } else if (buf.slice(1, 4).toString() === 'PNG') {
      img = PNG.sync.read(buf);
    } else return { buf, mime: 'image/jpeg', bg: '#0b1626' }; // JPEG: zonder randkleur
    // Randkleur: gemiddelde van de buitenste pixels (links, rechts en boven).
    let r = 0, g = 0, b = 0, n = 0;
    const px = (x, y) => { const i = (y * img.width + x) * 4; r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++; };
    for (let y = 0; y < img.height; y += 4) for (let x = 0; x < 6; x++) { px(x, y); px(img.width - 1 - x, y); }
    for (let x = 0; x < img.width; x += 4) for (let y = 0; y < 6; y++) px(x, y);
    const hex = v => Math.round(v / n).toString(16).padStart(2, '0');
    const png = new PNG({ width: img.width, height: img.height });
    png.data = img.data;
    return { buf: PNG.sync.write(png), mime: 'image/png', bg: `#${hex(r)}${hex(g)}${hex(b)}`, w: img.width, h: img.height };
  } catch { return null; }
}

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Emoji kan het lettertype niet tekenen: weglaten.
const clean = s => String(s ?? '').replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '').replace(/\s+/g, ' ').trim();

// Tekst over regels verdelen. Montserrat is ~0,6 (normaal) tot ~0,68 (extra vet) × lettergrootte breed per teken.
function wrap(text, size, width, maxLines, k = 0.6) {
  const per = Math.max(4, Math.floor(width / (size * k)));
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
const tspans = (lines, x, y, size, lh, attrs) => lines.map((l, i) => `<text x="${x}" y="${(y + i * lh).toFixed(0)}" font-size="${size}" ${attrs}>${esc(l)}</text>`).join('');
function fit(text, width, sizes, maxLines, k) {
  for (const s of sizes) { const l = wrap(text, s, width, 99, k); if (l.length <= maxLines) return { size: s, lines: l }; }
  const s = sizes[sizes.length - 1];
  return { size: s, lines: wrap(text, s, width, maxLines, k) };
}

const THEMES = {
  deal: { label: 'DEAL', acc: '#38bdf8', bg: '#0b1626' },
  tip: { label: 'WIST JE DAT?', acc: '#a78bfa', bg: '#140f2e' },
  spotlight: { label: 'PEPTIDE VAN DE WEEK', acc: '#fbbf24', bg: '#1a1406' },
  drop: { label: 'PRIJSDALING', acc: '#34d399', bg: '#06201a' },
  new: { label: 'NIEUW', acc: '#f472b6', bg: '#22081a' },
  restock: { label: 'WEER OP VOORRAAD', acc: '#2dd4bf', bg: '#062220' },
  promo: { label: 'ACTIE', acc: '#fb923c', bg: '#241005' },
  invite: { label: 'WEDSTRIJD', acc: '#facc15', bg: '#1a1404' },
};
const shade = (hex, f) => '#' + hex.slice(1).match(/../g).map(c => Math.max(0, Math.min(255, Math.round(parseInt(c, 16) * f + (f > 1 ? 8 : 0)))).toString(16).padStart(2, '0')).join('');

function svg(kind, d) {
  const t = THEMES[kind] || THEMES.deal;
  const W = 1080, X = 72;
  const photo = d.photo || null;
  const bg = photo ? photo.bg : t.bg;
  const TW = photo ? 500 : W - 2 * X; // tekstbreedte: smal naast de foto
  const F = 'font-family="Montserrat, DejaVu Sans"';
  let body = '', y;

  // Merk en label
  const brand = clean(d.brand || '').toUpperCase();
  body += `<text x="${X}" y="112" font-size="30" font-weight="800" letter-spacing="6" fill="#ffffff" fill-opacity="0.92" ${F}>${esc(brand)}</text>`;
  const lw = clean(t.label).length * 19 + 48;
  body += `<rect x="${X}" y="142" width="${lw}" height="52" rx="26" fill="${t.acc}"/>`;
  body += `<text x="${X + 24}" y="177" font-size="26" font-weight="800" letter-spacing="3" fill="${shade(bg, 0.6)}" ${F}>${esc(t.label)}</text>`;
  y = 300;

  if (kind === 'tip') {
    const ti = fit(d.title, TW, [92, 80, 70, 60], 2, 0.68);
    body += tspans(ti.lines, X, y, ti.size, ti.size * 1.08, `font-weight="800" fill="#ffffff" ${F}`);
    y += (ti.lines.length - 1) * ti.size * 1.08 + 70;
    body += `<rect x="${X}" y="${y - 34}" width="80" height="6" rx="3" fill="${t.acc}"/>`;
    const tx = fit(d.text, TW, [36, 33, 30, 28], Math.floor((900 - y) / 46), 0.56);
    body += tspans(tx.lines, X, y + 30, tx.size, tx.size * 1.42, `font-weight="500" fill="#ffffff" fill-opacity="0.9" ${F}`);
  } else {
    const ti = fit(d.title, TW, [96, 84, 74, 64, 56], 3, 0.68);
    body += tspans(ti.lines, X, y, ti.size, ti.size * 1.06, `font-weight="800" fill="#ffffff" ${F}`);
    y += (ti.lines.length - 1) * ti.size * 1.06 + 64;
    if (d.subtitle) {
      const st = wrap(d.subtitle, 36, TW - 30, 3, 0.58);
      body += tspans(st, X, y, 36, 46, `font-weight="600" fill="${t.acc}" ${F}`);
      y += 46 * st.length + 40;
    } else y += 20;
    const priceY = Math.max(y + 140, 660);
    if (d.oldPrice) {
      body += `<text x="${X}" y="${priceY - 140}" font-size="50" font-weight="600" fill="#ffffff" fill-opacity="0.5" ${F}>${esc(d.oldPrice)}</text>`;
      const w = clean(d.oldPrice).length * 50 * 0.6;
      body += `<line x1="${X - 4}" y1="${priceY - 157}" x2="${X + w + 4}" y2="${priceY - 157}" stroke="#f87171" stroke-width="6" stroke-linecap="round"/>`;
      // Kortingslabel naast de oude prijs (niet over de foto)
      if (d.badge) { const bx = X + w + 28; body += `<rect x="${bx}" y="${priceY - 196}" width="150" height="64" rx="32" fill="${t.acc}"/><text x="${bx + 75}" y="${priceY - 152}" font-size="34" font-weight="800" fill="${shade(bg, 0.6)}" text-anchor="middle" ${F}>${esc(d.badge)}</text>`; }
    } else if (d.from) body += `<text x="${X}" y="${priceY - 118}" font-size="28" font-weight="600" fill="#ffffff" fill-opacity="0.65" letter-spacing="3" ${F}>${esc(d.from.toUpperCase())}</text>`;
    if (d.price) {
      // Zo groot mogelijk, maar binnen de tekstkolom (niet tegen de foto aan)
      const ps = Math.min(132, Math.floor((photo ? 470 : TW) / (clean(d.price).length * 0.66)));
      body += `<text x="${X - 4}" y="${priceY}" font-size="${ps}" font-weight="800" fill="#ffffff" ${F}>${esc(d.price)}</text>`;
      if (d.badge && !d.oldPrice) {
        const bx = X + clean(d.price).length * ps * 0.66 + 18;
        body += `<rect x="${bx}" y="${priceY - 82}" width="168" height="72" rx="36" fill="${t.acc}"/><text x="${bx + 84}" y="${priceY - 33}" font-size="38" font-weight="800" fill="${shade(bg, 0.6)}" text-anchor="middle" ${F}>${esc(d.badge)}</text>`;
      }
      if (d.perMg) body += `<text x="${X}" y="${priceY + 62}" font-size="36" font-weight="600" fill="${t.acc}" ${F}>${esc(d.perMg)}</text>`;
    }
  }

  // Onderbalk
  const usps = (d.usps || ['COA van jouw batch', 'Discreet verzonden', 'Research use only']).map(clean).filter(Boolean);
  const foot = `<rect x="0" y="${W - 118}" width="${W}" height="118" fill="${shade(bg, 0.55)}" fill-opacity="0.94"/>
  <rect x="0" y="${W - 118}" width="${W}" height="3" fill="${t.acc}" fill-opacity="0.85"/>
  <text x="${X}" y="${W - 48}" font-size="40" font-weight="800" fill="#ffffff" ${F}>${esc(clean(d.footer || ''))}</text>
  <text x="${W - X}" y="${W - 66}" font-size="22" font-weight="600" fill="#ffffff" fill-opacity="0.7" text-anchor="end" ${F}>${esc(usps.slice(0, 2).join('  ·  '))}</text>
  <text x="${W - X}" y="${W - 34}" font-size="22" font-weight="600" fill="#ffffff" fill-opacity="0.7" text-anchor="end" ${F}>${esc(usps.slice(2).join('  ·  '))}</text>`;

  // Foto rechts, naadloos in de achtergrond overlopend
  let pic = '';
  if (photo) {
    // Brede foto (bijv. een sfeerfoto met meerdere vials): rechts uitlijnen en verder naar rechts, zodat de tekst vrij blijft.
    const wide = photo.w && photo.h && photo.w / photo.h > 1.2;
    const S = 880, px = W - S + (wide ? 300 : 170), py = (W - 118 - S) / 2 + 20;
    pic = `<image href="data:${photo.mime};base64,${photo.buf.toString('base64')}" x="${px}" y="${py}" width="${S}" height="${S}" preserveAspectRatio="${wide ? 'xMinYMid' : 'xMidYMid'} slice"/>
    <rect x="${px - 2}" y="0" width="320" height="${W}" fill="url(#fadeL)"/>
    <rect x="0" y="${py + S - 160}" width="${W}" height="${W - (py + S - 160)}" fill="url(#fadeB)"/>
    <rect x="0" y="0" width="${W}" height="${Math.max(0, py) + 120}" fill="url(#fadeT)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">
  <defs>
    <radialGradient id="glow" cx="0.72" cy="0.42" r="0.6"><stop offset="0" stop-color="${shade(bg, 1.9)}"/><stop offset="1" stop-color="${bg}"/></radialGradient>
    <linearGradient id="fadeL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></linearGradient>
    <linearGradient id="fadeB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}" stop-opacity="0"/><stop offset="1" stop-color="${bg}"/></linearGradient>
    <linearGradient id="fadeT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></linearGradient>
    <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${bg}" stop-opacity="0.85"/><stop offset="0.55" stop-color="${bg}" stop-opacity="0"/></linearGradient>
  </defs>
  <rect width="${W}" height="${W}" fill="${photo ? bg : 'url(#glow)'}"/>
  ${pic}
  ${photo ? `<rect x="0" y="0" width="${W}" height="${W}" fill="url(#shade)"/>` : `<circle cx="${W - 120}" cy="140" r="300" fill="${t.acc}" fill-opacity="0.07"/>`}
  ${body}
  ${foot}
</svg>`;
}

// ---------- Story (9:16, 1080×1920) voor Instagram en TikTok ----------
// Grote foto boven, tekst eronder, onderaan de oproep naar de groep. Bovenin en onderin ruimte voor de knoppen van de app.
function svgStory(kind, d) {
  const t = THEMES[kind] || THEMES.deal;
  const W = 1080, H = 1920, X = 90, TW = W - 2 * X;
  const photo = d.photo || null;
  const bg = photo ? photo.bg : t.bg;
  const F = 'font-family="Montserrat, DejaVu Sans"';
  let body = '';
  const brand = clean(d.brand || '').toUpperCase();
  body += `<text x="${W / 2}" y="250" font-size="34" font-weight="800" letter-spacing="8" fill="#ffffff" fill-opacity="0.9" text-anchor="middle" ${F}>${esc(brand)}</text>`;
  const lw = clean(t.label).length * 21 + 56;
  body += `<rect x="${(W - lw) / 2}" y="280" width="${lw}" height="60" rx="30" fill="${t.acc}"/>`;
  body += `<text x="${W / 2}" y="321" font-size="30" font-weight="800" letter-spacing="3" fill="${shade(bg, 0.6)}" text-anchor="middle" ${F}>${esc(t.label)}</text>`;
  let y = photo ? 1150 : 620;
  if (kind === 'tip') {
    const ti = fit(d.title, TW, [110, 96, 84], 2, 0.68);
    body += tspans(ti.lines, W / 2, y, ti.size, ti.size * 1.06, `font-weight="800" fill="#ffffff" text-anchor="middle" ${F}`);
    y += (ti.lines.length - 1) * ti.size * 1.06 + 80;
    const tx = fit(d.text, TW, [40, 36, 32], 7, 0.56);
    body += tspans(tx.lines, W / 2, y, tx.size, tx.size * 1.4, `font-weight="500" fill="#ffffff" fill-opacity="0.9" text-anchor="middle" ${F}`);
  } else {
    const ti = fit(d.title, TW, [120, 104, 90, 78, 68], 2, 0.68);
    body += tspans(ti.lines, W / 2, y, ti.size, ti.size * 1.05, `font-weight="800" fill="#ffffff" text-anchor="middle" ${F}`);
    y += (ti.lines.length - 1) * ti.size * 1.05 + 70;
    if (d.subtitle) { body += `<text x="${W / 2}" y="${y}" font-size="42" font-weight="600" fill="${t.acc}" text-anchor="middle" ${F}>${esc(clean(d.subtitle))}</text>`; y += 100; } else y += 50;
    if (d.oldPrice) {
      // Oude prijs doorgestreept, met het kortingslabel ernaast
      const w = clean(d.oldPrice).length * 56 * 0.6, x0 = W / 2 - (w + (d.badge ? 190 : 0)) / 2;
      body += `<text x="${x0}" y="${y - 10}" font-size="56" font-weight="600" fill="#ffffff" fill-opacity="0.5" ${F}>${esc(d.oldPrice)}</text><line x1="${x0 - 4}" y1="${y - 28}" x2="${x0 + w + 4}" y2="${y - 28}" stroke="#f87171" stroke-width="6" stroke-linecap="round"/>`;
      if (d.badge) body += `<rect x="${x0 + w + 30}" y="${y - 64}" width="160" height="66" rx="33" fill="${t.acc}"/><text x="${x0 + w + 110}" y="${y - 19}" font-size="36" font-weight="800" fill="${shade(bg, 0.6)}" text-anchor="middle" ${F}>${esc(d.badge)}</text>`;
      y += 60;
    }
    else if (d.from) { body += `<text x="${W / 2}" y="${y - 20}" font-size="32" font-weight="600" fill="#ffffff" fill-opacity="0.65" letter-spacing="4" text-anchor="middle" ${F}>${esc(d.from.toUpperCase())}</text>`; y += 20; }
    // Prijs zo groot als past, zonder de knop onderaan te raken
    if (d.price) { const room = (H - 380) - y - (d.perMg ? 66 + 10 : 0); const ps = Math.max(70, Math.min(140, Math.floor(TW / (clean(d.price).length * 0.66)), Math.floor(room / 0.75))); body += `<text x="${W / 2}" y="${y + ps * 0.75}" font-size="${ps}" font-weight="800" fill="#ffffff" text-anchor="middle" ${F}>${esc(d.price)}</text>`; y += ps * 0.75 + 66; }
    if (d.perMg) body += `<text x="${W / 2}" y="${y}" font-size="42" font-weight="600" fill="${t.acc}" text-anchor="middle" ${F}>${esc(d.perMg)}</text>`;
  }
  // Oproep onderaan (boven de antwoordbalk van Instagram)
  const cta = clean(d.cta || '');
  const foot = `<rect x="${X}" y="${H - 340}" width="${TW}" height="120" rx="60" fill="${t.acc}"/>
  <text x="${W / 2}" y="${H - 264}" font-size="44" font-weight="800" fill="${shade(bg, 0.55)}" text-anchor="middle" ${F}>${esc(cta || clean(d.footer || ''))}</text>
  <text x="${W / 2}" y="${H - 165}" font-size="34" font-weight="700" fill="#ffffff" fill-opacity="0.85" text-anchor="middle" ${F}>${esc(cta ? clean(d.footer || '') : '')}</text>`;
  let pic = '';
  if (photo) {
    const S = 720, px = (W - S) / 2, py = 360;
    pic = `<image href="data:${photo.mime};base64,${photo.buf.toString('base64')}" x="${px}" y="${py}" width="${S}" height="${S}" preserveAspectRatio="xMidYMid slice"/>
    <rect x="0" y="${py + S - 220}" width="${W}" height="240" fill="url(#fadeB)"/>
    <rect x="0" y="${py - 10}" width="${W}" height="140" fill="url(#fadeT)"/>
    <rect x="${px - 2}" y="${py}" width="140" height="${S}" fill="url(#fadeL)"/>
    <rect x="${px + S - 138}" y="${py}" width="140" height="${S}" fill="url(#fadeR)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <radialGradient id="glow" cx="0.5" cy="0.35" r="0.7"><stop offset="0" stop-color="${shade(bg, 1.9)}"/><stop offset="1" stop-color="${bg}"/></radialGradient>
    <linearGradient id="fadeB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}" stop-opacity="0"/><stop offset="1" stop-color="${bg}"/></linearGradient>
    <linearGradient id="fadeT" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></linearGradient>
    <linearGradient id="fadeL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg}" stop-opacity="0"/></linearGradient>
    <linearGradient id="fadeR" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${bg}" stop-opacity="0"/><stop offset="1" stop-color="${bg}"/></linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${photo ? bg : 'url(#glow)'}"/>
  ${photo ? '' : `<circle cx="${W / 2}" cy="700" r="420" fill="${t.acc}" fill-opacity="0.07"/>`}
  ${pic}
  ${body}
  ${foot}
</svg>`;
}

// SVG → PNG. De wasm-objecten meteen zelf vrijgeven: laat je dat aan de garbage collector over, dan kan die
// midden in een volgend plaatje opruimen en crasht Ghost ("recursive use of an object … unsafe aliasing").
function toPngBuffer(svgText) {
  const r = new Resvg(svgText, { fitTo: { mode: 'width', value: 1080 }, font: { fontBuffers: fonts, loadSystemFonts: false, defaultFontFamily: 'Montserrat' } });
  let img;
  try { img = r.render(); return img.asPng(); }
  finally { try { img && img.free(); } catch {} try { r.free(); } catch {} }
}

// kind: deal | tip | spotlight | drop
// data: { title, subtitle, price, oldPrice, badge, perMg, from, text, footer, brand, usps, image: Buffer (PNG/WebP/JPEG) }
async function render(kind, data, format) {
  if (!(await init())) return null;
  try {
    const photo = data.image ? toPng(data.image) : null;
    const make = format === 'story' ? svgStory : svg;
    return toPngBuffer(make(kind, { ...data, photo }));
  } catch { return null; }
}

// ---------- Slotbeeld voor de video (9:16): oproep om lid te worden van de groep ----------
// d: { group: 't.me/peptidepraat', name: 'PEPTIDEPRAAT.NL', members: 490, acc: '#38bdf8', bg: '#0b1626', shop: 'nlpeptideshop.nl' }
function svgEnd(d) {
  const W = 1080, H = 1920, acc = d.acc || '#38bdf8', bg = d.bg || '#0b1626';
  const F = 'font-family="Montserrat, DejaVu Sans"';
  const name = clean(d.name || 'Peptide community').toUpperCase();
  const ns = fit(name, W - 180, [84, 72, 62, 54], 2, 0.7);
  const group = clean(d.group || '');
  const gs = Math.min(64, Math.floor((W - 260) / (group.length * 0.62 || 1)));
  const lines = ['Dagelijks deals en nieuws', 'Uitleg over peptides', 'Maandelijkse wedstrijd'];
  let y = 1010;
  const usps = lines.map(l => { const r = `<circle cx="250" cy="${y - 14}" r="12" fill="${acc}"/><text x="290" y="${y}" font-size="42" font-weight="600" fill="#ffffff" fill-opacity="0.9" ${F}>${esc(l)}</text>`; y += 82; return r; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs><radialGradient id="g" cx="0.5" cy="0.38" r="0.75"><stop offset="0" stop-color="${shade(bg, 2.2)}"/><stop offset="1" stop-color="${bg}"/></radialGradient></defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <circle cx="${W / 2}" cy="520" r="190" fill="${acc}" fill-opacity="0.12"/>
  <circle cx="${W / 2}" cy="520" r="130" fill="${acc}"/>
  <path d="M ${W / 2 + 62} ${520 - 58} L ${W / 2 - 72} ${520 + 2} L ${W / 2 - 8} ${520 + 20} L ${W / 2 + 22} ${520 + 70} Z" fill="${shade(bg, 0.6)}"/>
  <text x="${W / 2}" y="270" font-size="34" font-weight="800" letter-spacing="8" fill="#ffffff" fill-opacity="0.75" text-anchor="middle" ${F}>JOIN DE GROEP</text>
  ${tspans(ns.lines, W / 2, 800, ns.size, ns.size * 1.08, `font-weight="800" fill="#ffffff" text-anchor="middle" ${F}`)}
  ${d.members ? `<text x="${W / 2}" y="${800 + (ns.lines.length - 1) * ns.size * 1.08 + 80}" font-size="40" font-weight="600" fill="${acc}" text-anchor="middle" ${F}>${esc(d.members)}+ leden</text>` : ''}
  ${usps}
  <rect x="90" y="${H - 560}" width="${W - 180}" height="150" rx="75" fill="${acc}"/>
  <text x="${W / 2}" y="${H - 485 + gs * 0.36}" font-size="${gs}" font-weight="800" fill="${shade(bg, 0.55)}" text-anchor="middle" ${F}>${esc(group)}</text>
  ${d.shop ? `<text x="${W / 2}" y="${H - 300}" font-size="36" font-weight="700" fill="#ffffff" fill-opacity="0.7" text-anchor="middle" ${F}>${esc(clean(d.shop))}</text>` : ''}
  <text x="${W / 2}" y="${H - 240}" font-size="26" font-weight="500" fill="#ffffff" fill-opacity="0.45" text-anchor="middle" ${F}>Research use only · geen medisch advies</text>
</svg>`;
}
async function renderEnd(d) {
  if (!(await init())) return null;
  try { return toPngBuffer(svgEnd(d)); }
  catch { return null; }
}

module.exports = { render, renderEnd, theme: k => THEMES[k] || THEMES.deal, available: init, _svg: svg, _toPng: toPng };
