// Peptide Lab: three English promos from one film. Variant from film.json: hype | premium | vo.
// Pure function of time. Assets are the business's own photos (kits, rows, close-ups) and logo.
// No prices, no health claims; "For research use only" on every end card.
import * as M from './lib/motion.js';
const { W, H, FORMAT, E, TAU, prog, lerp, clamp, spring, SPRING, wobble, font, text, rrect, cover, fitSize, hash01, noise1 } = M;

const CFG0 = await fetch('film.json').then((r) => r.json());
const BJ = await fetch('beats.json').then((r) => r.json());
const V = CFG0.variant || 'hype';
const VO = V === 'vo' ? await fetch('vo.json').then((r) => r.json()) : null;
const P = FORMAT.portrait, S = FORMAT.safe;
const C = { navy: '#071a3a', blue: '#1e6fd9', blueHi: '#4aa3ff', white: '#ffffff', mute: '#a9bbd6', green: '#25d366', black: '#07080b', gold: '#d8c39a' };
const D = 'Display', UI = 'UI';
const PHONE = '+852 4488 7448';
const sp = (t, cfg = SPRING.snappy) => spring(t, cfg);
const beat = (b) => BJ.offset + b * BJ.period;
const toBeat = (s) => (s - BJ.offset) / BJ.period;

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

// ---------------------------------------------------------------- shared drawing
function bgBlue(ctx, t, amt = 1) {
  ctx.fillStyle = C.navy; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.7);
  g.addColorStop(0, `rgba(30,111,217,${0.35 * amt})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.strokeStyle = 'rgba(74,163,255,0.07)'; ctx.lineWidth = 2;
  const r = 70, hh = r * Math.sqrt(3);
  for (let y = -hh, row = 0; y < H + hh; y += hh / 2, row++) for (let x = (row % 2) * r * 1.5 - r * 3 + ((t * 10) % (r * 3)); x < W + r * 3; x += r * 3) {
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}
function word(ctx, str, cx, cy, size, col, k, { glow = null, track = 2, f = D, w8 = 700, max = S.w } = {}) {
  if (k <= 0) return;
  const s = Math.min(size, fitSize(ctx, str, w8, f, max, size, track / size));
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); if (glow) { ctx.shadowColor = glow; ctx.shadowBlur = 50; }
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
function photo(ctx, img, x, y, w, h, opt = {}, r = 28) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  rrect(ctx, x, y, w, h, r); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
  cover(ctx, img, x, y, w, h, { radius: r, ...opt });
}
function logo(ctx, IMG, cx, cy, size, k, glow = 'rgba(74,163,255,0.6)') {
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.shadowColor = glow; ctx.shadowBlur = 80;
  ctx.beginPath(); ctx.arc(0, 0, size / 2, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill(); ctx.shadowColor = 'transparent';
  logoVec(ctx, size);
  ctx.restore();
}
function waButton(ctx, cx, cy, k, size = P ? 72 : 60) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.font = font(size, 700, D); ctx.letterSpacing = '3px';
  const w = ctx.measureText(PHONE).width + size * 2.3, h = size * 1.85;
  rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fillStyle = C.green; ctx.fill();
  const ix = -w / 2 + size * 0.95;
  ctx.beginPath(); ctx.arc(ix, 0, size * 0.4, 0, TAU); ctx.fillStyle = '#fff'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(ix - size * 0.28, size * 0.24); ctx.lineTo(ix - size * 0.36, size * 0.52); ctx.lineTo(ix - size * 0.06, size * 0.36); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(PHONE, size * 0.55, 4);
  ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = '0px'; ctx.restore();
}
function ruo(ctx, k, col = C.mute) {
  ctx.save(); ctx.globalAlpha = 0.85 * clamp(k);
  text(ctx, 'For research use only. Not for human consumption.', W / 2, P ? H - S.y - 20 : H - 60, font(P ? 32 : 26, 500, UI), col, 'center');
  ctx.restore();
}
function grain(ctx, t, a = 0.03) {
  const f = Math.floor(t * 60);
  ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 900; i++) { ctx.fillStyle = hash01(i + 99, f) > 0.5 ? '#fff' : '#000'; ctx.fillRect(hash01(i, f + 1) * W, hash01(i + 7777, f + 3) * H, 3, 3); }
  ctx.restore();
}

// ================================================================ 1. HYPE (128 bpm, cut on every 2 beats)
const HYPE = [
  ['word', 'FACTORY'], ['word', 'DIRECT.'],
  ['shot', 'wall', 'RESEARCH PEPTIDES'], ['shot', 'rows', '10 VIALS / BOX'],
  ['shot', 'colors', 'COLOUR-CODED'], ['shot', 'table', 'WHOLESALE'],
  ['shot', 'desk', 'LABELLED'], ['big', '99%'],
  ['word', 'PURITY'], ['shot', 'rt20', 'BATCH-PACKED'],
  ['shot', 'wall', 'OPEN 24/7'], ['shot', 'rows', 'WORLDWIDE'],
  ['logo'],
];
function drawHype(ctx, t, IMG) {
  const u = toBeat(t), i = clamp(Math.floor(u / 2), 0, HYPE.length), lu = u - i * 2;
  if (i >= HYPE.length) return hypeEnd(ctx, t, IMG, u - HYPE.length * 2);
  const [kind, a, b] = HYPE[i];
  const punch = 1 + 0.08 * Math.exp(-lu * 4);               // zoom punch on every cut
  ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(punch, punch); ctx.translate(-W / 2, -H / 2);
  M.shake(ctx, u, i * 2, 14);
  if (kind === 'shot') {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    cover(ctx, IMG[a], 0, 0, W, H, { zoom: 1.15 * 1.08 ** lu, fx: 0.3 + 0.4 * hash01(i, 4), fy: 0.3 + 0.4 * hash01(i, 6) });
    const g = ctx.createLinearGradient(0, H * 0.45, 0, H); g.addColorStop(0, 'rgba(7,26,58,0)'); g.addColorStop(1, 'rgba(7,26,58,0.92)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const k = sp(lu * BJ.period, SPRING.bouncy);
    word(ctx, b, W / 2, P ? H * 0.72 : H * 0.82, P ? 130 : 110, C.white, k, { glow: 'rgba(0,0,0,0.8)', track: 4 });
  } else if (kind === 'word') {
    bgBlue(ctx, t, 1.2);
    word(ctx, a, W / 2, H * 0.55, P ? 210 : 190, i % 2 ? C.blueHi : C.white, sp(lu * BJ.period, SPRING.bouncy), { track: 6 });
  } else if (kind === 'big') {
    bgBlue(ctx, t, 1.5);
    word(ctx, a, W / 2, H * 0.6, P ? 420 : 340, C.white, sp(lu * BJ.period, SPRING.bouncy), { glow: 'rgba(74,163,255,0.9)', track: 4 });
  } else if (kind === 'logo') {
    bgBlue(ctx, t, 1.3);
    logo(ctx, IMG, W / 2, H * 0.45, P ? 620 : 460, sp(lu * BJ.period, SPRING.bouncy));
  }
  ctx.restore();
  // white flash on the two structural hits only
  if (i === 7 || i === 12) { ctx.save(); ctx.globalAlpha = Math.max(0, 0.6 - lu * 1.5); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}
function hypeEnd(ctx, t, IMG, lu) {
  bgBlue(ctx, t, 1);
  const s = lu * BJ.period, ly = H * (P ? 0.3 : 0.27);
  logo(ctx, IMG, W / 2, ly, P ? 400 : 290, 1);
  word(ctx, 'PEPTIDE SOURCE FACTORY', W / 2, ly + (P ? 310 : 230), P ? 70 : 58, C.white, sp(s - 0.05), { track: 4 });
  word(ctx, 'DM US ON WHATSAPP', W / 2, ly + (P ? 400 : 305), P ? 48 : 40, C.blueHi, sp(s - 0.3), { track: 6, f: UI });
  waButton(ctx, W / 2, ly + (P ? 530 : 405), sp(s - 0.55, SPRING.bouncy));
  ruo(ctx, prog(s, 1.2, 1.8));
}
const HYPE_HITS = [...HYPE.map((h, i) => [i * 2, 'cut', h[0] === 'big' || h[0] === 'logo' ? 'impact' : i % 2 ? 'thud' : 'impact']), [HYPE.length * 2, 'end', 'impact'], [HYPE.length * 2 + 0.75, 'btn', 'bell', { pitch: 'A5' }]];

// ================================================================ 2. PREMIUM (80 bpm, slow crossfades, letterbox)
const PREM = [
  [0, 'logo'], [4, 'desk', 'Precision.'], [8, 'rows', 'Consistency.'], [12, 'table', 'Scale.'], [16, 'rt20', 'Every batch, labelled.'], [20, 'end'],
];
function premScene(ctx, idx, t, IMG) {
  const [b0, kind, line] = PREM[idx], s = t - beat(b0), L = 4 * BJ.period;
  ctx.fillStyle = C.black; ctx.fillRect(0, 0, W, H);
  if (kind === 'logo') {
    const k = E.outCubic(prog(s, 0.2, 2.4));
    ctx.save(); ctx.globalAlpha = k; logo(ctx, IMG, W / 2, H * 0.43, P ? 440 : 340, lerp(0.92, 1, k), 'rgba(216,195,154,0.35)'); ctx.restore();
    ctx.save(); ctx.globalAlpha = E.outCubic(prog(s, 1.4, 3)); ctx.letterSpacing = '18px';
    text(ctx, 'PEPTIDE LAB', W / 2, H * 0.43 + (P ? 340 : 260), font(P ? 54 : 44, 500, UI), C.gold, 'center', 18); ctx.restore();
  } else if (kind === 'end') {
    const k = E.outCubic(prog(s, 0.1, 1.8));
    ctx.save(); ctx.globalAlpha = k; logo(ctx, IMG, W / 2, H * (P ? 0.32 : 0.28), P ? 360 : 260, 1, 'rgba(216,195,154,0.3)'); ctx.restore();
    ctx.save(); ctx.globalAlpha = E.outCubic(prog(s, 1.0, 2.6));
    text(ctx, 'PEPTIDE SOURCE FACTORY', W / 2, H * (P ? 0.32 : 0.28) + (P ? 300 : 220), font(P ? 46 : 38, 500, UI), C.gold, 'center', 12);
    text(ctx, 'Wholesale research peptides · open 24/7', W / 2, H * (P ? 0.32 : 0.28) + (P ? 370 : 280), font(P ? 36 : 30, 500, UI), '#cfc6b2', 'center', 2);
    ctx.restore();
    waButton(ctx, W / 2, H * (P ? 0.32 : 0.28) + (P ? 500 : 390), E.outBack(clamp((s - 2.4) / 0.8), 1.2), P ? 62 : 52);
    ruo(ctx, prog(s, 3.2, 4.2), '#8f8a80');
  } else {
    // slow push on the photo, full bleed, with a gentle drift
    const z = 1.08 * 1.10 ** (s / L), fx = 0.5 + 0.12 * Math.sin(idx * 2 + s * 0.15), fy = 0.5 + 0.08 * Math.cos(idx + s * 0.12);
    cover(ctx, IMG[kind], 0, 0, W, H, { zoom: z, fx, fy });
    ctx.fillStyle = 'rgba(7,8,11,0.35)'; ctx.fillRect(0, 0, W, H);
    const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.75)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
    const tk = E.outCubic(prog(s, 0.6, 2.0)) * (1 - E.inCubic(prog(s, L - 0.9, L)));
    ctx.save(); ctx.globalAlpha = tk; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 30;
    const fs = Math.min(P ? 96 : 84, fitSize(ctx, line, 500, UI, S.w, 100, 0));
    text(ctx, line, W / 2, H * (P ? 0.78 : 0.82) + (1 - tk) * 20, font(fs, 500, UI), '#f5efe3', 'center', 1);
    ctx.fillStyle = C.gold; ctx.fillRect(W / 2 - 60 * tk, H * (P ? 0.78 : 0.82) + 50, 120 * tk, 3);
    ctx.restore();
  }
}
function drawPremium(ctx, t, IMG) {
  const u = toBeat(t);
  let i = 0; while (i + 1 < PREM.length && u >= PREM[i + 1][0]) i++;
  premScene(ctx, i, t, IMG);
  // 1-beat crossfade into the next scene
  if (i + 1 < PREM.length && u > PREM[i + 1][0] - 1) {
    ctx.save(); ctx.globalAlpha = E.inOutSine(clamp(u - (PREM[i + 1][0] - 1))); premScene(ctx, i + 1, t, IMG); ctx.restore();
  }
  // letterbox bars
  const bar = P ? 140 : 70;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, bar); ctx.fillRect(0, H - bar, W, bar);
}
const PREM_HITS = [[0.3, 'logo', 'bell', { pitch: 'E5' }], ...PREM.slice(1).map(([b]) => [b - 1, 'xfade', 'whoosh', { len: 1.2, from: 300, to: 900 }]), [20.4, 'end', 'bell', { pitch: 'A5' }]];

// ================================================================ 3. VOICE-OVER (captions, one scene per spoken line)
function voScene(ctx, i, s, IMG, t) {
  const k = sp(s, SPRING.gentle);
  switch (i) {
    case 0: {   // question over a dimmed wall
      cover(ctx, IMG.wall, 0, 0, W, H, { zoom: 1.2 * 1.05 ** s, fx: 0.5, fy: 0.5 }); ctx.fillStyle = 'rgba(7,26,58,0.78)'; ctx.fillRect(0, 0, W, H);
      word(ctx, 'RELIABLE', W / 2, H * 0.36, P ? 150 : 130, C.white, sp(s - 0.3, SPRING.bouncy), { track: 6 });
      word(ctx, 'PEPTIDE SUPPLIER?', W / 2, H * 0.36 + (P ? 140 : 120), P ? 100 : 86, C.blueHi, sp(s - 0.6, SPRING.bouncy), { track: 4 });
      break; }
    case 1: bgBlue(ctx, t, 1.2); logo(ctx, IMG, W / 2, H * 0.38, P ? 560 : 420, sp(s, SPRING.bouncy));
      word(ctx, 'PEPTIDE SOURCE FACTORY', W / 2, H * 0.38 + (P ? 390 : 300), P ? 74 : 60, C.white, sp(s - 0.9), { track: 4 }); break;
    case 2: bgBlue(ctx, t, 0.7);
      photo(ctx, IMG.rows, P ? 60 : W * 0.25, P ? H * 0.17 : H * 0.08, P ? W - 120 : W * 0.5, P ? H * 0.47 : H * 0.62, { zoom: 1.05 * 1.08 ** s, fy: 0.5 });
      chip(ctx, '10 VIALS PER BOX', W / 2, P ? H * 0.68 : H * 0.76, P ? 48 : 40, { fill: C.blue, ink: '#fff', k: sp(s - 1.2, SPRING.bouncy) }); break;
    case 3: bgBlue(ctx, t, 0.7);
      photo(ctx, IMG.colors, P ? 60 : W * 0.25, P ? H * 0.17 : H * 0.08, P ? W - 120 : W * 0.5, P ? H * 0.47 : H * 0.62, { zoom: 1.08, fy: lerp(0, 1, E.inOutSine(clamp(s / 4))) });
      chip(ctx, 'COLOUR-CODED · LABELLED', W / 2, P ? H * 0.68 : H * 0.76, P ? 44 : 36, { stroke: C.blueHi, ink: C.blueHi, k: sp(s - 0.8, SPRING.bouncy) }); break;
    case 4: bgBlue(ctx, t, 1.5);
      word(ctx, '99%', W / 2, H * 0.43, P ? 400 : 320, C.white, sp(s - 0.2, SPRING.bouncy), { glow: 'rgba(74,163,255,0.9)', track: 4 });
      word(ctx, 'PURITY', W / 2, H * 0.43 + (P ? 150 : 120), P ? 120 : 100, C.blueHi, sp(s - 0.6), { track: 16 }); break;
    case 5: bgBlue(ctx, t, 0.7);
      photo(ctx, IMG.table, 40, P ? H * 0.22 : H * 0.12, W - 80, P ? H * 0.36 : H * 0.56, { zoom: 1.05 * 1.06 ** s, fx: lerp(0.2, 0.8, clamp(s / 3)) });
      chip(ctx, 'WORLDWIDE WHOLESALE', W / 2, P ? H * 0.66 : H * 0.76, P ? 46 : 38, { fill: C.blue, ink: '#fff', k: sp(s - 0.8, SPRING.bouncy) }); break;
    case 6: bgBlue(ctx, t, 1);
      word(ctx, 'OPEN 24/7', W / 2, H * 0.33, P ? 150 : 130, C.white, sp(s - 0.1, SPRING.bouncy), { track: 6 });
      waButton(ctx, W / 2, H * 0.33 + (P ? 200 : 170), sp(s - 1.4, SPRING.bouncy)); break;
    default: bgBlue(ctx, t, 1); logo(ctx, IMG, W / 2, H * 0.3, P ? 420 : 300, sp(s, SPRING.bouncy));
      word(ctx, 'PEPTIDE LAB', W / 2, H * 0.3 + (P ? 320 : 230), P ? 90 : 72, C.white, sp(s - 0.4), { track: 6 });
      waButton(ctx, W / 2, H * 0.3 + (P ? 460 : 340), sp(s - 0.9, SPRING.bouncy), P ? 60 : 50);
      ruo(ctx, prog(s, 0.8, 1.4));
  }
}
function captions(ctx, tt) {
  const l = VO.lines.find((l) => tt >= l.t0 - 0.05 && tt <= l.t0 + l.dur + 0.15); if (!l) return;
  const chunks = []; let cur = [];
  l.words.forEach((w) => { cur.push(w); if (cur.length >= 3 || cur.map((x) => x.w).join(' ').length > 18 || /[.,:?!]$/.test(w.w)) { chunks.push(cur); cur = []; } });
  if (cur.length) chunks.push(cur);
  let ci = chunks.findIndex((c, i) => tt < (chunks[i + 1]?.[0].t ?? Infinity)); if (ci < 0) ci = chunks.length - 1;
  const ch = chunks[ci], size = P ? 80 : 64, y = P ? H * 0.8 : H * 0.92;
  const k = spring(tt - ch[0].t, { stiffness: 500, damping: 26 });
  ctx.save(); ctx.font = font(size, 700, D); ctx.letterSpacing = '2px';
  const str = ch.map((w) => w.w).join(' '), tw = ctx.measureText(str).width, sc = Math.min(1, (S.w + 40) / tw) * lerp(0.85, 1, clamp(k));
  ctx.translate(W / 2, y); ctx.scale(sc, sc);
  let x = -tw / 2;
  ch.forEach((w) => {
    const on = tt >= w.t;
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineJoin = 'round'; ctx.textAlign = 'left';
    ctx.strokeText(w.w, x, 0); ctx.fillStyle = on ? (tt - w.t < 0.25 ? C.blueHi : '#fff') : 'rgba(255,255,255,0.55)'; ctx.fillText(w.w, x, 0);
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
  captions(ctx, t);
}
const VO_HITS = VO ? [[toBeat(0.05), 'open', 'impact'], ...VO.lines.slice(1).map((l) => [toBeat(l.t0 - 0.15), 'cut', 'whoosh', { len: 0.3, from: 1800, to: 600 }])] : [];

// ---------------------------------------------------------------- harness
M.film({
  fonts: [font(100, 700, D), font(40, 500, UI), font(40, 700, UI)],
  images: Object.fromEntries(['logo', 'wall', 'colors', 'rt20', 'desk', 'table', 'rows'].map((k) => [k, `assets/${k}.png`])),
  hits: V === 'hype' ? HYPE_HITS : V === 'premium' ? PREM_HITS : VO_HITS,
  samples: V === 'hype' ? 12 : 16,
  draw(ctx, u, t, IMG) { (V === 'hype' ? drawHype : V === 'premium' ? drawPremium : drawVO)(ctx, t, IMG); },
  post(ctx, u, t) { grain(ctx, t, V === 'premium' ? 0.05 : 0.03); },
});
