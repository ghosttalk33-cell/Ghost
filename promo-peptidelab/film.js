// Peptide Lab / Peptide Source Factory promo. Pure function of time. 100 bpm, 32 beats (19.2 s).
// Assets are crops of the business's own WhatsApp profile (logo, kits photos). No prices, no health claims.
import * as M from './lib/motion.js';
const { W, H, FORMAT, E, TAU, prog, lerp, clamp, springU, SPRING, wobble, font, text, rrect, cover, fitSize, hash01 } = M;

const P = FORMAT.portrait, S = FORMAT.safe;
const C = { navy: '#071a3a', navy2: '#0b2a5b', blue: '#1e6fd9', blueHi: '#4aa3ff', white: '#ffffff', mute: '#a9bbd6', green: '#25d366' };
const D = 'Display', UI = 'UI';

function bg(ctx, u, amt = 1) {
  ctx.fillStyle = C.navy; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.7);
  g.addColorStop(0, `rgba(30,111,217,${0.35 * amt})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // faint hex grid, echoing the logo
  ctx.save(); ctx.strokeStyle = 'rgba(74,163,255,0.07)'; ctx.lineWidth = 2;
  const r = 70, hh = r * Math.sqrt(3);
  for (let y = -hh, row = 0; y < H + hh; y += hh / 2, row++) for (let x = (row % 2) * r * 1.5 - r * 3 + ((u * 6) % (r * 3)); x < W + r * 3; x += r * 3) {
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}
function rows(ctx, list, x, y, size, lh, appear, align = 'center', track = 2) {
  list.forEach(([str, col], i) => {
    const k = appear(i); if (k <= 0) return;
    ctx.save(); ctx.beginPath(); ctx.rect(0, y + i * lh - size, W, size * 1.2); ctx.clip();
    text(ctx, str, x, y + i * lh + (1 - clamp(k)) * size * 1.1, font(size, 700, D), col, align, track);
    ctx.restore();
  });
}
function chip(ctx, label, cx, cy, size, { fill, ink, stroke, k = 1 }) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.font = font(size, 700, UI); ctx.letterSpacing = '3px';
  const w = ctx.measureText(label).width + size * 1.6, h = size * 2;
  rrect(ctx, -w / 2, -h / 2, w, h, h / 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 4; ctx.stroke(); }
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 3);
  ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = '0px'; ctx.restore();
}
function photo(ctx, img, x, y, w, h, opt = {}) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  rrect(ctx, x, y, w, h, 28); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
  cover(ctx, img, x, y, w, h, { radius: 28, ...opt });
  rrect(ctx, x, y, w, h, 28); ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 3; ctx.stroke();
}
function logo(ctx, IMG, cx, cy, size, k) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); const q = 0.05 * wobble(k < 1 ? 0 : 0, 2, 4); ctx.scale(k, k);
  ctx.shadowColor = 'rgba(74,163,255,0.6)'; ctx.shadowBlur = 80;
  ctx.beginPath(); ctx.arc(0, 0, size / 2, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.shadowColor = 'transparent';
  logoVec(ctx, size);
  ctx.restore();
}

// Peptide Lab logo redrawn as vectors (from the brand's profile picture) so it stays sharp at any size.
function logoVec(ctx, size) {
  const s = size / 860; ctx.save(); ctx.scale(s, s); ctx.translate(-490, -520);
  const B = '#1f6fc0', N = '#123a8c';
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(490, 520, 405, 0, Math.PI * 2); ctx.strokeStyle = B; ctx.lineWidth = 9; ctx.stroke();
  ctx.beginPath(); [[490, 240], [655, 330], [655, 515], [490, 610], [328, 515], [328, 330]].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath(); ctx.lineWidth = 24; ctx.stroke();
  // molecule chain
  ctx.lineWidth = 7;
  const L = (a, b) => { ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); };
  L([237, 432], [740, 432]);
  L([405, 432], [437, 375]); L([405, 432], [437, 485]); L([405, 432], [385, 382]); L([405, 432], [385, 462]);
  L([437, 375], [463, 402]); L([490, 432], [533, 485]); L([533, 485], [573, 432]); L([573, 432], [605, 472]); L([537, 380], [515, 405]);
  const open = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke(); };
  const dot = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = B; ctx.fill(); };
  [237, 322, 405, 490, 573, 657, 740].forEach((x) => open(x, 432, 16));
  [[437, 375], [437, 485], [537, 380], [533, 485], [605, 472]].forEach(([x, y]) => open(x, y, 13));
  [[385, 382], [385, 462], [463, 402], [515, 405]].forEach(([x, y]) => dot(x, y, 8));
  ctx.textAlign = 'center'; ctx.fillStyle = N;
  ctx.font = '800 100px UI'; ctx.letterSpacing = '1px'; ctx.fillText('PEPTIDE LAB', 490, 737);
  ctx.font = '500 54px UI'; ctx.letterSpacing = '5px'; ctx.fillText('99% Purity', 490, 812); ctx.letterSpacing = '0px';
  ctx.restore();
}

// ---------------------------------------------------------------- scenes (local beats)
function sIntro(ctx, u, IMG) {
  bg(ctx, u);
  // light sweep
  const sw = prog(u, -0.4, 2.2);
  const g = ctx.createLinearGradient(lerp(-W, W * 2, sw) - 300, 0, lerp(-W, W * 2, sw) + 300, 0);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const k = springU(u, -0.3, SPRING.bouncy);
  logo(ctx, IMG, W / 2, H * (P ? 0.36 : 0.38), P ? 560 : 440, k);
  rows(ctx, [['PEPTIDE SOURCE', C.white], ['FACTORY', C.blueHi]], W / 2, H * (P ? 0.36 : 0.38) + (P ? 420 : 330), P ? 120 : 92, P ? 120 : 92,
    (i) => springU(u, 1.0 + i * 0.35, SPRING.snappy), 'center', 6);
}
function sKits(ctx, u, IMG) {
  bg(ctx, u, 0.7);
  const k = springU(u, -0.4, SPRING.gentle);
  const w = P ? W - 80 : W * 0.86, h = P ? H * 0.5 : H * 0.6, x = (W - w) / 2, y = P ? H * 0.3 : H * 0.3;
  ctx.save(); ctx.translate(0, (1 - k) * H * 0.5);
  photo(ctx, IMG.wall, x, y, w, h, { zoom: 1.0 * 1.15 ** prog(u, 0, 6), fx: lerp(0.2, 0.8, prog(u, 0, 6)), fy: 0.45 });
  ctx.restore();
  rows(ctx, [['FACTORY-DIRECT', C.white], ['RESEARCH PEPTIDES', C.blueHi]], W / 2, P ? S.y + 140 : 150, P ? 110 : 88, P ? 112 : 92,
    (i) => springU(u, 0.2 + i * 0.4, SPRING.snappy), 'center', 4);
}
function sGrid(ctx, u, IMG) {
  bg(ctx, u, 0.6);
  const k = springU(u, -0.4, SPRING.gentle);
  const s = P ? W - 120 : H * 0.6, x = (W - s) / 2, y = P ? H * 0.3 : H * 0.27;
  ctx.save(); ctx.translate(W / 2, y + s / 2); ctx.rotate((1 - k) * 0.2); ctx.scale(lerp(0.6, 1, k), lerp(0.6, 1, k)); ctx.translate(-W / 2, -(y + s / 2));
  photo(ctx, IMG.wall, x, y, s, s, { zoom: 1.6 * 1.15 ** prog(u, 0, 6), fx: 0.45, fy: 0.78 });
  ctx.restore();
  rows(ctx, [['WHOLESALE', C.white], ['KITS', C.blueHi]], W / 2, P ? S.y + 140 : 150, P ? 130 : 96, P ? 130 : 96,
    (i) => springU(u, 0.1 + i * 0.35, SPRING.snappy), 'center', 6);
  chip(ctx, '10 VIALS PER BOX', W / 2, P ? y + s + 110 : H * 0.955, P ? 46 : 36, { fill: C.blue, ink: '#fff', k: springU(u, 1.4, SPRING.bouncy) });
}
function sColors(ctx, u, IMG) {         // the colour-coded kits, tall photo panning up
  bg(ctx, u, 0.7);
  const k = springU(u, -0.4, SPRING.gentle);
  const w = P ? W - 80 : W * 0.48, h = P ? H * 0.56 : H * 0.8, x = P ? (W - w) / 2 : W - w - 72, y = P ? H * 0.28 : H * 0.1;
  ctx.save(); ctx.translate(0, (1 - k) * H * 0.5);
  photo(ctx, IMG.colors, x, y, w, h, { zoom: 1.08, fx: 0.5, fy: lerp(0.0, 1.0, E.inOutSine(prog(u, 0, 6))) });
  ctx.restore();
  if (P) rows(ctx, [['COLOUR-CODED', C.white], ['CAPS', C.blueHi]], W / 2, S.y + 140, 120, 120, (i) => springU(u, 0.2 + i * 0.35, SPRING.snappy), 'center', 6);
  else { rows(ctx, [['COLOUR-', C.white], ['CODED', C.white], ['CAPS', C.blueHi]], 80, H * 0.42, 96, 100, (i) => springU(u, 0.2 + i * 0.3, SPRING.snappy), 'left', 4); }
}
function sRT(ctx, u, IMG) {             // hand-held close-up of a labelled box
  bg(ctx, u, 0.8);
  const k = springU(u, -0.4, SPRING.gentle);
  const w = P ? W - 60 : W * 0.86, h = P ? H * 0.48 : H * 0.62, x = (W - w) / 2, y = P ? H * 0.32 : H * 0.28;
  ctx.save(); ctx.translate(0, (1 - k) * H * 0.4);
  photo(ctx, IMG.rt20, x, y, w, h, { zoom: 1.0 * 1.15 ** prog(u, 0, 6), fx: 0.55, fy: 0.45 });
  ctx.restore();
  rows(ctx, [['LABELLED', C.white], ['& BATCH-PACKED', C.blueHi]], W / 2, P ? S.y + 140 : 120, P ? 110 : 80, P ? 112 : 84, (i) => springU(u, 0.2 + i * 0.35, SPRING.snappy), 'center', 4);
  chip(ctx, 'FOR RESEARCH USE ONLY', W / 2, P ? y + h + 100 : H * 0.955, P ? 40 : 30, { stroke: C.blueHi, ink: C.blueHi, k: springU(u, 1.3, SPRING.bouncy) });
}
function sPurity(ctx, u) {
  bg(ctx, u, 1.2);
  const k = springU(u, -0.3, SPRING.bouncy);
  const big = P ? 330 : 280, cy = H * (P ? 0.42 : 0.48);
  if (k > 0) { ctx.save(); ctx.translate(W / 2, cy); const q = 0.06 * wobble(u - 0.1, 2, 4); ctx.scale(k * (1 + q), k * (1 - q));
    ctx.shadowColor = 'rgba(74,163,255,0.7)'; ctx.shadowBlur = 60; text(ctx, '99%', 0, 0, font(big, 700, D), C.white, 'center', 4); ctx.restore(); }
  rows(ctx, [['PURITY', C.blueHi]], W / 2, cy + (P ? 140 : 120), P ? 120 : 100, 0, () => springU(u, 0.4, SPRING.snappy), 'center', 14);
  chip(ctx, 'OPEN 24/7', W / 2, cy + (P ? 300 : 250), P ? 50 : 40, { stroke: C.blueHi, ink: C.blueHi, k: springU(u, 1.2, SPRING.bouncy) });
  chip(ctx, 'WORLDWIDE WHOLESALE', W / 2, cy + (P ? 430 : 360), P ? 40 : 32, { fill: 'rgba(255,255,255,0.08)', ink: C.white, k: springU(u, 1.8, SPRING.bouncy) });
}
function sEnd(ctx, u, IMG) {
  bg(ctx, u, 1);
  const k = springU(u, -0.3, SPRING.bouncy);
  const ly = H * (P ? 0.3 : 0.26);
  logo(ctx, IMG, W / 2, ly, P ? 420 : 300, k);
  rows(ctx, [['MESSAGE US ON WHATSAPP', C.white]], W / 2, ly + (P ? 330 : 240), P ? 64 : 54, 0, () => springU(u, 0.6, SPRING.snappy), 'center', 4);
  const pk = springU(u, 1.1, SPRING.bouncy);
  if (pk > 0) {
    ctx.save(); ctx.translate(W / 2, ly + (P ? 450 : 340)); ctx.scale(pk, pk);
    ctx.font = font(P ? 76 : 62, 700, D); ctx.letterSpacing = '3px';
    const lbl = '+852 4488 7448', w = ctx.measureText(lbl).width + 170, h = P ? 140 : 116;
    rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = C.green; ctx.fill();
    // chat bubble icon
    ctx.beginPath(); ctx.arc(-w / 2 + 70, 0, 30, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-w / 2 + 50, 18); ctx.lineTo(-w / 2 + 44, 40); ctx.lineTo(-w / 2 + 66, 28); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lbl, 40, 4);
    ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = '0px'; ctx.restore();
  }
  const rk = E.outQuint(prog(u, 2.2, 3));
  ctx.save(); ctx.globalAlpha = rk * 0.85;
  text(ctx, 'For research use only. Not for human consumption.', W / 2, P ? H - S.y - 20 : H - 60, font(P ? 32 : 26, 500, UI), C.mute, 'center');
  ctx.restore();
}

// ---------------------------------------------------------------- edit
const SCENES = [
  [0, sIntro, [[-0.3, 'logo', 'impact'], [1.0, 'r1', 'tick'], [1.35, 'r2', 'tick']]],
  [6, sKits, [[0.2, 'r1', 'thud'], [0.6, 'r2', 'tick']]],
  [12, sColors, [[0.2, 'r1', 'thud'], [0.55, 'r2', 'tick']]],
  [18, sGrid, [[0.1, 'r1', 'thud'], [0.45, 'r2', 'tick'], [1.4, 'chip', 'pop', { pitch: 'A5' }]]],
  [24, sRT, [[0.2, 'r1', 'thud'], [0.55, 'r2', 'tick'], [1.3, 'ruo', 'pop', { pitch: 'C6' }]]],
  [30, sPurity, [[-0.3, '99', 'impact'], [0.4, 'purity', 'tick'], [1.2, '24/7', 'pop', { pitch: 'C6' }], [1.8, 'ww', 'pop', { pitch: 'E6' }]]],
  [36, sEnd, [[-0.3, 'logo', 'impact'], [0.6, 'msg', 'tick'], [1.1, 'phone', 'bell', { pitch: 'A5' }]]],
];
const DIRS = [[1, 0], [0, 1], [-1, 0]];
const WHIPS = {};
SCENES.forEach(([b], i) => { if (i > 0) WHIPS[b] = DIRS[(i - 1) % 3]; });
const HITS = [];
SCENES.forEach(([s, , hits]) => hits.forEach(([b, ...r]) => HITS.push([b + s, ...r])));
Object.keys(WHIPS).forEach((b, i) => HITS.push([Number(b) - 0.5, 'whip', 'whoosh', { len: 0.45, from: i % 2 ? 2400 : 600, to: i % 2 ? 600 : 2400 }]));
HITS.sort((a, b) => a[0] - b[0]);
function sceneAt(u) { let i = 0; while (i + 1 < SCENES.length && u >= SCENES[i + 1][0]) i++; return i; }
const drawScene = (i, ctx, u, IMG) => SCENES[i][1](ctx, u - SCENES[i][0], IMG);

M.film({
  fonts: [font(100, 700, D), font(40, 500, UI), font(40, 700, UI)],
  images: { logo: 'assets/logo.png', wall: 'assets/wall.png', grid: 'assets/grid.png', colors: 'assets/colors.png', rt20: 'assets/rt20.png' },
  hits: HITS,
  draw(ctx, u, t, IMG) {
    for (const [b, [dx, dy]] of Object.entries(WHIPS).map(([b, v]) => [Number(b), v])) {
      if (u >= b - 0.5 && u < b + 0.12) {
        const e = E.inOutCubic(prog(u, b - 0.5, b + 0.12));
        ctx.save(); ctx.translate(-dx * e * W, -dy * e * H); drawScene(sceneAt(b - 0.01), ctx, u, IMG); ctx.restore();
        ctx.save(); ctx.translate(dx * (1 - e) * W, dy * (1 - e) * H); drawScene(sceneAt(b), ctx, u, IMG); ctx.restore();
        return;
      }
    }
    drawScene(sceneAt(u), ctx, u, IMG);
  },
  post(ctx, u, t) {
    const f = Math.floor(t * 60);
    ctx.save(); ctx.globalAlpha = 0.03; ctx.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 900; i++) { ctx.fillStyle = hash01(i + 99, f) > 0.5 ? '#fff' : '#000'; ctx.fillRect(hash01(i, f + 1) * W, hash01(i + 7777, f + 3) * H, 3, 3); }
    ctx.restore();
  },
});
