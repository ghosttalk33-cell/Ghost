// "Wat doet …?" uitleg-video (TikTok-stijl, 9:16) met voice-over en meelopende ondertitels.
// Variant uit film.json: cagri | elora. Tijdlijn komt uit vo.json (één scène per gesproken zin).
// Alleen feiten uit studies, met bron; geen doseringen, geen verkoopclaims.
import * as M from './lib/motion.js';
const { W, H, FORMAT, E, TAU, prog, lerp, clamp, spring, SPRING, wobble, font, text, rrect, fitSize, hash01, noise1 } = M;

const CFG0 = await fetch('film.json').then((r) => r.json());
const VO = await fetch('vo.json').then((r) => r.json());
const V = CFG0.variant || 'cagri';
const S = FORMAT.safe;
const ACC = V === 'cagri' ? '#2dd4bf' : '#a78bfa';
const ACC2 = V === 'cagri' ? '#5eead4' : '#c4b5fd';
const C = { bg: '#060912', bg2: '#0c1424', ink: '#f3f6fb', mute: '#9aa7bd', line: '#1d2940', warn: '#fbbf24', red: '#f87171' };
const D = 'Display', UI = 'UI';
const sp = (t, cfg = SPRING.snappy) => spring(t, cfg);            // spring on seconds
const fade = (t, a, b) => E.outQuint(clamp((t - a) / (b - a)));

// ---------------------------------------------------------------- background
function bg(ctx, t) {
  ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.5, H * 0.32, 0, W * 0.5, H * 0.32, H * 0.7);
  g.addColorStop(0, ACC + '33'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // drifting particles (like molecules in a solution)
  for (let i = 0; i < 40; i++) {
    const x = (hash01(i, 1) * W + t * (8 + hash01(i, 2) * 14)) % W, y = (hash01(i, 3) * H - t * (10 + hash01(i, 4) * 20) + H * 4) % H;
    ctx.beginPath(); ctx.arc(x, y, 2 + hash01(i, 5) * 4, 0, TAU); ctx.fillStyle = `rgba(255,255,255,${0.04 + hash01(i, 6) * 0.08})`; ctx.fill();
  }
}
function title(ctx, str, y, size, col, t0, t, align = 'center') {
  const k = sp(t - t0); if (k <= 0) return;
  ctx.save(); ctx.globalAlpha = clamp(k * 1.4);
  text(ctx, str, align === 'center' ? W / 2 : S.x + 10, y + (1 - clamp(k)) * 40, font(size, 700, D), col, align, -size * 0.02);
  ctx.restore();
}
function chip(ctx, str, cx, cy, size, col, k, filled = false) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k);
  ctx.font = font(size, 700, UI); const w = ctx.measureText(str).width + size * 1.4, h = size * 1.9;
  rrect(ctx, -w / 2, -h / 2, w, h, h / 2);
  if (filled) { ctx.fillStyle = col; ctx.fill(); } else { ctx.fillStyle = col + '22'; ctx.fill(); ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.stroke(); }
  ctx.fillStyle = filled ? '#06121a' : col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, 0, 2); ctx.textBaseline = 'alphabetic';
  ctx.restore();
}
// peptide chain "molecule"
function molecule(ctx, cx, cy, r, t, n = 18, k = 1) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(t * 0.25);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU * 1.6, rr = r * (0.45 + 0.5 * (i / n)) * (1 + 0.04 * Math.sin(t * 2 + i));
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.8]);
  }
  const m = Math.floor(n * clamp(k));
  ctx.strokeStyle = ACC + '99'; ctx.lineWidth = 6; ctx.beginPath();
  pts.slice(0, m).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  pts.slice(0, m).forEach(([x, y], i) => {
    ctx.beginPath(); ctx.arc(x, y, r * 0.07, 0, TAU);
    ctx.fillStyle = i % 3 === 0 ? ACC : i % 3 === 1 ? '#e2e8f0' : '#60a5fa'; ctx.fill();
  });
  ctx.restore();
}

// ---------------------------------------------------------------- scenes  (t = seconds since the line started, L = line length)
const NAME = V === 'cagri' ? 'CAGRILINTIDE' : 'ELORALINTIDE';
function sHook(ctx, t) {
  molecule(ctx, W / 2, H * 0.36, 380, t, 22, fade(t, 0, 1.4));
  const size = fitSize(ctx, NAME, 700, D, S.w, 170, -0.02);
  title(ctx, 'WAT DOET', H * 0.17, 70, C.mute, 0.0, t);
  title(ctx, NAME, H * 0.17 + size * 1.05, size, ACC, 0.15, t);
  chip(ctx, V === 'cagri' ? 'AMYLINE-ANALOOG · NOVO NORDISK' : 'AMYLINE-AGONIST · ELI LILLY', W / 2, H * 0.6, 34, ACC2, sp(t - 0.6, SPRING.bouncy));
}
function pancreas(ctx, cx, cy, s, t) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.beginPath(); ctx.moveTo(-260, 40);
  ctx.bezierCurveTo(-260, -60, -120, -70, -40, -40); ctx.bezierCurveTo(60, -10, 160, -80, 250, -40);
  ctx.bezierCurveTo(300, -15, 290, 40, 240, 50); ctx.bezierCurveTo(140, 70, 40, 30, -40, 60); ctx.bezierCurveTo(-140, 100, -260, 120, -260, 40);
  const g = ctx.createLinearGradient(-260, 0, 290, 0); g.addColorStop(0, '#f4a3a3'); g.addColorStop(1, '#e9798a');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#ffd0d0'; ctx.lineWidth = 5; ctx.stroke();
  ctx.restore();
}
function sPancreas(ctx, t) {
  title(ctx, 'AMYLINE', S.y + 120, 120, ACC, 0, t);
  title(ctx, 'een hormoon uit je alvleesklier', S.y + 190, 46, C.mute, 0.3, t);
  const k = sp(t - 0.2, SPRING.gentle);
  pancreas(ctx, W / 2, H * 0.42, 1.3 * k, t);
  // two hormone streams leaving the pancreas
  for (let i = 0; i < 14; i++) {
    const p = ((t * 0.5 + i / 14) % 1);
    const left = i % 2 === 0;
    const x = W / 2 + (left ? -1 : 1) * (60 + p * 330), y = H * 0.42 + 80 + p * 240 + Math.sin(p * 8 + i) * 18;
    ctx.beginPath(); ctx.arc(x, y, 14, 0, TAU); ctx.fillStyle = (left ? '#60a5fa' : ACC) + Math.round(255 * (1 - p) * clamp(t - 0.8)).toString(16).padStart(2, '0'); ctx.fill();
  }
  chip(ctx, 'INSULINE', W * 0.27, H * 0.6, 34, '#60a5fa', sp(t - 1.4, SPRING.bouncy));
  chip(ctx, 'AMYLINE', W * 0.73, H * 0.6, 34, ACC, sp(t - 1.8, SPRING.bouncy), true);
}
function sLilly(ctx, t) {
  title(ctx, 'NIEUW VAN', S.y + 110, 60, C.mute, 0, t);
  title(ctx, 'ELI LILLY', S.y + 230, 150, C.ink, 0.15, t);
  molecule(ctx, W / 2, H * 0.47, 300, t, 20, fade(t, 0.3, 1.5));
  chip(ctx, 'AMYLINE-AGONIST', W / 2, H * 0.6, 40, ACC, sp(t - 0.9, SPRING.bouncy), true);
  chip(ctx, 'codenaam LY3841136', W / 2, H * 0.6 + 100, 30, ACC2, sp(t - 1.4, SPRING.bouncy));
}
function brain(ctx, cx, cy, s, t, glow) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(-150, 40); ctx.bezierCurveTo(-200, -20, -170, -120, -90, -130); ctx.bezierCurveTo(-60, -180, 40, -180, 70, -140);
  ctx.bezierCurveTo(150, -150, 200, -60, 170, 0); ctx.bezierCurveTo(200, 60, 140, 110, 80, 100); ctx.bezierCurveTo(40, 140, -60, 140, -90, 100); ctx.bezierCurveTo(-140, 110, -170, 80, -150, 40);
  ctx.fillStyle = '#f3c4d6'; ctx.fill(); ctx.strokeStyle = '#fbe3ec'; ctx.lineWidth = 5; ctx.stroke();
  ctx.strokeStyle = '#d99ab3'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  [[-110, -60, -40, -90], [-20, -110, 50, -70], [90, -80, 130, -20], [-100, 20, -20, 0], [10, 40, 90, 30], [-40, 80, 40, 90]].forEach(([a, b, c, d]) => { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo((a + c) / 2, (b + d) / 2 - 30, c, d); ctx.stroke(); });
  if (glow > 0) for (let r = 0; r < 3; r++) {
    const p = ((t * 0.8 + r / 3) % 1);
    ctx.beginPath(); ctx.arc(0, -20, 200 + p * 140, 0, TAU); ctx.strokeStyle = ACC + Math.round(200 * (1 - p) * glow).toString(16).padStart(2, '0'); ctx.lineWidth = 6; ctx.stroke();
  }
  ctx.restore();
}
function stomach(ctx, cx, cy, s, t) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(s, s);
  // esophagus in, duodenum out
  ctx.strokeStyle = '#e88f7a'; ctx.lineWidth = 34; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-70, -190); ctx.quadraticCurveTo(-75, -130, -40, -95); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(140, 40); ctx.quadraticCurveTo(200, 60, 200, 130); ctx.stroke();
  // J-shaped stomach body
  ctx.save(); ctx.rotate(-0.45);
  ctx.beginPath(); ctx.ellipse(0, 0, 175, 115, 0, 0, TAU);
  const g = ctx.createLinearGradient(-170, -110, 170, 110); g.addColorStop(0, '#f7b4a2'); g.addColorStop(1, '#e27c69');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#ffd6c9'; ctx.lineWidth = 6; ctx.stroke();
  // folds
  ctx.strokeStyle = '#d9705e88'; ctx.lineWidth = 6;
  for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(-110, i * 38); ctx.quadraticCurveTo(0, i * 38 + 22, 110, i * 38); ctx.stroke(); }
  ctx.restore();
  // food moving slowly to the exit
  for (let i = 0; i < 6; i++) { const p = ((t * 0.08 + i / 6) % 1); const a = lerp(-2.6, 0.25, p);
    ctx.beginPath(); ctx.arc(Math.cos(a) * 95, Math.sin(a) * 55 + 10, 13, 0, TAU); ctx.fillStyle = '#7c2d12cc'; ctx.fill(); }
  // "slow" clock badge
  ctx.translate(170, -120); ctx.beginPath(); ctx.arc(0, 0, 48, 0, TAU); ctx.fillStyle = '#0c1424'; ctx.fill(); ctx.strokeStyle = ACC; ctx.lineWidth = 6; ctx.stroke();
  ctx.strokeStyle = ACC2; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(t * 0.6) * 24, Math.sin(t * 0.6) * 24); ctx.stroke();
  ctx.restore();
}
function sBrainGut(ctx, t, L) {
  const half = V === 'cagri' ? L * 0.48 : L * 0.42;
  const k1 = sp(t, SPRING.gentle), k2 = sp(t - half, SPRING.gentle);
  title(ctx, V === 'cagri' ? '“IK ZIT VOL”' : 'SNELLER VOL', S.y + 120, 110, ACC, 0, t);
  brain(ctx, W / 2, H * 0.36, 1.25 * k1, t, fade(t, 0.6, 1.2));
  if (t > half - 0.3) {
    title(ctx, V === 'cagri' ? 'MAAG WORDT LANGZAMER LEEG' : 'MINDER TREK', H * 0.5, 60, ACC2, half, t);
    stomach(ctx, W / 2, H * 0.6, 0.7 * k2, t);
  }
}
function sWeek(ctx, t) {
  title(ctx, 'BLIJFT ±1 WEEK', S.y + 120, 110, ACC, 0, t);
  title(ctx, 'actief in het lichaam', S.y + 190, 46, C.mute, 0.25, t);
  const days = ['MA', 'DI', 'WO', 'DO', 'VR', 'ZA', 'ZO'], cw = (S.w - 6 * 16) / 7, y = H * 0.42;
  days.forEach((d, i) => {
    const k = sp(t - 0.3 - i * 0.12, SPRING.bouncy); if (k <= 0) return;
    const x = S.x + i * (cw + 16), fill = clamp((t - 0.8) / 2.2 * 7 - i);
    ctx.save(); ctx.translate(x + cw / 2, y + 80); ctx.scale(k, k); ctx.translate(-(x + cw / 2), -(y + 80));
    rrect(ctx, x, y, cw, 220, 22); ctx.fillStyle = C.bg2; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 3; ctx.stroke();
    if (fill > 0) { rrect(ctx, x, y + 220 * (1 - fill), cw, 220 * fill, 22); ctx.fillStyle = ACC + 'cc'; ctx.fill(); }
    text(ctx, d, x + cw / 2, y + 270, font(34, 700, UI), C.mute, 'center');
    ctx.restore();
  });
}
const BARS = V === 'cagri'
  ? [[['PLACEBO', 2.3], ['CAGRILINTIDE', 11.8]], [['PLACEBO', 2.3], ['CAGRI', 11.8], ['SEMA', 16.1], ['CAGRISEMA', 22.7]]]
  : [[['LAAGSTE', 9], ['', 12], ['', 18], ['HOOGSTE', 20]], [['PLACEBO', 0.4], ['LAAGSTE', 9], ['', 12], ['', 18], ['HOOGSTE', 20]]];
function sBars(ctx, t, idx) {
  const bars = BARS[idx], hl = V === 'cagri' ? bars.length - 1 : idx === 1 ? 0 : bars.length - 1;
  const head = V === 'cagri' ? (idx ? '+ SEMAGLUTIDE' : 'GEWICHTSVERLIES') : idx ? 'VS. PLACEBO' : 'GEWICHTSVERLIES';
  const sub = V === 'cagri' ? 'REDEFINE 1 · 68 weken · gemiddeld' : 'fase 2 · 48 weken · per dosisgroep';
  title(ctx, head, S.y + 120, 100, ACC, 0, t);
  title(ctx, sub, S.y + 185, 40, C.mute, 0.2, t);
  const top = H * 0.27, bot = H * 0.62, max = 25, n = bars.length, gap = 26, bw = (S.w - gap * (n - 1)) / n;
  ctx.strokeStyle = C.line; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(S.x, bot); ctx.lineTo(S.x + S.w, bot); ctx.stroke();
  bars.forEach(([lab, v], i) => {
    const k = sp(t - 0.3 - i * 0.18, SPRING.gentle);
    const h = (bot - top) * v / max * clamp(k), x = S.x + i * (bw + gap);
    rrect(ctx, x, bot - h, bw, Math.max(h, 6), 16);
    ctx.fillStyle = i === hl ? ACC : '#334155'; ctx.fill();
    const shown = (v * clamp(k)).toFixed(v < 1 ? 1 : 1).replace('.', ',');
    text(ctx, `${shown}%`, x + bw / 2, bot - h - 22, font(n > 4 ? 46 : 58, 700, D), i === hl ? ACC2 : C.ink, 'center');
    if (lab) text(ctx, lab, x + bw / 2, bot + 52, font(n > 4 ? 24 : 28, 700, UI), i === hl ? ACC2 : C.mute, 'center', 2);
  });
}
function sSide(ctx, t) {
  title(ctx, 'BIJWERKINGEN', S.y + 120, 110, C.warn, 0, t);
  title(ctx, 'meest gemeld in de studies', S.y + 185, 42, C.mute, 0.2, t);
  const items = V === 'cagri' ? ['MISSELIJKHEID', 'BRAKEN', 'DIARREE'] : ['MISSELIJKHEID'];
  items.forEach((s, i) => chip(ctx, s, W / 2, H * 0.36 + i * 150, 52, C.warn, sp(t - 0.4 - i * 0.45, SPRING.bouncy)));
}
function sCombo(ctx, t) {
  title(ctx, 'COMBINATIE', S.y + 120, 110, ACC, 0, t);
  title(ctx, 'met tirzepatide · fase 2b · diabetes type 2', S.y + 185, 38, C.mute, 0.2, t);
  chip(ctx, 'ELORALINTIDE', W / 2, H * 0.3, 50, ACC, sp(t - 0.3, SPRING.bouncy), true);
  const pk = sp(t - 0.7, SPRING.bouncy); if (pk > 0) { ctx.save(); ctx.globalAlpha = clamp(pk); text(ctx, '+', W / 2, H * 0.3 + 140, font(120, 700, D), C.ink, 'center'); ctx.restore(); }
  chip(ctx, 'TIRZEPATIDE', W / 2, H * 0.3 + 230, 50, '#60a5fa', sp(t - 1.0, SPRING.bouncy), true);
  const nk = sp(t - 1.8, SPRING.bouncy);
  if (nk > 0) { ctx.save(); ctx.translate(W / 2, H * 0.58); ctx.scale(nk, nk); text(ctx, '23,3%', 0, 0, font(190, 700, D), ACC2, 'center'); ctx.restore(); }
}
function sStatus(ctx, t) {
  const steps = ['FASE 1', 'FASE 2', 'FASE 3', 'FDA', 'MARKT'];
  const at = V === 'cagri' ? 3 : 2;
  title(ctx, 'STATUS', S.y + 120, 110, ACC, 0, t);
  const x0 = S.x + 40, x1 = S.x + S.w - 40, y = H * 0.34;
  ctx.strokeStyle = C.line; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
  const prog_ = clamp((t - 0.3) / 1.4) * at / (steps.length - 1);
  ctx.strokeStyle = ACC; ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(lerp(x0, x1, prog_), y); ctx.stroke();
  steps.forEach((s, i) => {
    const x = lerp(x0, x1, i / (steps.length - 1)), done = i <= at && t > 0.3 + i * 0.35;
    ctx.beginPath(); ctx.arc(x, y, i === at ? 26 : 18, 0, TAU); ctx.fillStyle = done ? ACC : C.bg2; ctx.fill(); ctx.strokeStyle = done ? ACC2 : C.line; ctx.lineWidth = 4; ctx.stroke();
    text(ctx, s, x, y + 70, font(28, 700, UI), done ? ACC2 : C.mute, 'center', 2);
  });
  if (V === 'cagri') title(ctx, 'besluit verwacht eind 2026', H * 0.34 + 150, 46, C.mute, 1.6, t);
  const st = sp(t - 1.2, SPRING.bouncy);
  if (st > 0) {
    ctx.save(); ctx.translate(W / 2, H * 0.53); ctx.rotate(-0.08); ctx.scale(lerp(1.6, 1, clamp(st)), lerp(1.6, 1, clamp(st))); ctx.globalAlpha = clamp(st);
    const lbl = 'NOG NIET GOEDGEKEURD'; ctx.font = font(64, 700, D); const w = ctx.measureText(lbl).width + 70;
    rrect(ctx, -w / 2, -60, w, 120, 14); ctx.strokeStyle = C.red; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = C.red; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(lbl, 0, 4); ctx.textBaseline = 'alphabetic';
    ctx.restore();
  }
}
function sEnd(ctx, t) {
  molecule(ctx, W / 2, H * 0.28, 260, t, 18, 1);
  const size = fitSize(ctx, NAME, 700, D, S.w, 130, -0.02);
  title(ctx, NAME, H * 0.45, size, ACC, 0, t);
  title(ctx, 'Geen medisch advies.', H * 0.45 + 90, 50, C.ink, 0.3, t);
  title(ctx, 'Alleen voor onderzoek. Niet goedgekeurd voor gebruik.', H * 0.45 + 150, 32, C.mute, 0.5, t);
  const ck = sp(t - 1.3, SPRING.bouncy);
  if (ck > 0) { ctx.save(); ctx.globalAlpha = clamp(ck); text(ctx, 'Gemaakt door', W / 2, 1245, font(34, 500, UI), C.mute, 'center'); text(ctx, 'peptidepraat.nl', W / 2, 1305, font(60, 700, D), ACC2, 'center'); ctx.restore(); }
  const bk = sp(t - 0.9, SPRING.bouncy);
  if (false && bk > 0) {   // bookmark icon (off)
    ctx.save(); ctx.translate(W / 2, H * 0.565); ctx.scale(bk, bk);
    ctx.beginPath(); ctx.moveTo(-40, -60); ctx.lineTo(40, -60); ctx.lineTo(40, 60); ctx.lineTo(0, 30); ctx.lineTo(-40, 60); ctx.closePath();
    ctx.fillStyle = ACC; ctx.fill(); text(ctx, 'BEWAAR', 0, 100, font(36, 700, UI), ACC2, 'center', 6);
    ctx.restore();
  }
}
const SCENES = V === 'cagri'
  ? [sHook, (c, t) => { sPancreas(c, t); }, sBrainGut, sWeek, (c, t) => sBars(c, t, 0), (c, t) => sBars(c, t, 1), sSide, sStatus, sEnd]
  : [sHook, sLilly, sBrainGut, (c, t) => sBars(c, t, 0), (c, t) => sBars(c, t, 1), sSide, sCombo, sStatus, sEnd];

// ---------------------------------------------------------------- captions (word by word, TikTok style)
function captions(ctx, tt) {
  const li = VO.lines.findIndex((l) => tt >= l.t0 - 0.05 && tt <= l.t0 + l.dur + 0.15);
  if (li < 0) return;
  const l = VO.lines[li];
  const words = l.words; // [{w, t}] absolute times
  // chunks of max ~3 words / 22 chars
  const chunks = []; let cur = [];
  words.forEach((w) => { cur.push(w); if (cur.length >= 3 || cur.map((x) => x.w).join(' ').length > 18 || /[.,:?!]$/.test(w.w)) { chunks.push(cur); cur = []; } });
  if (cur.length) chunks.push(cur);
  let ci = chunks.findIndex((c, i) => tt < (chunks[i + 1]?.[0].t ?? Infinity));
  if (ci < 0) ci = chunks.length - 1;
  const ch = chunks[ci], y = H * 0.73, size = 76;
  const k = sp(tt - ch[0].t, { stiffness: 500, damping: 26 });
  ctx.save(); ctx.font = font(size, 700, D);
  const str = ch.map((w) => w.w).join(' ');
  const tw = ctx.measureText(str).width, s = Math.min(1, (S.w + 40) / tw);
  ctx.translate(W / 2, y); ctx.scale(s * lerp(0.85, 1, clamp(k)), s * lerp(0.85, 1, clamp(k)));
  let x = -tw / 2;
  ch.forEach((w) => {
    const ww = ctx.measureText(w.w + ' ').width, on = tt >= w.t;
    ctx.lineWidth = 14; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineJoin = 'round';
    ctx.textAlign = 'left'; ctx.strokeText(w.w, x, 0);
    ctx.fillStyle = on ? (tt - w.t < 0.25 ? ACC2 : '#ffffff') : 'rgba(255,255,255,0.55)';
    ctx.fillText(w.w, x, 0);
    x += ww;
  });
  ctx.restore();
}

// ---------------------------------------------------------------- timeline
const starts = VO.lines.map((l) => l.t0 - 0.12);
function sceneAt(tt) { let i = 0; while (i + 1 < starts.length && tt >= starts[i + 1]) i++; return i; }
const BJ = await fetch('beats.json').then((r) => r.json());
const toBeat = (sec) => (sec - BJ.offset) / BJ.period;
const HITS = [[toBeat(0.05), 'open', 'impact'], ...starts.slice(1).map((s) => [toBeat(s), 'cut', 'whoosh', { len: 0.3, from: 1800, to: 600 }])];

M.film({
  fonts: [font(100, 700, D), font(40, 500, UI), font(40, 700, UI)],
  images: {},
  hits: HITS,
  draw(ctx, u, tt) {
    bg(ctx, tt);
    const i = sceneAt(tt), t = tt - starts[i], L = (starts[i + 1] ?? CFG0.duration) - starts[i];
    // push transition: the new scene rises in during the first 0.35 s
    const k = E.outCubic(clamp(t / 0.35));
    if (i > 0 && k < 1) {
      const tp = tt - starts[i - 1], Lp = starts[i] - starts[i - 1];
      ctx.save(); ctx.globalAlpha = 1 - k; ctx.translate(0, -k * 160); SCENES[i - 1](ctx, tp, Lp); ctx.restore();
    }
    ctx.save(); ctx.globalAlpha = i > 0 ? k : 1; ctx.translate(0, (1 - k) * 160 * (i > 0 ? 1 : 0)); SCENES[i](ctx, t, L); ctx.restore();
    captions(ctx, tt);
    // credit watermark, top of the frame, all the time
    ctx.save(); ctx.globalAlpha = 0.85;
    ctx.font = font(30, 700, UI); const cw = ctx.measureText('Gemaakt door peptidepraat.nl').width + 44;
    rrect(ctx, W / 2 - cw / 2, S.y - 92, cw, 54, 27); ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fill();
    text(ctx, 'Gemaakt door ', W / 2 - cw / 2 + 22, S.y - 55, font(30, 500, UI), '#cbd5e1');
    ctx.font = font(30, 500, UI); const lw = ctx.measureText('Gemaakt door ').width;
    text(ctx, 'peptidepraat.nl', W / 2 - cw / 2 + 22 + lw, S.y - 55, font(30, 700, UI), ACC2);
    ctx.restore();
    // source line, always visible, tiny
    ctx.save(); ctx.globalAlpha = 0.6;
    text(ctx, V === 'cagri' ? 'Bron: Novo Nordisk, REDEFINE 1 (NEJM 2025) · nog niet goedgekeurd' : 'Bron: Eli Lilly, fase 2 (2025) & fase 2b (2026) · nog niet goedgekeurd',
      W / 2, H * 0.775, font(24, 500, UI), C.mute, 'center');
    ctx.restore();
  },
  post(ctx, u, t) {
    const f = Math.floor(t * 60);
    ctx.save(); ctx.globalAlpha = 0.03; ctx.globalCompositeOperation = 'overlay';
    for (let i = 0; i < 900; i++) { ctx.fillStyle = hash01(i + 99, f) > 0.5 ? '#fff' : '#000'; ctx.fillRect(hash01(i, f + 1) * W, hash01(i + 7777, f + 3) * H, 3, 3); }
    ctx.restore();
  },
});
