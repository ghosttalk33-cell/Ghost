// HG Peptide (hg.hgpep.com): one English promo, black / ivory / gold like the site.
// Pure function of time on a 120 bpm grid. Copy, prices and product shots from the site (Dec 2026).
// Products are display images; the site states they are supplied without labels, so the end card says so.
import * as M from './lib/motion.js';
const { W, H, FORMAT, E, TAU, prog, lerp, clamp, spring, SPRING, font, text, rrect, fitSize, hash01 } = M;

const BJ = await fetch('beats.json').then((r) => r.json());
const P = FORMAT.portrait, S = FORMAT.safe;
const C = { ink: '#0d0e11', char: '#16181d', ivory: '#fbf8f1', cream: '#f3ecdc', gold: '#c9a24a', goldHi: '#ecd391', goldLo: '#8a6a2b', mute: '#8f8a80', grey: '#5d5b57' };
const SF = 'Serif', UI = 'UI';
const sp = (t, cfg = SPRING.snappy) => spring(t, cfg);
const toBeat = (s) => (s - BJ.offset) / BJ.period;
const sec = (b) => b * BJ.period;
const TR = ['TR5', 'TR10', 'TR15', 'TR20', 'TR30', 'TR40', 'TR50', 'TR60', 'TR100'];
const TRMG = [5, 10, 15, 20, 30, 40, 50, 60, 100];

// ---------------------------------------------------------------- drawing helpers
function goldFill(ctx, x0, x1, t = 0) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  const o = ((t * 0.35) % 1);
  g.addColorStop(0, C.goldLo); g.addColorStop(clamp(o * 0.8 + 0.05), C.goldHi); g.addColorStop(clamp(o * 0.8 + 0.2), C.gold); g.addColorStop(1, C.goldLo);
  return g;
}
function say(ctx, str, cx, cy, size, col, k = 1, { f = SF, w8 = 700, track = 0, max = S.w, align = 'center', t = 0, rise = 0.35 } = {}) {
  if (k <= 0) return;
  const s = Math.min(size, fitSize(ctx, str, w8, f, max, size, track / size));
  ctx.save(); ctx.globalAlpha = clamp(k * 1.4);
  ctx.translate(cx, cy + (1 - clamp(k)) * s * rise);
  ctx.font = font(s, w8, f); ctx.letterSpacing = `${track}px`;
  if (col === 'gold') { const w = ctx.measureText(str).width; col = goldFill(ctx, -w / 2, w / 2, t); }
  ctx.fillStyle = col; ctx.textAlign = align; ctx.fillText(str, 0, 0);
  ctx.letterSpacing = '0px'; ctx.restore();
  return s;
}
function dark(ctx, t, glow = 1, gy = 0.45) {
  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * gy, 0, W / 2, H * gy, Math.max(W, H) * 0.65);
  g.addColorStop(0, `rgba(201,162,74,${0.16 * glow})`); g.addColorStop(0.45, `rgba(60,48,25,${0.12 * glow})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // drifting gold dust
  ctx.save();
  for (let i = 0; i < 70; i++) {
    const z = 0.3 + 0.7 * hash01(i, 11);
    const x = (hash01(i, 12) * W + t * 14 * z + Math.sin(t * 0.6 + i) * 20) % W;
    const y = (hash01(i, 13) * H - t * 22 * z + H * 4) % H;
    ctx.globalAlpha = 0.12 + 0.35 * z * (0.5 + 0.5 * Math.sin(t * 2 + i));
    ctx.beginPath(); ctx.arc(x, y, 1 + 2.4 * z, 0, TAU); ctx.fillStyle = C.goldHi; ctx.fill();
  }
  ctx.restore();
}
function ivory(ctx) {
  ctx.fillStyle = C.ivory; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * 0.45, 0, W / 2, H * 0.45, Math.max(W, H) * 0.7);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(226,210,176,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function hairline(ctx, cx, cy, w, k, col = C.gold) {
  if (k <= 0) return;
  ctx.save(); const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, 'rgba(201,162,74,0)'); g.addColorStop(0.5, col); g.addColorStop(1, 'rgba(201,162,74,0)');
  ctx.fillStyle = g; ctx.fillRect(cx - w / 2 * k, cy - 1.5, w * k, 3); ctx.restore();
}
// a cut-out vial with a warm backlight, a floor reflection and an optional light sweep
function vial(ctx, img, cx, cy, h, k = 1, { sweep = -1, glow = 1, refl = true } = {}) {
  if (k <= 0 || !img) return;
  const w = h * img.width / img.height;
  ctx.save(); ctx.globalAlpha = clamp(k);
  if (glow > 0) {
    const g = ctx.createRadialGradient(cx, cy - h * 0.05, 0, cx, cy - h * 0.05, h * 0.7);
    g.addColorStop(0, `rgba(236,211,145,${0.32 * glow})`); g.addColorStop(1, 'rgba(236,211,145,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - h, cy - h, 2 * h, 2 * h);
  }
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  if (refl) {
    ctx.save(); ctx.globalAlpha = 0.18 * clamp(k); ctx.translate(cx, cy + h / 2); ctx.scale(1, -0.35);
    ctx.drawImage(img, -w / 2, -h, w, h); ctx.restore();
    const f = ctx.createLinearGradient(0, cy + h / 2, 0, cy + h / 2 + h * 0.36);
    f.addColorStop(0, 'rgba(13,14,17,0)'); f.addColorStop(1, 'rgba(13,14,17,1)');
    ctx.fillStyle = f; ctx.fillRect(cx - w, cy + h / 2, 2 * w, h * 0.37);
  }
  if (sweep >= 0 && sweep <= 1) {      // diagonal light passing across the glass, clipped to the vial
    const c = document.createElement('canvas');
    c.width = Math.ceil(w); c.height = Math.ceil(h); const x = c.getContext('2d');
    x.drawImage(img, 0, 0, w, h); x.globalCompositeOperation = 'source-in';
    const sx = lerp(-w, w * 2, sweep), g = x.createLinearGradient(sx - w * 0.35, 0, sx + w * 0.35, h * 0.3);
    g.addColorStop(0, 'rgba(255,240,200,0)'); g.addColorStop(0.5, 'rgba(255,240,200,0.55)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(c, cx - w / 2, cy - h / 2); ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
}
function logo(ctx, IMG, cx, cy, w, k = 1) {   // raster logo on ivory; multiply makes its white backdrop vanish
  if (k <= 0) return;
  const h = w * IMG.logo.height / IMG.logo.width;
  ctx.save(); ctx.globalAlpha = clamp(k); ctx.globalCompositeOperation = 'multiply';
  ctx.translate(cx, cy); ctx.scale(lerp(0.9, 1, clamp(k)), lerp(0.9, 1, clamp(k)));
  ctx.drawImage(IMG.logo, -w / 2, -h / 2, w, h); ctx.restore();
}
function chip(ctx, label, cx, cy, size, { fill, ink, stroke, k = 1 }) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.font = font(size, 700, UI); ctx.letterSpacing = '2px';
  const w = ctx.measureText(label).width + size * 1.6, h = size * 2;
  rrect(ctx, -w / 2, -h / 2, w, h, h / 2);
  if (fill) { ctx.fillStyle = fill === 'gold' ? goldFill(ctx, -w / 2, w / 2) : fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 3);
  ctx.textBaseline = 'alphabetic'; ctx.letterSpacing = '0px'; ctx.restore();
}
function grain(ctx, t, a = 0.035) {
  const f = Math.floor(t * 30);
  ctx.save(); ctx.globalAlpha = a; ctx.globalCompositeOperation = 'overlay';
  for (let i = 0; i < 900; i++) { ctx.fillStyle = hash01(i + 99, f) > 0.5 ? '#fff' : '#000'; ctx.fillRect(hash01(i, f + 1) * W, hash01(i + 7777, f + 3) * H, 3, 3); }
  ctx.restore();
}

// ---------------------------------------------------------------- scenes (start beat, painter)
function sHook(ctx, u, t) {
  dark(ctx, t, 0.6);
  const L = P ? ['Ever paid for', 'peptides that', "didn't match", 'the promise?'] : ['Ever paid for peptides', "that didn't match", 'the promise?'];
  const size = P ? 130 : 96, lh = size * 1.15, y0 = H * 0.5 - (L.length - 1) * lh / 2;
  L.forEach((l, i) => say(ctx, l, W / 2, y0 + i * lh, size, i === L.length - 1 ? 'gold' : C.ivory, E.outCubic(prog(u, 0.3 + i * 0.9, 1.2 + i * 0.9)), { t }));
  hairline(ctx, W / 2, y0 + L.length * lh - lh * 0.4, P ? 520 : 600, E.outCubic(prog(u, 4.2, 5.2)));
}
function sPain(ctx, u, t) {
  dark(ctx, t, 0.4);
  const L = ['Low purity.', 'Underfilled vials.', 'Inconsistent batches.'], size = P ? 104 : 76, lh = size * 1.6;
  L.forEach((l, i) => {
    const k = E.outCubic(prog(u, 6 + i, 6.4 + i)), y = H * 0.5 + (i - 1) * lh;
    const s = say(ctx, l, W / 2, y, size, C.grey, k, { f: UI, w8: 700 });
    if (!s) return;
    ctx.font = font(s, 700, UI); const w = ctx.measureText(l).width, kk = E.inOutCubic(prog(u, 6.5 + i, 6.9 + i));
    ctx.fillStyle = C.gold; ctx.fillRect(W / 2 - w / 2 - 10, y - s * 0.32, (w + 20) * kk, 6);
  });
}
function sLogo(ctx, u, t, IMG) {
  ivory(ctx);
  const k = E.outBack(prog(u, 10, 11.2), 1.3), ly = H * (P ? 0.4 : 0.38);
  logo(ctx, IMG, W / 2, ly, P ? 820 : 600, k);
  say(ctx, 'HG PEPTIDE', W / 2, ly + (P ? 430 : 320), P ? 96 : 76, C.ink, E.outCubic(prog(u, 11, 12)), { f: UI, w8: 700, track: 10 });
  say(ctx, 'HIGH GRADE SUPPLY', W / 2, ly + (P ? 505 : 382), P ? 38 : 32, C.goldLo, E.outCubic(prog(u, 11.6, 12.6)), { f: UI, w8: 700, track: 12 });
  hairline(ctx, W / 2, ly + (P ? 545 : 412), P ? 600 : 500, E.outCubic(prog(u, 12, 13.4)), C.gold);
}
function sHero(ctx, u, t, IMG) {
  dark(ctx, t, 1.3, 0.42);
  const s = u - 16, rise = E.outCubic(clamp(s / 1.6));
  const vh = P ? 980 : 600, vy = H * (P ? 0.43 : 0.47) + (1 - rise) * 200;
  vial(ctx, IMG.cRT5, P ? W / 2 : W * 0.28, vy, vh * lerp(0.94, 1.02, clamp(s / 6)), rise, { sweep: prog(u, 17.5, 19.5) });
  const tx = P ? W / 2 : W * 0.7, ty = P ? H * 0.78 : H * 0.36;
  say(ctx, 'Retatrutide', tx, ty, P ? 120 : 92, C.ivory, E.outCubic(prog(u, 16.8, 17.8)), { max: P ? S.w : W * 0.44, t });
  say(ctx, '5MG × 10 VIALS', tx, ty + (P ? 80 : 70), P ? 40 : 32, C.mute, E.outCubic(prog(u, 17.3, 18.3)), { f: UI, track: 6, max: P ? S.w : W * 0.5 });
  const pk = sp(sec(u - 18.5), SPRING.bouncy);
  chip(ctx, '$28 / BOX', tx, ty + (P ? 190 : 170), P ? 52 : 44, { fill: 'gold', ink: C.ink, k: pk });
}
function sRange(ctx, u, t, IMG) {
  dark(ctx, t, 1.1, 0.5);
  const s = u - 22, n = TR.length, gap = P ? 250 : 210, vh = P ? 470 : 360;
  const pan = lerp(0, (n - 1) * gap, E.inOutSine(clamp(s / 5.5)));
  const focus = pan / gap;
  TR.forEach((k, i) => {
    const x = W / 2 + i * gap - pan, d = Math.abs(i - focus);
    if (x < -gap || x > W + gap) return;
    const sc = lerp(1.18, 0.78, clamp(d / 2));
    ctx.save(); ctx.globalAlpha = lerp(1, 0.45, clamp(d / 2));
    vial(ctx, IMG['c' + k], x, H * (P ? 0.45 : 0.5), vh * sc, E.outCubic(prog(u, 22 + i * 0.15, 22.6 + i * 0.15)), { glow: d < 0.6 ? 1 : 0, refl: true });
    ctx.restore();
  });
  const mg = TRMG[clamp(Math.round(focus), 0, n - 1)];
  say(ctx, 'Tirzepatide', W / 2, P ? S.y + 140 : 120, P ? 120 : 90, C.ivory, E.outCubic(prog(u, 22.2, 23.2)), { t });
  say(ctx, `${mg} MG`, W / 2, H * (P ? 0.72 : 0.83), P ? 150 : 100, 'gold', 1, { f: UI, w8: 700, track: 4, t, rise: 0 });
  say(ctx, '5 → 100 MG · 10 VIALS PER BOX · FROM $25', W / 2, H * (P ? 0.72 : 0.83) + (P ? 90 : 62), P ? 36 : 28, C.mute, E.outCubic(prog(u, 23, 24)), { f: UI, track: 3 });
}
function sCatalog(ctx, u, t) {
  dark(ctx, t, 1.2);
  const n = Math.round(125 * E.outCubic(prog(u, 28.1, 29.8)));
  say(ctx, String(n), W / 2, H * 0.47, P ? 380 : 300, 'gold', sp(sec(u - 28), SPRING.bouncy), { f: SF, t, rise: 0 });
  say(ctx, 'PRODUCTS IN THE CATALOG', W / 2, H * 0.47 + (P ? 110 : 90), P ? 46 : 38, C.ivory, E.outCubic(prog(u, 28.6, 29.4)), { f: UI, track: 8 });
  const names = 'Tirzepatide · Retatrutide · Tesamorelin · GHK-Cu · BPC-157 · TB-500 · MOTS-c · KPV · Ipamorelin · Selank · Semax · SS-31 · Epithalon · Cagrilintide · Mazdutide · ';
  ctx.save(); ctx.globalAlpha = 0.7 * E.outCubic(prog(u, 28.8, 29.8)); ctx.font = font(P ? 34 : 28, 500, UI);
  const w = ctx.measureText(names).width, x = -((t * 140) % w);
  ctx.fillStyle = C.mute; ctx.textAlign = 'left';
  for (let i = 0; i < 3; i++) ctx.fillText(names, x + i * w, H * 0.47 + (P ? 210 : 170));
  ctx.restore();
}
function sGuarantee(ctx, u, t) {
  ivory(ctx);
  say(ctx, 'HG QUALITY PROMISE', W / 2, H * (P ? 0.27 : 0.2), P ? 38 : 32, C.goldLo, E.outCubic(prog(u, 32.1, 33)), { f: UI, track: 12 });
  say(ctx, 'Up to', W / 2, H * (P ? 0.36 : 0.32), P ? 90 : 72, C.ink, E.outCubic(prog(u, 32.3, 33.2)));
  say(ctx, '10×', W / 2, H * (P ? 0.53 : 0.56), P ? 360 : 270, 'gold', sp(sec(u - 32.8), SPRING.bouncy), { t, rise: 0 });
  say(ctx, 'compensation*', W / 2, H * (P ? 0.61 : 0.67), P ? 90 : 70, C.ink, E.outCubic(prog(u, 33.6, 34.5)));
  ctx.save(); ctx.globalAlpha = E.outCubic(prog(u, 34.5, 35.5));
  const fine = P ? ['*If a verifiable third-party lab confirms a tested', 'batch fails the agreed specification.', 'Quality guarantee terms apply.'] : ['*If a verifiable third-party lab confirms a tested batch fails', 'the agreed specification. Quality guarantee terms apply.'];
  fine.forEach((l, i) => text(ctx, l, W / 2, H * (P ? 0.69 : 0.77) + i * (P ? 46 : 38), font(P ? 32 : 27, 500, UI), C.grey, 'center'));
  ctx.restore();
}
function sTest(ctx, u, t, IMG) {
  dark(ctx, t, 1);
  const L = [['Start small.', C.ivory], ['Test it.', C.ivory], ['Compare.', 'gold']], size = P ? 140 : 110, lh = size * 1.2;
  L.forEach(([l, c], i) => say(ctx, l, W / 2, H * 0.44 + (i - 1) * lh, size, c, sp(sec(u - 38 - i), SPRING.bouncy), { t }));
}
function sEnd(ctx, u, t, IMG) {
  dark(ctx, t, 1, 0.6);
  const s = u - 42;
  // ivory logo card
  const cw = P ? 640 : 440, ch = cw * 0.62, cy = H * (P ? 0.25 : 0.24), kc = E.outBack(clamp(s / 1.2), 1.2);
  ctx.save(); ctx.translate(W / 2, cy); ctx.scale(kc, kc); ctx.globalAlpha = clamp(s / 0.4);
  ctx.shadowColor = 'rgba(201,162,74,0.45)'; ctx.shadowBlur = 80; rrect(ctx, -cw / 2, -ch / 2, cw, ch, 36); ctx.fillStyle = C.ivory; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.strokeStyle = C.gold; ctx.lineWidth = 3; ctx.stroke(); ctx.restore();
  if (kc > 0.2) { ctx.save(); ctx.beginPath(); rrect(ctx, W / 2 - cw / 2 * kc, cy - ch / 2 * kc, cw * kc, ch * kc, 36); ctx.clip(); logo(ctx, IMG, W / 2, cy, cw * 0.78 * kc, 1); ctx.restore(); }
  const y = cy + ch / 2 + (P ? 120 : 75);
  say(ctx, 'HG PEPTIDE', W / 2, y, P ? 84 : 60, C.ivory, E.outCubic(prog(u, 42.6, 43.4)), { f: UI, track: 10 });
  say(ctx, 'HGPEP.COM', W / 2, y + (P ? 85 : 62), P ? 56 : 42, 'gold', E.outCubic(prog(u, 43, 43.8)), { f: UI, track: 8, t });
  chip(ctx, 'WhatsApp  ·  Telegram @Hgpep', W / 2, y + (P ? 210 : 150), P ? 40 : 32, { stroke: C.gold, ink: C.goldHi, k: sp(sec(u - 43.6), SPRING.bouncy) });
  say(ctx, 'Partner program · free to start · direct fulfillment', W / 2, y + (P ? 320 : 225), P ? 34 : 28, C.ivory, E.outCubic(prog(u, 44.2, 45)), { f: UI, w8: 500 });
  ctx.save(); ctx.globalAlpha = 0.8 * E.outCubic(prog(u, 44.6, 45.4));
  text(ctx, 'Display images · supplied without labels · for research use only', W / 2, P ? H - S.y + 20 : H - 50, font(P ? 28 : 24, 500, UI), C.mute, 'center');
  ctx.restore();
}
const SCENES = [[0, sHook], [6, sPain], [10, sLogo], [16, sHero], [22, sRange], [28, sCatalog], [32, sGuarantee], [38, sTest], [42, sEnd]];
const IVORY = new Set([sLogo, sGuarantee]);

const HITS = [
  [0.3, 'line', 'tick'], [1.2, 'line', 'tick'], [2.1, 'line', 'tick'], [3.0, 'line', 'tick'],
  [6, 'pain', 'thud'], [6.5, 'strike', 'tick'], [7, 'pain', 'thud'], [7.5, 'strike', 'tick'], [8, 'pain', 'thud'], [8.5, 'strike', 'tick'],
  [9.6, 'to ivory', 'whoosh', { len: 0.4, from: 500, to: 2600 }], [10, 'logo', 'impact'], [11, 'name', 'bell', { pitch: 'E5' }],
  [15.6, 'to dark', 'whoosh', { len: 0.4, from: 2600, to: 500 }], [16, 'vial', 'thud'], [17.6, 'sweep', 'whoosh', { len: 0.9, from: 900, to: 3000 }], [18.5, 'price', 'pop', { pitch: 'A5' }],
  [22, 'range', 'impact'], [28, 'count', 'impact'], [29.8, 'count done', 'pop', { pitch: 'E6' }],
  [31.6, 'to ivory', 'whoosh', { len: 0.4, from: 500, to: 2600 }], [32.8, '10x', 'impact'],
  [38, 'start', 'thud'], [39, 'test', 'thud'], [40, 'compare', 'impact'],
  [42, 'end', 'impact'], [42.5, 'logo', 'bell', { pitch: 'A5' }], [43.6, 'contact', 'pop', { pitch: 'E6' }],
];

M.film({
  fonts: [font(100, 700, SF), font(40, 500, UI), font(40, 700, UI)],
  images: Object.fromEntries([['logo', 'assets/logo.png'], ...['RT5', ...TR].map((k) => ['c' + k, `assets/cut/${k}.png`])]),
  hits: HITS,
  samples: 16,
  draw(ctx, u, t, IMG) {
    let i = 0; while (i + 1 < SCENES.length && u >= SCENES[i + 1][0]) i++;
    const [b0, fn] = SCENES[i];
    // quick zoom-through between scenes: outgoing pushes in and fades, incoming settles from 1.06
    const into = clamp((u - b0) / 0.6), punch = lerp(1.06, 1, E.outCubic(into));
    if (i > 0 && into < 1) {
      const prev = SCENES[i - 1][1];
      ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(lerp(1, 1.12, into), lerp(1, 1.12, into)); ctx.translate(-W / 2, -H / 2); prev(ctx, u, t, IMG); ctx.restore();
      ctx.save(); ctx.globalAlpha = E.outCubic(into);
    } else ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(punch, punch); ctx.translate(-W / 2, -H / 2);
    fn(ctx, u, t, IMG); ctx.restore();
    // a gold flash when we cut from dark to ivory
    if (IVORY.has(fn) && u - b0 < 0.6) { ctx.save(); ctx.globalAlpha = 0.5 * (1 - (u - b0) / 0.6); ctx.fillStyle = C.goldHi; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  },
  post(ctx, u, t) { grain(ctx, t); },
});
