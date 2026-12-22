// Wholesale Boxes 99% (Telegram group): "Order 10 boxes = FREE shipping" promo.
// Navy + gold like the group logo. Pure function of time on a 120 bpm grid, 40 beats (20 s).
// Real photo of the labelled boxes; prices from the group's own 2026 price list.
import * as M from './lib/motion.js';
const { W, H, FORMAT, E, TAU, prog, lerp, clamp, spring, SPRING, font, text, rrect, fitSize, hash01 } = M;

const BJ = await fetch('beats.json').then((r) => r.json());
const P = FORMAT.portrait, S = FORMAT.safe;
const STACK = H >= W * 0.95;   // portrait and square: photo above text
const C = { navy: '#0a1838', deep: '#050c22', mid: '#13285a', gold: '#e9b23a', goldHi: '#ffe08a', goldLo: '#a8741a', white: '#f6f3ea', mute: '#9fb0d0', red: '#ff5a5a' };
const UI = 'UI', SF = 'Serif';
const sp = (t, cfg = SPRING.snappy) => spring(t, cfg);
const sec = (b) => b * BJ.period;

// ---------------------------------------------------------------- helpers
function goldFill(ctx, x0, x1, t = 0) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0), o = (t * 0.35) % 1;
  g.addColorStop(0, C.goldLo); g.addColorStop(clamp(o * 0.8 + 0.05), C.goldHi); g.addColorStop(clamp(o * 0.8 + 0.2), C.gold); g.addColorStop(1, C.goldLo);
  return g;
}
function say(ctx, str, cx, cy, size, col, k = 1, { f = UI, w8 = 800, track = 0, max = S.w, t = 0, rise = 0.35 } = {}) {
  if (k <= 0) return 0;
  const s = Math.min(size, fitSize(ctx, str, w8, f, max, size, track / size));
  ctx.save(); ctx.globalAlpha = clamp(k * 1.4);
  ctx.translate(cx, cy + (1 - clamp(k)) * s * rise);
  ctx.font = font(s, w8, f); ctx.letterSpacing = `${track}px`;
  if (col === 'gold') { const w = ctx.measureText(str).width; col = goldFill(ctx, -w / 2, w / 2, t); }
  ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.fillText(str, 0, 0);
  ctx.letterSpacing = '0px'; ctx.restore();
  return s;
}
function bg(ctx, t, glow = 1, gy = 0.45) {
  ctx.fillStyle = C.deep; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * gy, 0, W / 2, H * gy, Math.max(W, H) * 0.7);
  g.addColorStop(0, `rgba(36,70,150,${0.85 * glow})`); g.addColorStop(0.5, 'rgba(14,32,80,0.6)'); g.addColorStop(1, 'rgba(5,12,34,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.save();
  for (let i = 0; i < 60; i++) {   // gold sparkles drifting up
    const z = 0.3 + 0.7 * hash01(i, 21);
    const x = (hash01(i, 22) * W + Math.sin(t * 0.7 + i) * 24) % W;
    const y = (hash01(i, 23) * H - t * 30 * z + H * 4) % H;
    ctx.globalAlpha = 0.1 + 0.4 * z * (0.5 + 0.5 * Math.sin(t * 2.2 + i));
    ctx.beginPath(); ctx.arc(x, y, 1 + 2.2 * z, 0, TAU); ctx.fillStyle = C.goldHi; ctx.fill();
  }
  ctx.restore();
}
function hairline(ctx, cx, cy, w, k) {
  if (k <= 0) return;
  const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, 'rgba(233,178,58,0)'); g.addColorStop(0.5, C.gold); g.addColorStop(1, 'rgba(233,178,58,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - w / 2 * k, cy - 1.5, w * k, 3);
}
// isometric gold box (the logo's icon); s = width
function box(ctx, cx, cy, s, k = 1, t = 0) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  const w = s / 2, h = s * 0.29, d = s * 0.5;
  const top = [[0, -h * 2], [w, -h], [0, 0], [-w, -h]];
  const poly = (pts, fill) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); };
  poly(top, goldFill(ctx, -w, w, t));
  poly([[-w, -h], [0, 0], [0, d], [-w, d - h]], C.goldLo);
  poly([[w, -h], [0, 0], [0, d], [w, d - h]], '#c98d22');
  ctx.fillStyle = 'rgba(255,240,200,0.35)'; ctx.fillRect(-s * 0.06, -h * 1.5, s * 0.12, h * 0.9);   // tape
  ctx.restore();
}
// the group logo, drawn: navy medallion, gold ring, box, 99%, PURITY, WHOLESALE BOXES
function medallion(ctx, cx, cy, r, u0, u, t) {
  const kc = E.outBack(prog(u, u0, u0 + 1.2), 1.2);
  if (kc <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(kc, kc);
  const g = ctx.createRadialGradient(0, -r * 0.3, 0, 0, 0, r);
  g.addColorStop(0, '#1c3b7e'); g.addColorStop(1, C.navy);
  ctx.shadowColor = 'rgba(233,178,58,0.35)'; ctx.shadowBlur = r * 0.35;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = g; ctx.fill(); ctx.shadowBlur = 0;
  const ring = E.inOutCubic(prog(u, u0 + 0.3, u0 + 1.8));
  ctx.lineWidth = r * 0.018; ctx.strokeStyle = C.gold;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.9, -Math.PI / 2, -Math.PI / 2 + TAU * ring); ctx.stroke();
  ctx.restore();
  ctx.save(); ctx.translate(cx, cy); ctx.scale(kc, kc);
  box(ctx, 0, -r * 0.5, r * 0.42, E.outBack(prog(u, u0 + 0.6, u0 + 1.4), 1.6), t);
  ctx.restore();
  const k2 = sp(sec(u - u0 - 1), SPRING.bouncy) * kc;
  say(ctx, '99%', cx, cy + r * 0.2, r * 0.62, 'gold', k2, { w8: 900, t, rise: 0, max: r * 1.5 });
  say(ctx, 'PURITY', cx, cy + r * 0.38, r * 0.12, C.white, E.outCubic(prog(u, u0 + 1.4, u0 + 2.2)) * kc, { track: r * 0.04, max: r * 1.2 });
  hairline(ctx, cx, cy + r * 0.47, r * 1.0 * kc, E.outCubic(prog(u, u0 + 1.6, u0 + 2.4)));
  say(ctx, 'WHOLESALE BOXES', cx, cy + r * 0.6, r * 0.09, 'gold', E.outCubic(prog(u, u0 + 1.8, u0 + 2.6)) * kc, { track: r * 0.02, max: r * 1.0, t });
}
function chip(ctx, label, cx, cy, size, { fill, ink, stroke, k = 1 }) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.font = font(size, 800, UI); ctx.letterSpacing = '2px';
  const w = Math.min(ctx.measureText(label).width + size * 1.6, S.w), h = size * 2;
  rrect(ctx, -w / 2, -h / 2, w, h, h / 2);
  if (fill) { ctx.fillStyle = fill === 'gold' ? goldFill(ctx, -w / 2, w / 2) : fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 3);
  ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = '0px'; ctx.restore();
}
function truck(ctx, cx, cy, s) {   // simple flat truck icon, s = length
  ctx.save(); ctx.translate(cx, cy);
  ctx.fillStyle = goldFill(ctx, -s / 2, s / 2);
  rrect(ctx, -s / 2, -s * 0.34, s * 0.62, s * 0.36, s * 0.03); ctx.fill();
  ctx.beginPath(); ctx.moveTo(s * 0.14, -s * 0.24); ctx.lineTo(s * 0.36, -s * 0.24); ctx.lineTo(s * 0.5, -s * 0.08); ctx.lineTo(s * 0.5, s * 0.02); ctx.lineTo(s * 0.14, s * 0.02); ctx.closePath(); ctx.fill();
  ctx.fillStyle = C.deep; ctx.fillRect(s * 0.2, -s * 0.2, s * 0.13, s * 0.1);
  for (const x of [-s * 0.3, s * 0.34]) { ctx.beginPath(); ctx.arc(x, s * 0.06, s * 0.08, 0, TAU); ctx.fillStyle = C.deep; ctx.fill(); ctx.lineWidth = s * 0.03; ctx.strokeStyle = C.goldHi; ctx.stroke(); }
  ctx.restore();
  ctx.save(); ctx.globalAlpha = 0.5; ctx.fillStyle = C.goldHi;   // speed lines
  for (let i = 0; i < 3; i++) ctx.fillRect(cx - s * (0.75 + i * 0.12), cy - s * (0.26 - i * 0.12), s * (0.22 - i * 0.04), s * 0.025);
  ctx.restore();
}
function grain(ctx, t, a = 0.03) {
  const f = Math.floor(t * 30);
  ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 800; i++) { ctx.fillStyle = hash01(i + 99, f) > 0.5 ? '#fff' : '#000'; ctx.fillRect(hash01(i, f + 1) * W, hash01(i + 7777, f + 3) * H, 3, 3); }
  ctx.restore();
}

// ---------------------------------------------------------------- scenes (start beat, painter)
function sLogo(ctx, u, t) {
  bg(ctx, t, 1, 0.42);
  const r = P ? 420 : 250, my = H * (P ? 0.44 : 0.42);
  medallion(ctx, W / 2, my, r, 0.2, u, t);
  say(ctx, 'NEW DEAL', W / 2, my + r + (P ? 170 : 90), P ? 110 : 70, 'gold', sp(sec(u - 3), SPRING.bouncy), { w8: 900, t, rise: 0 });
  if (P) say(ctx, 'IN THE GROUP', W / 2, my + r + 250, 50, C.white, E.outCubic(prog(u, 3.4, 4.2)), { track: 10 });
}
function sCount(ctx, u, t) {
  bg(ctx, t, 0.9, 0.55);
  const s0 = 6.3, n = Math.min(10, Math.floor(clamp((u - s0) / 0.42, 0, 10)));
  say(ctx, 'ORDER', W / 2, P ? S.y + 170 : 130, P ? 120 : 92, C.white, E.outCubic(prog(u, 6, 6.8)), { w8: 900, track: 6 });
  const cols = 5, bw = P ? 150 : 120, gx = P ? 175 : 150, gy = P ? 175 : 140, oy = H * (P ? 0.44 : 0.47);
  for (let i = 0; i < 10; i++) {
    const r = Math.floor(i / cols), c = i % cols, x = W / 2 + (c - 2) * gx, y = oy + (r - 0.5) * gy;
    const k = sp(sec(u - s0 - i * 0.42), SPRING.bouncy);
    box(ctx, x, y - (1 - clamp(k)) * 80, bw, clamp(k, 0, 1.2), t + i * 0.1);
  }
  const k = sp(sec(u - s0), SPRING.snappy);
  // number + word as one centred group, measured so "10" never runs into "BOXES"
  const num = String(Math.max(1, n)), word = n === 1 ? 'BOX' : 'BOXES', ns = P ? 230 : 170, ws = P ? 110 : 84, gap = P ? 30 : 22, yN = H * (P ? 0.7 : 0.82);
  ctx.font = font(ns, 900, UI); const nw = ctx.measureText('10').width; ctx.font = font(ws, 900, UI); const ww = ctx.measureText('BOXES').width;
  const x0 = W / 2 - (nw + gap + ww) / 2;
  say(ctx, num, x0 + nw / 2, yN, ns, 'gold', k, { w8: 900, t, rise: 0, max: 600 });
  say(ctx, word, x0 + nw + gap + ww / 2, yN, ws, C.white, k, { w8: 900, rise: 0, max: 600 });
}
function sFree(ctx, u, t) {
  bg(ctx, t, 1.25, 0.5);
  const yC = H * (P ? 0.36 : 0.3);
  // the old shipping price, struck through
  const k0 = E.outCubic(prog(u, 12, 12.6));
  const s = say(ctx, 'SHIPPING $100', W / 2, yC, P ? 90 : 70, C.mute, k0, { w8: 800 });
  if (s) {
    ctx.font = font(s, 800, UI); const w = ctx.measureText('SHIPPING $100').width, kk = E.inOutCubic(prog(u, 12.8, 13.3));
    ctx.save(); ctx.translate(W / 2, yC - s * 0.32); ctx.rotate(-0.06); ctx.fillStyle = C.red; ctx.fillRect(-w / 2 - 14, -5, (w + 28) * kk, 10); ctx.restore();
  }
  const kf = sp(sec(u - 13.6), SPRING.bouncy);
  say(ctx, 'FREE', W / 2, H * (P ? 0.53 : 0.56), P ? 330 : 250, 'gold', kf, { w8: 900, t, rise: 0 });
  say(ctx, 'SHIPPING', W / 2, H * (P ? 0.53 : 0.56) + (P ? 130 : 100), P ? 120 : 90, C.white, sp(sec(u - 14.1), SPRING.snappy), { w8: 900, track: 10, rise: 0 });
  const kt = prog(u, 14.6, 17.6), tx = lerp(-300, W + 300, E.inOutSine(kt));
  if (kt > 0 && kt < 1) truck(ctx, tx, H * (P ? 0.74 : 0.86), P ? 300 : 210);
  say(ctx, 'ON 10+ BOXES', W / 2, H * (P ? 0.82 : 0.94) - (P ? 0 : 10), P ? 56 : 40, C.goldHi, E.outCubic(prog(u, 15, 15.8)), { track: 6 });
}
function sPhoto(ctx, u, t, IMG) {
  bg(ctx, t, 1, 0.42);
  const img = IMG.boxes, s = u - 18, k = E.outCubic(clamp(s / 1.2));
  const fw = P ? S.w : STACK ? W * 0.6 : W * 0.56, fh = fw * img.height / img.width, fx = STACK ? W / 2 : W * 0.33, fy = H * (P ? 0.38 : STACK ? 0.3 : 0.5);
  ctx.save(); ctx.globalAlpha = k; ctx.translate(fx, fy + (1 - k) * 120);
  ctx.shadowColor = 'rgba(233,178,58,0.4)'; ctx.shadowBlur = 70; rrect(ctx, -fw / 2, -fh / 2, fw, fh, 34); ctx.fillStyle = C.navy; ctx.fill(); ctx.shadowBlur = 0;
  ctx.save(); rrect(ctx, -fw / 2, -fh / 2, fw, fh, 34); ctx.clip();
  const z = lerp(1.04, 1.16, clamp(s / 8));   // slow push-in
  ctx.drawImage(img, -fw / 2 * z, -fh / 2 * z, fw * z, fh * z); ctx.restore();
  ctx.lineWidth = 5; ctx.strokeStyle = C.gold; rrect(ctx, -fw / 2, -fh / 2, fw, fh, 34); ctx.stroke();
  ctx.restore();
  const tx = STACK ? W / 2 : W * 0.78, ty = STACK ? fy + fh / 2 + (P ? 160 : 100) : H * 0.36, mx = STACK ? S.w : W * 0.38;
  say(ctx, 'Labelled boxes', tx, ty, P ? 120 : 72, C.white, E.outCubic(prog(u, 19, 19.8)), { f: SF, w8: 700, max: mx });
  say(ctx, '10 VIALS PER BOX', tx, ty + (P ? 80 : 64), P ? 44 : 32, 'gold', E.outCubic(prog(u, 19.6, 20.4)), { track: 6, max: mx, t });
  const ck = (b) => sp(sec(u - b), SPRING.bouncy);
  chip(ctx, '99% PURITY', tx, ty + (P ? 190 : 150), P ? 40 : 30, { stroke: C.gold, ink: C.goldHi, k: ck(21) });
  chip(ctx, 'SENT THE NEXT DAY', tx, ty + (P ? 300 : 240), P ? 40 : 30, { fill: 'gold', ink: C.deep, k: ck(22) });
  chip(ctx, 'COAs AVAILABLE', tx, ty + (P ? 410 : 330), P ? 40 : 30, { stroke: C.gold, ink: C.goldHi, k: ck(23) });
}
function sPrices(ctx, u, t) {
  bg(ctx, t, 1, 0.5);
  say(ctx, 'BOX PRICES', W / 2, P ? S.y + 230 : 140, P ? 60 : 40, C.goldHi, E.outCubic(prog(u, 26, 26.6)), { track: 12 });
  const rows = [['Tirzepatide', '$42'], ['Retatrutide', '$51'], ['Semaglutide', '$63'], ['BPC 157', '$45']];
  const lh = P ? 250 : 140, y0 = H * (P ? 0.3 : 0.33);
  rows.forEach(([n, p], i) => {
    const k = E.outCubic(prog(u, 26.4 + i * 0.5, 27.2 + i * 0.5)), y = y0 + i * lh, x = P ? 0 : 0;
    ctx.save(); ctx.globalAlpha = k; ctx.translate((1 - k) * -80, 0);
    const pw = P ? S.w : W * 0.62, l = W / 2 - pw / 2;
    rrect(ctx, l, y - lh * 0.36, pw, lh * 0.74, 28); ctx.fillStyle = 'rgba(19,40,90,0.85)'; ctx.fill(); ctx.strokeStyle = 'rgba(233,178,58,0.5)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.font = font(P ? 66 : 48, 800, UI); ctx.fillStyle = C.white; ctx.textAlign = 'left'; ctx.fillText(n, l + 40, y + (P ? 22 : 16));
    ctx.font = font(P ? 34 : 26, 700, UI); ctx.fillStyle = C.mute; ctx.textAlign = 'right'; ctx.fillText('from', l + pw - (P ? 210 : 160), y + (P ? 20 : 14));
    ctx.font = font(P ? 76 : 56, 900, UI); ctx.fillStyle = goldFill(ctx, l + pw - 200, l + pw, t); ctx.fillText(p, l + pw - 40, y + (P ? 26 : 18));
    ctx.restore(); void x;
  });
  say(ctx, '161 PRODUCTS · 10 VIALS PER BOX', W / 2, y0 + 4 * lh - (P ? 40 : 30), P ? 44 : 30, C.white, E.outCubic(prog(u, 28.8, 29.6)), { track: 4 });
}
function sEnd(ctx, u, t) {
  bg(ctx, t, 1.1, 0.35);
  const r = P ? 270 : 140, cy = H * (P ? 0.24 : 0.24);
  medallion(ctx, W / 2, cy, r, 32, u, t);
  const y = cy + r + (P ? 190 : 80);
  say(ctx, 'ORDER 10 BOXES', W / 2, y, P ? 112 : 76, C.white, sp(sec(u - 33.2), SPRING.snappy), { w8: 900, rise: 0.2 });
  say(ctx, '= FREE SHIPPING', W / 2, y + (P ? 130 : 82), P ? 112 : 76, 'gold', sp(sec(u - 33.8), SPRING.bouncy), { w8: 900, t, rise: 0.2 });
  chip(ctx, 'ORDER IN THE BOT', W / 2, y + (P ? 340 : 190), P ? 54 : 36, { fill: 'gold', ink: C.deep, k: sp(sec(u - 34.6), SPRING.bouncy) });
  say(ctx, '@Wholesalekillerbot', W / 2, y + (P ? 490 : 275), P ? 66 : 42, C.white, E.outCubic(prog(u, 35, 35.8)), { w8: 700 });
  say(ctx, 'or type /pricelist in the group', W / 2, y + (P ? 570 : 325), P ? 42 : 28, C.mute, E.outCubic(prog(u, 35.5, 36.3)), { w8: 500 });
  ctx.save(); ctx.globalAlpha = 0.8 * E.outCubic(prog(u, 36, 36.8));
  text(ctx, 'Free shipping on orders of 10+ boxes · for research use only', W / 2, P ? H - S.y + 20 : H - 46, font(P ? 28 : 22, 500, UI), C.mute, 'center');
  ctx.restore();
}
const SCENES = [[0, sLogo], [6, sCount], [12, sFree], [18, sPhoto], [26, sPrices], [32, sEnd]];

const HITS = [
  [0.2, 'medallion', 'impact'], [0.8, 'box', 'thud'], [1.2, '99', 'pop', { pitch: 'E6' }], [3, 'deal', 'bell', { pitch: 'A5' }],
  [6, 'order', 'impact'], ...Array.from({ length: 10 }, (_, i) => [6.3 + i * 0.42, `box ${i + 1}`, 'tick']), [10.5, 'ten', 'pop', { pitch: 'A5' }],
  [12, 'shipping', 'thud'], [12.8, 'strike', 'whoosh', { len: 0.3, from: 3000, to: 800 }], [13.6, 'free', 'impact'], [14.6, 'truck', 'whoosh', { len: 1.4, from: 600, to: 2400 }],
  [18, 'photo', 'impact'], [21, 'chip', 'pop', { pitch: 'E6' }], [22, 'chip', 'pop', { pitch: 'A5' }], [23, 'chip', 'pop', { pitch: 'E6' }],
  [26, 'prices', 'impact'], [26.4, 'row', 'tick'], [26.9, 'row', 'tick'], [27.4, 'row', 'tick'], [27.9, 'row', 'tick'],
  [32, 'end', 'impact'], [33.8, 'free', 'bell', { pitch: 'A5' }], [34.6, 'cta', 'pop', { pitch: 'E6' }],
];

M.film({
  fonts: [font(100, 700, SF), font(40, 500, UI), font(40, 800, UI)],
  images: { boxes: 'assets/boxes.jpg' },
  hits: HITS,
  samples: 16,
  draw(ctx, u, t, IMG) {
    let i = 0; while (i + 1 < SCENES.length && u >= SCENES[i + 1][0]) i++;
    const [b0, fn] = SCENES[i];
    const into = clamp((u - b0) / 0.6), punch = lerp(1.06, 1, E.outCubic(into));
    if (i > 0 && into < 1) {
      const prev = SCENES[i - 1][1];
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(lerp(1, 1.12, into), lerp(1, 1.12, into)); ctx.translate(-W / 2, -H / 2); prev(ctx, u, t, IMG); ctx.restore();
      ctx.save(); ctx.globalAlpha = E.outCubic(into);
    } else ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(punch, punch); ctx.translate(-W / 2, -H / 2);
    fn(ctx, u, t, IMG); ctx.restore();
  },
  post(ctx, u, t) { grain(ctx, t); },
});
