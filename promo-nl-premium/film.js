// NL Peptides: three Dutch promos from one film. Variant from film.json: hype | premium | vo.
// Pure function of time. Product photos and copy come from nlpeptideshop.nl (December 2026):
// Kerstkorting 15% op alles t/m 31 december (niet op BAC- en AA-water), COA per batch, iDEAL, NL 1-2 werkdagen.
// No health claims; "Research use only" on every end card.
import * as M from './lib/motion.js';
const { W, H, FORMAT, E, TAU, prog, lerp, clamp, spring, SPRING, font, text, rrect, cover, fitSize, hash01 } = M;

const CFG0 = await fetch('film.json').then((r) => r.json());
const BJ = await fetch('beats.json').then((r) => r.json());
const V = CFG0.variant || 'hype';
const VO = V === 'vo' ? await fetch('vo.json').then((r) => r.json()) : null;
const P = FORMAT.portrait, S = FORMAT.safe;
const C = {
  night: '#050a16', ink: '#eef2f8', mute: '#9aa6b8', cyan: '#22d3ee', cyanHi: '#67e8f9', cyanLo: '#0891b2',
  violet: '#818cf8', mint: '#a7f3d0', green: '#34d399', deal: '#fde68a', dealInk: '#1a1405', red: '#f43f5e',
};
const D = 'Display', UI = 'UI';
const URL = 'nlpeptideshop.nl';
const sp = (t, cfg = SPRING.snappy) => spring(t, cfg);
const beat = (b) => BJ.offset + b * BJ.period;
const toBeat = (s) => (s - BJ.offset) / BJ.period;

// ---------------------------------------------------------------- brand
const HEX = [[32, 10], [51, 21], [51, 43], [32, 54], [13, 43], [13, 21]];
function hexPath(ctx, cx, cy, size, p = 1) {
  const pts = HEX.map(([x, y]) => [cx + (x - 32) * size / 64, cy + (y - 32) * size / 64]);
  const segs = 6 * clamp(p);
  ctx.beginPath(); ctx.moveTo(...pts[0]);
  for (let i = 1; i <= Math.ceil(segs); i++) {
    const a = pts[(i - 1) % 6], b = pts[i % 6], f = Math.min(1, segs - (i - 1));
    ctx.lineTo(lerp(a[0], b[0], f), lerp(a[1], b[1], f));
  }
  if (p >= 1) ctx.closePath();
}
function logoHex(ctx, cx, cy, size, draw = 1, dot = 1, alpha = 1, glow = true) {
  ctx.save(); ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(cx - size / 2, cy - size / 2, cx + size / 2, cy + size / 2);
  g.addColorStop(0, C.cyanHi); g.addColorStop(1, C.cyanLo);
  if (glow) { ctx.shadowColor = 'rgba(34,211,238,0.7)'; ctx.shadowBlur = size * 0.25; }
  ctx.strokeStyle = g; ctx.lineWidth = size * 5 / 64; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (draw > 0) { hexPath(ctx, cx, cy, size, draw); ctx.stroke(); }
  if (dot > 0) { ctx.beginPath(); ctx.arc(cx, cy, size * 6 / 64 * dot, 0, TAU); ctx.fillStyle = g; ctx.fill(); }
  ctx.restore();
}
// "NL Peptides" wordmark: NL in the cyan gradient, Peptides in white
function wordmark(ctx, cx, cy, size, k = 1) {
  if (k <= 0) return;
  ctx.save(); ctx.globalAlpha = clamp(k); ctx.translate(cx, cy + (1 - clamp(k)) * size * 0.3);
  ctx.font = font(size, 700, D); ctx.letterSpacing = `${size * 0.01}px`;
  const a = 'NL ', b = 'Peptides', wa = ctx.measureText(a).width, wb = ctx.measureText(b).width, x0 = -(wa + wb) / 2;
  const g = ctx.createLinearGradient(x0, 0, x0 + wa, 0); g.addColorStop(0, C.cyanHi); g.addColorStop(1, C.cyan);
  ctx.textAlign = 'left'; ctx.fillStyle = g; ctx.fillText(a, x0, 0); ctx.fillStyle = C.ink; ctx.fillText(b, x0 + wa, 0);
  ctx.letterSpacing = '0px'; ctx.restore();
}

// ---------------------------------------------------------------- shared drawing
function bg(ctx, t, amt = 1, gy = 0.42) {
  ctx.fillStyle = C.night; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * gy, 0, W / 2, H * gy, Math.max(W, H) * 0.7);
  g.addColorStop(0, `rgba(34,140,200,${0.28 * amt})`); g.addColorStop(0.5, `rgba(20,60,120,${0.1 * amt})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // faint drifting hex grid in the brand shape
  ctx.save(); ctx.strokeStyle = 'rgba(103,232,249,0.05)'; ctx.lineWidth = 2;
  const r = 64, hh = r * Math.sqrt(3);
  for (let y = -hh, row = 0; y < H + hh; y += hh / 2, row++) for (let x = (row % 2) * r * 1.5 - r * 3 + ((t * 12) % (r * 3)); x < W + r * 3; x += r * 3) {
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + TAU / 12; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}
function snow(ctx, t, amt = 1, n = 110) {
  if (amt <= 0) return;
  ctx.save();
  for (let i = 0; i < n; i++) {
    const z = 0.35 + 0.65 * hash01(i, 3), sp2 = 40 + 120 * z;
    const x = (hash01(i, 1) * W + Math.sin(t * 0.8 * z + i) * 30 * z + W) % W;
    const y = ((hash01(i, 2) * (H + 40) + t * sp2) % (H + 40)) - 20;
    ctx.globalAlpha = amt * (0.25 + 0.6 * z);
    ctx.beginPath(); ctx.arc(x, y, 1.5 + 4 * z, 0, TAU); ctx.fillStyle = '#e8f9ff'; ctx.fill();
  }
  ctx.restore();
}
function word(ctx, str, cx, cy, size, col, k, { glow = null, track = 2, f = D, w8 = 700, max = S.w } = {}) {
  if (k <= 0) return;
  const s = Math.min(size, fitSize(ctx, str, w8, f, max, size, track / size));
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 50; }
  if (col === 'grad') {
    ctx.font = font(s, w8, f); const w = ctx.measureText(str).width;
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, C.cyanHi); g.addColorStop(0.55, C.cyan); g.addColorStop(1, C.violet); col = g;
  }
  text(ctx, str, 0, 0, font(s, w8, f), col, 'center', track); ctx.restore();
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
// a product vial photo, its dark backdrop faded out so it sits on the night background
function vial(ctx, img, cx, cy, size, k = 1, rot = 0) {
  if (k <= 0 || !img) return;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(k, k); ctx.globalAlpha = clamp(k);
  ctx.drawImage(img, -size / 2, -size / 2, size, size); ctx.restore();
}
function ruo(ctx, k, line = 'Research use only · Nederland & België') {
  ctx.save(); ctx.globalAlpha = 0.85 * clamp(k);
  text(ctx, line, W / 2, P ? H - S.y - 10 : H - 90, font(P ? 32 : 26, 500, UI), C.mute, 'center');
  ctx.restore();
}
function dealPill(ctx, cx, cy, k, size = P ? 46 : 38) {
  if (k <= 0) return;
  chip(ctx, '15% KERSTKORTING · T/M 31 DEC', cx, cy, size, { fill: C.deal, ink: C.dealInk, k });
}
function grain(ctx, t, a = 0.03) {
  const f = Math.floor(t * 60);
  ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 900; i++) { ctx.fillStyle = hash01(i + 99, f) > 0.5 ? '#fff' : '#000'; ctx.fillRect(hash01(i, f + 1) * W, hash01(i + 7777, f + 3) * H, 3, 3); }
  ctx.restore();
}
function endCard(ctx, t, s, IMG, { snowAmt = 0.6 } = {}) {
  bg(ctx, t, 1.1, P ? 0.36 : 0.32); snow(ctx, t, snowAmt);
  const ly = H * (P ? 0.27 : 0.2);
  logoHex(ctx, W / 2, ly, (P ? 280 : 190) * E.outBack(clamp(s / 0.5), 1.4), prog(s, 0, 0.6), sp(s - 0.4, SPRING.bouncy));
  wordmark(ctx, W / 2, ly + (P ? 270 : 190), P ? 120 : 92, E.outCubic(prog(s, 0.2, 0.7)));
  word(ctx, URL, W / 2, ly + (P ? 370 : 268), P ? 58 : 46, C.cyanHi, sp(s - 0.45), { track: 3, f: UI });
  dealPill(ctx, W / 2, ly + (P ? 520 : 375), sp(s - 0.75, SPRING.bouncy));
  ctx.save(); ctx.globalAlpha = E.outCubic(prog(s, 1.0, 1.5));
  text(ctx, 'Automatisch bij het afrekenen · niet op BAC- en AA-water', W / 2, ly + (P ? 615 : 448), font(P ? 30 : 24, 500, UI), C.mute, 'center');
  text(ctx, 'iDEAL  ·  NL 1–2 werkdagen  ·  COA per batch', W / 2, ly + (P ? 720 : 510), font(P ? 38 : 30, 600, UI), C.ink, 'center', 1);
  ctx.restore();
  ruo(ctx, prog(s, 1.2, 1.8));
}

// ================================================================ 1. HYPE (128 bpm, a cut every 2 beats)
const HYPE = [
  ['word', 'KERST', C.ink], ['word', 'KORTING', 'grad'], ['big', '15%'], ['word', 'OP ALLES', C.ink],
  ['vial', 'p2', 'BIG R', '99,90'], ['vial', 'p31', 'CAGRILINTIDE', '99,41'], ['vial', 'p33', 'ELORALINTIDE', '99,402', 'NIEUW'],
  ['vial', 'p11', 'NAD+', '99,93'], ['vial', 'p5', 'BIG T', '99,83'],
  ['word2', 'COA', 'PER BATCH'], ['word2', '1–2', 'WERKDAGEN'], ['word2', 'DISCREET', 'VERPAKT'],
  ['logo'],
];
function drawHype(ctx, t, IMG) {
  const u = toBeat(t), i = clamp(Math.floor(u / 2), 0, HYPE.length), lu = u - i * 2, ls = lu * BJ.period;
  if (i >= HYPE.length) return endCard(ctx, t, (u - HYPE.length * 2) * BJ.period, IMG);
  const [kind, a, b, c, d] = HYPE[i];
  const punch = 1 + 0.08 * Math.exp(-lu * 4);
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(punch, punch); ctx.translate(-W / 2, -H / 2);
  M.shake(ctx, u, i * 2, 12);
  const kb = sp(ls, SPRING.bouncy);
  if (kind === 'word') {
    bg(ctx, t, 1.2); snow(ctx, t, 0.5);
    word(ctx, a, W / 2, H * 0.55, P ? 220 : 190, b, kb, { track: 6 });
  } else if (kind === 'word2') {
    bg(ctx, t, 1.1);
    word(ctx, a, W / 2, H * 0.48, P ? 260 : 210, 'grad', kb, { track: 4, glow: 'rgba(34,211,238,0.5)' });
    word(ctx, b, W / 2, H * 0.48 + (P ? 150 : 125), P ? 110 : 92, C.ink, sp(ls - 0.12, SPRING.bouncy), { track: 8 });
  } else if (kind === 'big') {
    bg(ctx, t, 1.6); snow(ctx, t, 0.9);
    word(ctx, a, W / 2, H * 0.6, P ? 470 : 380, C.deal, kb, { glow: 'rgba(253,230,138,0.6)', track: 4 });
  } else if (kind === 'vial') {
    bg(ctx, t, 1.3, 0.45);
    const dir = i % 2 ? 1 : -1, sl = 1 - E.outCubic(clamp(ls / 0.35));
    const vs = P ? 1060 : 760, vy = P ? H * 0.555 : H * 0.56;
    vial(ctx, IMG['m' + a], W / 2 + dir * sl * W * 0.6, vy, vs * (1.0 + 0.04 * lu), 1, dir * sl * 0.2);
    // name up top, purity counting up below
    word(ctx, b, W / 2, P ? S.y + 110 : 110, P ? 130 : 84, C.ink, kb, { track: 4 });
    const n = parseFloat(c.replace(',', '.')), dec = c.split(',')[1].length;
    const shown = (n - 9 * (1 - E.outCubic(clamp(ls / 0.6)))).toFixed(dec).replace('.', ',');
    const py = P ? H * 0.85 : H * 0.92;
    chip(ctx, `COA · ${shown}%`, P ? W / 2 : W * 0.5, py, P ? 54 : 40, { fill: 'rgba(5,10,22,0.85)', stroke: C.cyan, ink: C.cyanHi, k: sp(ls - 0.1, SPRING.bouncy) });
    if (d) chip(ctx, d, W / 2, P ? S.y + 215 : 175, P ? 40 : 32, { fill: C.green, ink: '#04131a', k: sp(ls - 0.25, SPRING.bouncy) });
  } else if (kind === 'logo') {
    bg(ctx, t, 1.4); snow(ctx, t, 0.6);
    logoHex(ctx, W / 2, H * 0.43, (P ? 480 : 360) * kb, prog(ls, 0, 0.5), sp(ls - 0.2, SPRING.bouncy));
    wordmark(ctx, W / 2, H * 0.43 + (P ? 400 : 300), P ? 140 : 110, E.outCubic(prog(ls, 0.15, 0.5)));
  }
  ctx.restore();
  if (i === 2 || i === 12) { ctx.save(); ctx.globalAlpha = Math.max(0, 0.6 - lu * 1.5); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}
const HYPE_HITS = [...HYPE.map((h, i) => [i * 2, 'cut', h[0] === 'big' || h[0] === 'logo' ? 'impact' : h[0] === 'vial' ? 'whoosh' : i % 2 ? 'thud' : 'impact', h[0] === 'vial' ? { len: 0.3, from: 2200, to: 500 } : undefined]),
  ...HYPE.map((h, i) => h[0] === 'vial' ? [i * 2 + 0.5, 'coa', 'pop', { pitch: 'A5' }] : null).filter(Boolean),
  [HYPE.length * 2, 'end', 'impact'], [HYPE.length * 2 + 1.75, 'deal', 'bell', { pitch: 'A5' }]].map((h) => h.filter((x) => x !== undefined));

// ================================================================ 2. PREMIUM (80 bpm, slow crossfades, letterbox, snow)
const PREM = [
  [0, 'logo'], [4, 'hero', 'Helder.', 'Vaste prijzen, overzichtelijk assortiment.'],
  [8, 'p31', 'Getest.', 'Publieke COA per batch · Cagrilintide 99,41%'],
  [12, 'p11', 'Zuiver.', 'NAD+ · COA 99,93%'],
  [16, 'p33', 'Nieuw.', 'Eloralintide · COA 99,402%'],
  [20, 'deal'], [24, 'end'],
];
function premScene(ctx, idx, t, IMG) {
  const [b0, kind, line, sub] = PREM[idx], s = t - beat(b0), L = 4 * BJ.period;
  if (kind === 'logo') {
    bg(ctx, t, 0.8); snow(ctx, t, 0.5, 70);
    const k = E.outCubic(prog(s, 0.2, 2.2));
    logoHex(ctx, W / 2, H * 0.44, P ? 340 : 260, prog(s, 0.2, 2.0), E.outBack(prog(s, 1.6, 2.2), 1.5), 1);
    wordmark(ctx, W / 2, H * 0.44 + (P ? 330 : 250), P ? 120 : 96, E.outCubic(prog(s, 1.4, 2.8)));
    ctx.save(); ctx.globalAlpha = E.outCubic(prog(s, 2.0, 3.2)) * k;
    text(ctx, 'RESEARCH PEPTIDES · NL & BE', W / 2, H * 0.44 + (P ? 420 : 320), font(P ? 36 : 30, 500, UI), C.mute, 'center', 10); ctx.restore();
  } else if (kind === 'deal') {
    bg(ctx, t, 1.3); snow(ctx, t, 1, 160);
    ctx.save(); ctx.globalAlpha = E.outCubic(prog(s, 0.3, 1.2));
    text(ctx, 'KERSTKORTING', W / 2, H * (P ? 0.34 : 0.24), font(P ? 52 : 44, 600, UI), C.deal, 'center', 18); ctx.restore();
    word(ctx, '15%', W / 2, H * 0.53, P ? 360 : 260, C.deal, E.outCubic(prog(s, 0.5, 1.8)), { glow: 'rgba(253,230,138,0.45)', w8: 500, track: 2 });
    ctx.save(); ctx.globalAlpha = E.outCubic(prog(s, 1.2, 2.2));
    text(ctx, 'op alles · t/m 31 december', W / 2, H * 0.53 + (P ? 130 : 110), font(P ? 56 : 46, 500, UI), C.ink, 'center', 1);
    text(ctx, 'automatisch bij het afrekenen · niet op BAC- en AA-water', W / 2, H * 0.53 + (P ? 205 : 170), font(P ? 30 : 25, 500, UI), C.mute, 'center'); ctx.restore();
  } else if (kind === 'end') {
    endCard(ctx, t, s, IMG, { snowAmt: 0.8 });
  } else {
    bg(ctx, t, 0.9, 0.45); snow(ctx, t, 0.35, 60);
    const z = 1.0 + 0.08 * (s / L);
    if (kind === 'hero') {
      const w = (P ? W * 1.5 : W * 0.95) * z, h = w * 675 / 1200;
      ctx.drawImage(IMG.heroM, W / 2 - w / 2 + (P ? lerp(80, -80, s / L) : 0), H * 0.44 - h / 2, w, h);
    } else vial(ctx, IMG['m' + kind], W / 2 + (idx % 2 ? 1 : -1) * lerp(30, -30, s / L), H * (P ? 0.44 : 0.39), (P ? 1150 : 680) * z);
    const tk = E.outCubic(prog(s, 0.6, 2.0)) * (1 - E.inCubic(prog(s, L - 0.9, L)));
    ctx.save(); ctx.globalAlpha = tk; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 30;
    const y = H * (P ? 0.76 : 0.8);
    text(ctx, line, W / 2, y + (1 - tk) * 20, font(P ? 110 : 92, 600, D), C.ink, 'center', 1);
    ctx.fillStyle = C.cyan; ctx.fillRect(W / 2 - 60 * tk, y + 40, 120 * tk, 3);
    const fs = Math.min(P ? 38 : 32, fitSize(ctx, sub, 500, UI, S.w, 40, 0));
    text(ctx, sub, W / 2, y + (P ? 105 : 90), font(fs, 500, UI), C.mute, 'center', 1);
    ctx.restore();
  }
}
function drawPremium(ctx, t, IMG) {
  const u = toBeat(t);
  let i = 0; while (i + 1 < PREM.length && u >= PREM[i + 1][0]) i++;
  premScene(ctx, i, t, IMG);
  if (i + 1 < PREM.length && u > PREM[i + 1][0] - 1) {
    ctx.save(); ctx.globalAlpha = E.inOutSine(clamp(u - (PREM[i + 1][0] - 1))); premScene(ctx, i + 1, t, IMG); ctx.restore();
  }
  const bar = P ? 130 : 64;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
}
const PREM_HITS = [[0.3, 'logo', 'bell', { pitch: 'E5' }], ...PREM.slice(1).map(([b]) => [b - 1, 'xfade', 'whoosh', { len: 1.2, from: 300, to: 900 }]), [20.7, 'deal', 'bell', { pitch: 'C6' }], [24.5, 'end', 'bell', { pitch: 'A5' }]];

// ================================================================ 3. VOICE-OVER (Dutch, captions, one scene per line)
function coaCard(ctx, x, y, w, h, s, name, pur) {
  ctx.save(); ctx.globalAlpha = E.outCubic(clamp(s / 0.4));
  ctx.translate(0, (1 - E.outCubic(clamp(s / 0.4))) * 60);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 50; rrect(ctx, x, y, w, h, 26); ctx.fillStyle = '#0d1322'; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.strokeStyle = '#1f2a3d'; ctx.lineWidth = 3; ctx.stroke();
  const p = 40, f = h / 10;
  text(ctx, 'LABRAPPORT · COA', x + p, y + f * 1.4, font(f * 0.55, 700, UI), C.cyanHi, 'left', 4);
  text(ctx, name, x + p, y + f * 2.6, font(f * 0.95, 700, D), C.ink, 'left', 1);
  for (let r = 0; r < 4; r++) {   // abstract report rows
    const ry = y + f * (3.8 + r * 0.9), rk = E.outCubic(prog(s, 0.4 + r * 0.12, 0.8 + r * 0.12));
    ctx.fillStyle = '#1f2a3d'; ctx.fillRect(x + p, ry, (w - 2 * p) * (0.35 + 0.5 * hash01(r, 5)) * rk, f * 0.22);
  }
  text(ctx, 'Zuiverheid', x + p, y + f * 8.2, font(f * 0.5, 500, UI), C.mute, 'left');
  const n = parseFloat(pur.replace(',', '.')), dec = pur.split(',')[1].length;
  const shown = (n * E.outCubic(prog(s, 0.6, 1.8))).toFixed(dec).replace('.', ',');
  text(ctx, shown + '%', x + w - p, y + f * 8.5, font(f * 1.1, 700, D), C.green, 'right', 1);
  ctx.fillStyle = '#1f2a3d'; ctx.fillRect(x + p, y + f * 9, w - 2 * p, f * 0.18);
  ctx.fillStyle = C.green; ctx.fillRect(x + p, y + f * 9, (w - 2 * p) * n / 100 * E.outCubic(prog(s, 0.6, 1.8)), f * 0.18);
  ctx.restore();
}
function box(ctx, cx, cy, size, k) {    // a plain neutral parcel
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  const w = size, h = size * 0.62, d = size * 0.28;
  ctx.fillStyle = '#c9a26b'; ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(-w / 2 + d, -h / 2 - d * 0.6); ctx.lineTo(w / 2 + d, -h / 2 - d * 0.6); ctx.lineTo(w / 2, -h / 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8f6c3f'; ctx.beginPath(); ctx.moveTo(w / 2, -h / 2); ctx.lineTo(w / 2 + d, -h / 2 - d * 0.6); ctx.lineTo(w / 2 + d, h / 2 - d * 0.6); ctx.lineTo(w / 2, h / 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b48a55'; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-w * 0.07, -h / 2, w * 0.14, h);
  ctx.restore();
}
function voScene(ctx, i, s, IMG, t) {
  switch (i) {
    case 0: {
      bg(ctx, t, 0.8); ctx.save(); ctx.globalAlpha = 0.35; const w = P ? W * 1.6 : W, h = w * 675 / 1200;
      ctx.drawImage(IMG.heroM, W / 2 - w / 2, H * 0.62 - h / 2, w, h); ctx.restore();
      word(ctx, 'RESEARCH PEPTIDES', W / 2, H * 0.3, P ? 100 : 86, C.ink, sp(s - 0.2, SPRING.bouncy), { track: 4 });
      word(ctx, 'DIE JE VERTROUWT?', W / 2, H * 0.3 + (P ? 125 : 105), P ? 100 : 86, 'grad', sp(s - 0.6, SPRING.bouncy), { track: 4 });
      break; }
    case 1: bg(ctx, t, 1.3);
      logoHex(ctx, W / 2, H * 0.36, (P ? 440 : 320) * sp(s, SPRING.bouncy), prog(s, 0, 0.6), sp(s - 0.3, SPRING.bouncy));
      wordmark(ctx, W / 2, H * 0.36 + (P ? 380 : 285), P ? 150 : 118, E.outCubic(prog(s, 0.3, 0.8))); break;
    case 2: bg(ctx, t, 0.9);
      vial(ctx, IMG.mp31, P ? W * 0.5 : W * 0.3, P ? H * 0.3 : H * 0.42, P ? 760 : 720, sp(s, SPRING.gentle));
      coaCard(ctx, P ? 90 : W * 0.5, P ? H * 0.46 : H * 0.16, P ? W - 180 : W * 0.42, P ? 520 : 460, s - 0.5, 'Cagrilintide', '99,41');
      break;
    case 3: { bg(ctx, t, 1.4);
      word(ctx, (99.9 * E.outCubic(prog(s, 0.1, 1.6))).toFixed(1).replace('.', ',') + '%', W / 2, H * 0.34, P ? 300 : 240, C.ink, sp(s, SPRING.bouncy), { glow: 'rgba(34,211,238,0.7)', track: 2 });
      text(ctx, 'ZUIVERHEID, VOLGENS DE COA', W / 2, H * 0.34 + (P ? 100 : 80), font(P ? 40 : 32, 600, UI), C.cyanHi, 'center', 6);
      const L = [['p2', 'Big R', '99,90%'], ['p11', 'NAD+', '99,93%'], ['p5', 'Big T', '99,83%']];
      L.forEach(([k, n, p], j) => {
        const x = W / 2 + (j - 1) * (P ? 320 : 300), y = H * (P ? 0.6 : 0.68), kk = sp(s - 0.6 - j * 0.15, SPRING.bouncy);
        vial(ctx, IMG['m' + k], x, y, P ? 440 : 360, kk);
        if (kk > 0) { ctx.save(); ctx.globalAlpha = clamp(kk); text(ctx, `${n} · ${p}`, x, y + (P ? 230 : 190), font(P ? 34 : 28, 700, UI), C.ink, 'center'); ctx.restore(); }
      });
      break; }
    case 4: bg(ctx, t, 0.9);
      box(ctx, W / 2, H * (P ? 0.36 : 0.38), P ? 520 : 420, sp(s, SPRING.bouncy));
      chip(ctx, 'NEUTRALE VERPAKKING', W / 2, H * (P ? 0.53 : 0.6), P ? 44 : 36, { stroke: C.cyanHi, ink: C.cyanHi, k: sp(s - 0.5, SPRING.bouncy) });
      chip(ctx, 'NL · 1–2 WERKDAGEN', W / 2, H * (P ? 0.53 : 0.6) + (P ? 120 : 95), P ? 44 : 36, { fill: C.cyan, ink: '#04131a', k: sp(s - 1.4, SPRING.bouncy) });
      break;
    case 5: bg(ctx, t, 1);
      word(ctx, 'BETALEN', W / 2, H * 0.32, P ? 90 : 76, C.mute, sp(s - 0.1), { track: 10, f: UI });
      word(ctx, 'iDEAL', W / 2, H * 0.32 + (P ? 200 : 160), P ? 230 : 190, C.ink, sp(s - 0.3, SPRING.bouncy), { track: 2 });
      chip(ctx, 'VERZENDING NL €7,50', W / 2, H * 0.32 + (P ? 340 : 270), P ? 40 : 32, { stroke: '#1f2a3d', ink: C.ink, k: sp(s - 0.8, SPRING.bouncy) });
      break;
    case 6: bg(ctx, t, 1.6); snow(ctx, t, 1, 150);
      text(ctx, 'KERSTKORTING', W / 2, H * 0.24, font(P ? 64 : 52, 700, UI), C.deal, 'center', 14);
      word(ctx, '15%', W / 2, H * 0.24 + (P ? 330 : 270), P ? 400 : 320, C.deal, sp(s - 0.2, SPRING.bouncy), { glow: 'rgba(253,230,138,0.6)', track: 2 });
      word(ctx, 'OP ALLES · T/M 31 DEC', W / 2, H * 0.24 + (P ? 450 : 365), P ? 70 : 58, C.ink, sp(s - 0.7, SPRING.bouncy), { track: 4 });
      break;
    default: endCard(ctx, t, s, IMG, { snowAmt: 0.7 });
  }
}
function captions(ctx, tt) {
  const l = VO.lines.find((l) => tt >= l.t0 - 0.05 && tt <= l.t0 + l.dur + 0.15); if (!l) return;
  const chunks = []; let cur = [];
  l.words.forEach((w) => { cur.push(w); if (cur.length >= 3 || cur.map((x) => x.w).join(' ').length > 18 || /[.,:?!]$/.test(w.w)) { chunks.push(cur); cur = []; } });
  if (cur.length) chunks.push(cur);
  let ci = chunks.findIndex((c, i) => tt < (chunks[i + 1]?.[0].t ?? Infinity)); if (ci < 0) ci = chunks.length - 1;
  const ch = chunks[ci], size = P ? 80 : 60, y = P ? H * 0.86 : H * 0.94;
  const k = spring(tt - ch[0].t, { stiffness: 500, damping: 26 });
  ctx.save(); ctx.font = font(size, 700, D); ctx.letterSpacing = '2px';
  const str = ch.map((w) => w.w).join(' '), tw = ctx.measureText(str).width, sc = Math.min(1, (S.w + 40) / tw) * lerp(0.85, 1, clamp(k));
  ctx.translate(W / 2, y); ctx.scale(sc, sc);
  let x = -tw / 2;
  ch.forEach((w) => {
    const on = tt >= w.t;
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineJoin = 'round'; ctx.textAlign = 'left';
    ctx.strokeText(w.w, x, 0); ctx.fillStyle = on ? (tt - w.t < 0.25 ? C.cyanHi : '#fff') : 'rgba(255,255,255,0.55)'; ctx.fillText(w.w, x, 0);
    x += ctx.measureText(w.w + ' ').width;
  });
  ctx.restore();
}
function drawVO(ctx, t, IMG) {
  const st = VO.lines.map((l) => l.t0 - 0.15);
  let i = 0; while (i + 1 < st.length && t >= st[i + 1]) i++;
  const s = t - st[i], k = E.outCubic(clamp(s / 0.35));
  if (i > 0 && k < 1) { ctx.save(); voScene(ctx, i - 1, t - st[i - 1], IMG, t); ctx.restore(); ctx.save(); ctx.globalAlpha = k; ctx.translate((1 - k) * W * 0.25, 0); voScene(ctx, i, s, IMG, t); ctx.restore(); }
  else voScene(ctx, i, s, IMG, t);
  if (i < st.length - 1) captions(ctx, t);
}
const VO_HITS = VO ? [[toBeat(0.05), 'open', 'impact'], ...VO.lines.slice(1).map((l) => [toBeat(l.t0 - 0.15), 'cut', 'whoosh', { len: 0.3, from: 1800, to: 600 }])] : [];

// ---------------------------------------------------------------- harness
function mask(img, { rx = 0.62, ry = 1.25, inner = 0.36, edge = null } = {}) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); const w = c.width, h = c.height;
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'destination-in';
  if (edge) {
    const m = document.createElement('canvas'); m.width = w; m.height = h; const mx = m.getContext('2d');
    const gx = mx.createLinearGradient(0, 0, w, 0);
    gx.addColorStop(0, 'rgba(0,0,0,0)'); gx.addColorStop(edge, '#000'); gx.addColorStop(1 - edge, '#000'); gx.addColorStop(1, 'rgba(0,0,0,0)');
    mx.fillStyle = gx; mx.fillRect(0, 0, w, h); mx.globalCompositeOperation = 'destination-in';
    const gy = mx.createLinearGradient(0, 0, 0, h);
    gy.addColorStop(0, 'rgba(0,0,0,0)'); gy.addColorStop(0.12, '#000'); gy.addColorStop(0.8, '#000'); gy.addColorStop(1, 'rgba(0,0,0,0)');
    mx.fillStyle = gy; mx.fillRect(0, 0, w, h); x.drawImage(m, 0, 0);
  } else {
    x.translate(w / 2, h / 2); x.scale(rx, ry);
    const g = x.createRadialGradient(0, 0, w * inner, 0, 0, w * 0.5);
    g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(-w, -h, 2 * w, 2 * h);
  }
  return c;
}
const PRODS = ['p2', 'p5', 'p31', 'p33', 'p11'];
M.film({
  fonts: [font(100, 700, D), font(100, 500, D), font(40, 500, UI), font(40, 700, UI)],
  images: Object.fromEntries([['hero', 'assets/products/hero.png'], ...PRODS.map((k) => [k, `assets/products/${k}.png`])]),
  hits: V === 'hype' ? HYPE_HITS : V === 'premium' ? PREM_HITS : VO_HITS,
  samples: V === 'hype' ? 12 : 16,
  init(ctx, IMG) { IMG.heroM = mask(IMG.hero, { edge: 0.1 }); PRODS.forEach((k) => { IMG['m' + k] = mask(IMG[k]); }); },
  draw(ctx, u, t, IMG) { (V === 'hype' ? drawHype : V === 'premium' ? drawPremium : drawVO)(ctx, t, IMG); },
  post(ctx, u, t) { grain(ctx, t, V === 'premium' ? 0.045 : 0.03); },
});
