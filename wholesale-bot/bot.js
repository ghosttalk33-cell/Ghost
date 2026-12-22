// Wholesale Boxes 99% — Telegram bot for the Wholesale Boxes 99% group.
//
// For customers (English): menu with order link, full price list per product, search by typing a name,
// how to order, shipping, quality & COA, partner program, and "Talk to sales" (messages go to you, you reply in Telegram).
// For you (OWNER_ID, commands in Dutch): post to the channel with buttons, broadcast to all bot users,
// change prices, stats.
//
// No AI, no paid APIs, no npm packages: only Node 18+ (fetch). Free to run.
// Start:  cd ~/Ghost/wholesale-bot && node bot.js      (settings in .env, see .env.voorbeeld)

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------- settings (.env)
function loadEnv(file) {
  try {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !line.trim().startsWith('#') && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch {}
}
loadEnv(path.join(HERE, '.env'));

const CFG = {
  token: process.env.TELEGRAM_TOKEN || '',
  owners: String(process.env.OWNER_ID || '').split(/[,\s]+/).filter(Boolean),
  channel: process.env.CHANNEL || '',                                    // @username or -100… id (else learned when the bot is made admin)
  channelLink: process.env.CHANNEL_LINK || 'https://t.me/+rvO8X1jBcRY2ODA0',                           // https://t.me/… (invite link for private channels)
  orderUrl: process.env.ORDER_URL || 'https://t.me/+rvO8X1jBcRY2ODA0',
  site: process.env.SITE || '',
  whatsapp: process.env.WHATSAPP || '',                                  // e.g. https://wa.me/…
  contact: process.env.CONTACT || '',
  name: process.env.SHOP_NAME || 'Wholesale Boxes 99%',
  payment: (process.env.PAYMENT || '').split('|').map((x) => x.trim()).filter(Boolean),   // lines separated by |
  eurRate: Number(String(process.env.EUR_RATE || '').replace(',', '.')) || 0,   // 1 USD = x EUR; 0 = dollars only
  bunq: (process.env.BUNQME ?? 'https://bunq.me/NLSHOP').replace(/\/+$/, ''),                  // https://bunq.me/naam
  shipping: Number(String(process.env.SHIPPING ?? '100').replace(',', '.')) || 0, // USD per block of boxes; 0 = sales confirms
  listDays: Number(process.env.AUTO_PRICELIST_DAYS ?? 3) || 0,          // auto price list in the group every N days; 0 = off
  freeFrom: Number(process.env.FREE_SHIP_FROM ?? 10) || 0,               // free shipping from this many boxes; 0 = off
  shipPer: Number(process.env.SHIPPING_PER ?? 10) || 10,                 // boxes per shipping block (1-10 boxes = 1×)
  payNote: process.env.PAYMENT_NOTE || 'Put your order number in the payment reference and send a screenshot of the payment here.',
  api: process.env.TG_API || 'https://api.telegram.org',                 // only changed for testing
};
if (!CFG.token) { console.error('TELEGRAM_TOKEN ontbreekt in wholesale-bot/.env (zie .env.voorbeeld)'); process.exit(1); }

const DATA = path.join(HERE, 'data');
fs.mkdirSync(DATA, { recursive: true });
const STATE_FILE = path.join(DATA, 'state.json');
// only one bot at a time: a second copy would fight over Telegram updates (409 Conflict) and both would go quiet
const PID_FILE = path.join(DATA, 'wholesale-bot.pid');
try {
  const old = Number(fs.readFileSync(PID_FILE, 'utf8'));
  if (old && old !== process.pid && /bot\.js/.test(fs.readFileSync(`/proc/${old}/cmdline`, 'utf8'))) { try { console.log(`ℹ️ Oude bot (pid ${old}) wordt gestopt`); process.kill(old, 'SIGTERM'); } catch {} }
} catch {}
try { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(PID_FILE, String(process.pid)); } catch {}
const CATALOG_FILE = path.join(HERE, 'catalog.json');

let S = { users: {}, relay: {}, mode: {}, offset: 0, channel: '', cart: {}, orders: {}, nextOrder: 1001 };
try { S = { ...S, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) }; } catch {}
if (!CFG.channel && S.channel) CFG.channel = S.channel;
let saveTimer = null;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => fs.writeFileSync(STATE_FILE, JSON.stringify(S, null, 1)), 300); };

let CAT = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8'));
const saveCatalog = () => { CAT.updated = new Date().toISOString().slice(0, 10); fs.writeFileSync(CATALOG_FILE, JSON.stringify(CAT, null, 1)); };

// ---------------------------------------------------------------- Telegram
async function tg(method, body = {}) {
  // a hard timeout so a dropped phone connection can never freeze the bot (getUpdates waits up to 50 s itself)
  const r = await fetch(`${CFG.api}/bot${CFG.token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(method === 'getUpdates' ? 70e3 : 30e3) });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}
// photo of the delivered boxes (assets/boxes.jpg); uploaded once, then re-used by file_id
const BOX_CAPTION = () => `📦 <b>How your boxes arrive</b>\n\nSealed boxes of 10 vials, each box labelled with product code, strength per vial, manufacturing date and "For research use only".\n🚚 Fast shipping, sent the next day.`;
async function sendBoxPhoto(chat_id, kb, extra = {}) {
  const base = { chat_id, caption: BOX_CAPTION(), parse_mode: 'HTML', ...(kb ? { reply_markup: { inline_keyboard: kb } } : {}), ...extra };
  if (S.boxPhoto) { try { return await tg('sendPhoto', { ...base, photo: S.boxPhoto }); } catch { delete S.boxPhoto; } }
  const fd = new FormData();
  for (const [k, v] of Object.entries(base)) fd.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  fd.append('photo', new Blob([fs.readFileSync(new URL('./assets/boxes.jpg', import.meta.url))], { type: 'image/jpeg' }), 'boxes.jpg');
  const j = await (await fetch(`${CFG.api}/bot${CFG.token}/sendPhoto`, { method: 'POST', body: fd, signal: AbortSignal.timeout(60e3) })).json();
  if (!j.ok) throw new Error(`Telegram sendPhoto: ${j.description}`);
  S.boxPhoto = j.result.photo?.at(-1)?.file_id; save();
  return j.result;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function send(chat_id, html, kb, extra = {}) {
  const parts = [];
  let cur = '';
  for (const line of String(html).split('\n')) {
    if ((cur + line).length > 3800) {    // split long texts; never break inside a <pre> block
      const open = (cur.match(/<pre>/g) || []).length > (cur.match(/<\/pre>/g) || []).length;
      parts.push(open ? cur.replace(/\n$/, '') + '</pre>' : cur); cur = open ? '<pre>' : '';
    }
    cur += line + '\n';
  }
  parts.push(cur);
  let last; const ids = [];
  for (let i = 0; i < parts.length; i++) {
    last = await tg('sendMessage', { chat_id, text: parts[i].trim() || '…', parse_mode: 'HTML', disable_web_page_preview: true,
      ...(i === parts.length - 1 && kb ? { reply_markup: { inline_keyboard: kb } } : {}), ...extra });
    ids.push(last.message_id);
  }
  last.ids = ids;
  return last;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isOwner = (id) => CFG.owners.includes(String(id));
let BOT = { username: '' };
const deepLink = (p) => `https://t.me/${BOT.username}?start=${p}`;

// ---------------------------------------------------------------- texts (customers, English)
const FINE = '<i>Every box is labelled with product code, strength per vial, 10 vials per box and manufacturing date. For research use only. Not for human consumption.</i>';
const T = {
  welcome: (n) => `👋 <b>Welcome${n ? ', ' + esc(n) : ''}, to ${esc(CFG.name)}</b>
99% purity peptide boxes · 10 vials per box · clear USD box prices.

🔹 ${CAT.products.length} products
🔹 Labelled boxes · COAs from Freedom Diagnostics and other labs
🔹 Fast shipping, sent the next day${CFG.freeFrom ? ` · 🎁 <b>FREE from ${CFG.freeFrom} boxes</b>` : ''}
🔹 Tracking on every order

Choose an option below, or just <b>type a product name</b> (for example <code>tirzepatide</code> or <code>BPC</code>) to see the prices.`,
  how: () => `📦 <b>How to order</b>

1️⃣ Open <b>💰 Price list & order</b> (or type a product name) and tap <b>➕</b> to add boxes.
2️⃣ Open <b>🧾 My order</b>, check the total and tap <b>✅ Place order</b>.
3️⃣ Send your shipping details (name, address, country, phone).
4️⃣ You get the total incl. shipping and the payment details.
5️⃣ After payment we ship <b>the next day</b> and send you the tracking number.

Prefer to talk first? Use <b>💬 Talk to sales</b>.

💡 New here? <b>Start small. Test it. Compare the difference.</b>`,
  shipping: () => `🚚 <b>Shipping & fulfillment</b>

✓ Shipping to you, or directly to your customer (approved partners)
✓ Order-by-order fulfillment, no need to hold stock
✓ Tracking is sent after fulfillment

${CFG.shipping ? `⚡ <b>Fast shipping:</b> ${shipRule()}\n\n` : ''}Questions about your country? Ask <b>💬 Talk to sales</b>.`,
  quality: () => `🔬 <b>Quality & documentation</b>

✓ Tested by <b>Freedom Diagnostics</b> and other independent labs, including tests our own customers ordered on our products
✓ COAs available: type <b>/coa</b> + product (e.g. <code>/coa tirz</code>) or ask sales for the COA of your product
✓ Every box labelled: product code, mg per vial, 10 vials/box, manufacturing date
✓ Product code, strength and box size shown before ordering

${FINE}`,
  partner: () => `🤝 <b>Partner program</b>

Do you resell or order regularly?
01 · <b>Volume prices</b> for repeat and larger orders.
02 · <b>Direct shipping</b> to your own customers.
03 · <b>Fast fulfillment</b>, sent the next day.

Interested? Tap <b>💬 Talk to sales</b> and tell us a bit about what you do.`,
  sales: () => `💬 <b>Talk to sales</b>

Type your message now: questions, a quote request or your order list (product code + number of boxes, e.g. <code>TR10 x 5, RT5 x 3</code>).
A sales rep will reply here as soon as possible.

Tap <b>🏠 Menu</b> when you are done.`,
  salesSent: () => '✅ Sent to sales. You will get the reply here in this chat.',
};

function mainMenu(uid) {
  const kb = [
    [{ text: '💰 Price list & order', callback_data: 'cat' }, { text: '🔥 Popular', callback_data: 'pop' }],
    [{ text: cartLabel(uid), callback_data: 'cart' }],
    [{ text: '📦 How to order', callback_data: 'how' }, { text: '🚚 Shipping', callback_data: 'ship' }],
    [{ text: '🔬 Quality & COA', callback_data: 'qual' }, { text: '🤝 Partner program', callback_data: 'part' }],
    [{ text: '📸 How boxes arrive', callback_data: 'photo' }, { text: '💬 Talk to sales', callback_data: 'sales' }],
  ];
  const links = [];
  if (CFG.channelLink) links.push({ text: '📢 Our channel', url: CFG.channelLink });
  if (CFG.whatsapp) links.push({ text: '🟢 WhatsApp', url: CFG.whatsapp });
  if (links.length) kb.push(links);
  return kb;
}
const back = (to = 'menu') => [[{ text: '⬅️ Back', callback_data: to }, { text: '🏠 Menu', callback_data: 'menu' }], [{ text: '💰 Price list & order', callback_data: 'cat' }]];

// ---------------------------------------------------------------- catalog
const fmt = (n) => (Number.isInteger(Number(n)) ? String(Number(n)) : Number(n).toFixed(2));
const eur = (n) => Math.round(n * CFG.eurRate * 100) / 100;
const usd = (n) => `$${fmt(n)}${CFG.eurRate ? ` (€${fmt(eur(n))})` : ''}`;
// bunq.me link with the amount filled in (bunq pays in EUR, so it needs EUR_RATE)
const bunqBtn = (no, totalUsd) => (CFG.bunq && CFG.eurRate
  ? [[{ text: `💳 Pay €${eur(totalUsd).toFixed(2)} with bunq`, url: `${CFG.bunq}/${eur(totalUsd).toFixed(2)}/Order%20${no}` }]] : []);
const cartOf = (uid) => (S.cart[uid] ||= {});
const cartCount = (uid) => Object.values(S.cart[uid] || {}).reduce((a, b) => a + b, 0);
const cartLabel = (uid) => `🧾 My order${cartCount(uid) ? ` (${cartCount(uid)} box${cartCount(uid) > 1 ? 'es' : ''})` : ''}`;
const byCode = (c) => CAT.products.find((p) => p.code.toLowerCase() === String(c).toLowerCase());
const cartLines = (uid) => calcItems(S.cart[uid]);
const boxes = (items) => Object.values(items || {}).reduce((a, q) => a + Math.max(0, q), 0);
const shipFor = (items) => (!CFG.shipping || (CFG.freeFrom && boxes(items) >= CFG.freeFrom) ? 0 : CFG.shipping * Math.max(1, Math.ceil(boxes(items) / CFG.shipPer)));
const shipRule = () => (CFG.freeFrom ? `🎁 <b>FREE shipping from ${CFG.freeFrom} boxes</b> · below that ${usd(CFG.shipping)} · sent the next day` : `${usd(CFG.shipping)} per ${CFG.shipPer} boxes · fast shipping, sent the next day`);
// cart line: shipping cost or how many boxes are still needed for free shipping
function shipLine(items) {
  const b = boxes(items), cost = shipFor(items);
  if (!cost) return `🎁 <b>FREE shipping</b> (${b} boxes) · sent the next day`;
  return `🚚 Shipping: ${usd(cost)} · sent the next day${CFG.freeFrom && b < CFG.freeFrom ? `\n🎁 Add <b>${CFG.freeFrom - b} more box${CFG.freeFrom - b === 1 ? '' : 'es'}</b> for FREE shipping (save ${usd(cost)})` : ''}`;
}
const cartRows = (items) => calcItems(items).rows;
function calcItems(items) {
  let total = 0;
  const rows = Object.entries(items || {}).filter(([c, q]) => q > 0 && byCode(c)).map(([c, q]) => {
    const p = byCode(c), sub = p.price * q; total += sub;
    return `• <b>${q}×</b> ${esc(p.name)} ${esc(p.size.split(' ×')[0])} <code>${esc(p.code)}</code> · ${usd(p.price)} = <b>${usd(sub)}</b>`;
  });
  return { rows, total };
}
const addRow = (ps, ctx = '') => {
  const kb = [];
  for (let i = 0; i < ps.length; i += 2) kb.push(ps.slice(i, i + 2).map((p) => ({ text: `➕ ${p.size.split(' ×')[0]} · ${usd(p.price)}`, callback_data: `a:${p.code}${ctx}`.slice(0, 64) })));
  return kb;
};
const families = (cat) => [...new Set(CAT.products.filter((p) => !cat || p.cat === cat).map((p) => p.name))];
const CATS = () => [...new Set(CAT.products.map((p) => p.cat))];
const line = (p) => `<code>${esc(p.code)}</code> · ${esc(p.size)} · <b>${usd(p.price)}</b>/box`;
function familyText(name) {
  const ps = CAT.products.filter((p) => p.name === name);
  return `💊 <b>${esc(name)}</b>\n\n${ps.map(line).join('\n')}\n\n<i>Prices per box of 10 vials${CFG.eurRate ? ` · € at $1 = €${CFG.eurRate}` : ''}. Updated ${CAT.updated}.</i>`;
}
function familyKb(cat, page) {
  const ci = CATS().indexOf(cat), fs_ = families(cat), per = 16, pages = Math.ceil(fs_.length / per);
  const items = fs_.slice(page * per, page * per + per);
  const kb = [];
  for (let i = 0; i < items.length; i += 2) kb.push(items.slice(i, i + 2).map((n) => ({ text: n.length > 30 ? n.slice(0, 29) + '…' : n, callback_data: `f:${CAT.products.findIndex((p) => p.name === n)}:${ci}:${page}` })));
  const nav = [];
  if (page > 0) nav.push({ text: '◀️ Prev', callback_data: `c:${ci}:${page - 1}` });
  if (page + 1 < pages) nav.push({ text: 'Next ▶️', callback_data: `c:${ci}:${page + 1}` });
  if (nav.length) kb.push(nav);
  kb.push([{ text: '⬅️ Categories', callback_data: 'cat' }, { text: '🏠 Menu', callback_data: 'menu' }]);
  return kb;
}
function search(q) {
  const n = q.toLowerCase().replace(/[^a-z0-9+]/g, '');
  if (n.length < 2) return [];
  return CAT.products.filter((p) => (p.name + p.code).toLowerCase().replace(/[^a-z0-9+]/g, '').includes(n));
}
function fullPriceList() {
  // clear, phone-friendly list: popular products with every size, then one line per product ("from $")
  const mg = (p) => p.size.split(' ×')[0].replace(/\s+/g, '');
  const cut = (t, n) => (t.length > n ? t.slice(0, n - 1) + '…' : t.padEnd(n));
  const of = (name) => CAT.products.filter((p) => p.name === name).sort((x, y) => x.price - y.price);
  let out = `💰 <b>${esc(CFG.name)} · PRICE LIST</b>\n<i>USD per box of 10 vials${CFG.eurRate ? ` · €1 ≈ $${(1 / CFG.eurRate).toFixed(2)}` : ''}</i>\n`;
  const pop = ['Tirzepatide', 'Retatrutide'].filter((n) => of(n).length);
  for (const n of pop) out += `\n🔥 <b>${esc(n.toUpperCase())}</b>\n<pre>${of(n).map((p) => `${mg(p).padStart(6)}  $${fmt(p.price)}`).join('\n')}</pre>\n`;
  for (const c of CATS()) {
    const rows = families(c).filter((n) => !pop.includes(n)).map((n) => {
      const ps = of(n), sizes = ps.length > 1 ? `${ps.length} sizes` : mg(ps[0]);
      return `${cut(n, 16)} ${sizes.padEnd(7)} $${fmt(ps[0].price)}${ps.length > 1 ? '+' : ''}`;
    }).sort((x, y) => x.localeCompare(y));
    if (rows.length) out += `\n<b>${esc(c.toUpperCase())}</b>\n<pre>${esc(rows.join('\n'))}</pre>\n`;
  }
  return out + `\n<i>$45+ = from $45 (more sizes)</i>\n🔎 All sizes of a product: type <b>/price</b> + name, e.g. <code>/price bpc</code>\n${CFG.freeFrom ? `🎁 <b>${CFG.freeFrom}+ boxes = FREE shipping</b> · sent the next day` : '🚚 Fast shipping, sent the next day'}` + (BOT.username ? `\n🛒 Order: ${deepLink('prices')}` : '') + `\n${FINE}`;
}

// ---------------------------------------------------------------- show screens (edit the message when coming from a button)
async function show(chatId, msgId, html, kb) {
  if (msgId) {
    try { return await tg('editMessageText', { chat_id: chatId, message_id: msgId, text: html, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: { inline_keyboard: kb } }); }
    catch (e) { if (/not modified/.test(e.message)) return; }
  }
  return send(chatId, html, kb);
}
async function screen(chatId, msgId, key, user) {
  if (key === 'menu') { delete S.mode[chatId]; save(); return show(chatId, msgId, T.welcome(user?.first_name), mainMenu(chatId)); }
  if (key === 'how') return show(chatId, msgId, T.how(), back());
  if (key === 'ship') return show(chatId, msgId, T.shipping(), back());
  if (key === 'qual') return show(chatId, msgId, T.quality(), [[{ text: '📄 View COAs', callback_data: 'coa' }, { text: '📸 How boxes arrive', callback_data: 'photo' }], ...back()]);
  if (key === 'coa') return sendCoas(chatId, '');
  if (key === 'photo') return sendBoxPhoto(chatId, [[{ text: '💰 Price list & order', callback_data: 'cat' }, { text: '🏠 Menu', callback_data: 'menu' }]]);
  if (key === 'part') return show(chatId, msgId, T.partner(), [[{ text: '💬 Talk to sales', callback_data: 'sales' }], ...back()]);
  if (key === 'sales') { S.mode[chatId] = 'sales'; save(); return show(chatId, msgId, T.sales(), [[{ text: '🏠 Menu', callback_data: 'menu' }]]); }
  if (key === 'cat') {
    const kb = CATS().map((c, i) => [{ text: `${c} (${families(c).length})`, callback_data: `c:${i}:0` }]);
    kb.push([{ text: '📄 Full price list', callback_data: 'all' }]);
    kb.push([{ text: '🏠 Menu', callback_data: 'menu' }]);
    return show(chatId, msgId, '💰 <b>Price list</b>\n\nPick a category, or just type a product name.', kb);
  }
  if (key === 'pop') {
    const ps = CAT.products.filter((p) => /^(TR|RT)\d/.test(p.code));
    return show(chatId, msgId, `🔥 <b>Popular boxes</b>\n\n<b>Tirzepatide</b>\n${ps.filter((p) => p.code.startsWith('TR')).map(line).join('\n')}\n\n<b>Retatrutide</b>\n${ps.filter((p) => p.code.startsWith('RT')).map(line).join('\n')}\n\n<i>${CAT.currency} per box of 10 vials.</i>`, back());
  }
  if (key === 'all') { await send(chatId, fullPriceList(), back('cat')); return; }
  if (key === 'cart') {
    const { rows, total } = cartLines(chatId);
    if (!rows.length) return show(chatId, msgId, '🧾 <b>Your order is empty</b>\n\nOpen the price list (or type a product name) and tap ➕ to add boxes.', [[{ text: '💰 Price list & order', callback_data: 'cat' }, { text: '🔥 Popular', callback_data: 'pop' }], [{ text: '🏠 Menu', callback_data: 'menu' }]]);
    const kb = Object.entries(S.cart[chatId]).filter(([c]) => byCode(c)).map(([c, q]) => [{ text: '➖', callback_data: `q:${c}:-1` }, { text: `${q}× ${c}`, callback_data: 'cart' }, { text: '➕', callback_data: `q:${c}:1` }, { text: '🗑', callback_data: `q:${c}:x` }]);
    kb.push([{ text: '✅ Place order', callback_data: 'checkout' }]);
    kb.push([{ text: '➕ Add more', callback_data: 'cat' }, { text: '🏠 Menu', callback_data: 'menu' }]);
    return show(chatId, msgId, `🧾 <b>Your order</b>\n\n${rows.join('\n')}\n\n<b>Total: ${usd(total)}</b> + shipping\n${CFG.shipping ? shipLine(S.cart[chatId]) : '<i>Shipping cost is confirmed by sales.</i>'}`, kb);
  }
  if (key === 'checkout') {
    if (!cartCount(chatId)) return screen(chatId, msgId, 'cart', user);
    S.mode[chatId] = 'checkout'; save();
    const { total } = cartLines(chatId), ship = shipFor(S.cart[chatId]);
    return show(chatId, msgId, `📮 <b>Almost done!</b> Your order: <b>${cartCount(chatId)} boxes</b> · ${usd(total)}${CFG.shipping ? ` + ${ship ? usd(ship) + ' shipping' : '🎁 FREE shipping'} = <b>${usd(total + ship)}</b>` : ''}\n\n✍️ <b>Type your shipping details below</b> and send them as <b>one message</b>:\n\n<code>John Smith\nMain Street 12\n1012 AB Amsterdam\nNetherlands\n+31 6 12345678</code>\n\n👉 Right after that you get your order number and the <b>payment link</b>${CFG.bunq && CFG.eurRate ? ' (bunq)' : ''}.`, [[{ text: '⬅️ Back to order', callback_data: 'cart' }, { text: '🏠 Menu', callback_data: 'menu' }]]);
  }
}

// ---------------------------------------------------------------- owner commands (Dutch)
const HELP_OWNER = `🛠 <b>Beheer (alleen jij ziet dit)</b>

<b>Kanaal</b>
/post tekst · plaatst een bericht in het kanaal met knoppen (Bestellen + Vraag via bot)
/post als <i>antwoord</i> op een bericht/foto/video · kopieert dat naar het kanaal met knoppen
/prijslijst · plaatst de volledige prijslijst in het kanaal
/knoppen · plaatst een vast menubericht in het kanaal

<b>Bestellingen</b>
Klanten bestellen in de bot (➕ → 🧾 My order → ✅ Place order). Je krijgt de bestelling met totaal en adres.
<b>/verzend 1001 25</b> · verzendkosten ($) instellen → klant krijgt het eindbedrag + betaalgegevens (en bunq.me-knop).
Of antwoord zelf op de bestelling. Knoppen: ✅ Betaald · 📦 Verzonden · ❌ Annuleren (klant krijgt automatisch bericht).
/bestellingen · laatste 15 bestellingen

<b>Klanten</b>
Berichten van klanten (Talk to sales) komen hier binnen. <b>Antwoord</b> erop (swipe ← of tik Antwoorden) en de bot stuurt het naar de klant.
/broadcast als antwoord op een bericht · stuurt het naar alle bot-gebruikers
/stats · aantal gebruikers

<b>COA's</b>
Stuur een foto of PDF met bijschrift <code>/coa TR10 Freedom Diagnostics</code> (meer codes mag: <code>/coa TR10 TR15 Janoshik</code>). Klanten typen <code>/coa tirz</code>.
/coas · overzicht · /coaweg TR10 · verwijderen

<b>Prijzen</b>
/prijs TR10 42 · prijs aanpassen
/nieuw CODE | Naam | 10mg × 10 vials | 55 · product toevoegen (categorie: Single peptides)
/weg CODE · product verwijderen
/zoek tirz · zoeken zoals een klant

/menu · het klantenmenu zien`;

function channelButtons() {
  if (!BOT.username) return [[{ text: '🛒 Order now', url: CFG.orderUrl }]];
  return [[{ text: '🛒 Order now', url: deepLink('prices') }], [{ text: '💬 Ask sales', url: deepLink('sales') }]];
}
async function ownerCommand(msg, cmd, arg) {
  const chat = msg.chat.id;
  const need = () => { if (!CFG.channel) { send(chat, '⚠️ Maak de bot eerst beheerder van je groep/kanaal (of zet CHANNEL in .env).'); return false; } return true; };
  switch (cmd) {
    case '/beheer': case '/help': return send(chat, HELP_OWNER);
    case '/stats': {
      const n = Object.keys(S.users).length, d7 = Object.values(S.users).filter((u) => Date.now() - (u.seen || 0) < 7 * 864e5).length;
      return send(chat, `📊 <b>${n}</b> gebruikers · <b>${d7}</b> actief in de laatste 7 dagen · <b>${CAT.products.length}</b> producten`);
    }
    case '/post': {
      if (!need()) return;
      if (msg.reply_to_message) await tg('copyMessage', { chat_id: CFG.channel, from_chat_id: chat, message_id: msg.reply_to_message.message_id, reply_markup: { inline_keyboard: channelButtons() } });
      else if (arg) await tg('sendMessage', { chat_id: CFG.channel, text: arg, disable_web_page_preview: true, reply_markup: { inline_keyboard: channelButtons() } });
      else return send(chat, 'Gebruik: /post tekst  of antwoord met /post op een bericht/foto.');
      return send(chat, '✅ Geplaatst in het kanaal.');
    }
    case '/prijslijst': {
      if (!need()) return;
      await postPriceList();
      return send(chat, `✅ Prijslijst geplaatst in de groep (de vorige is weggehaald).${CFG.listDays ? ` Hij wordt elke ${CFG.listDays} dagen automatisch vernieuwd.` : ''}`);
    }
    case '/knoppen': {
      if (!need()) return;
      await send(CFG.channel, `🛒 <b>${esc(CFG.name)}</b>\nHigh-grade peptide boxes · 10 vials per box · ${CAT.products.length} products\n\nTap below to order, see all prices or ask a question.\n\n${FINE}`, channelButtons());
      return send(chat, '✅ Menubericht geplaatst. Tip: zet het vast in het kanaal.');
    }
    case '/broadcast': {
      if (!msg.reply_to_message) return send(chat, 'Antwoord met /broadcast op het bericht dat je naar iedereen wilt sturen.');
      const ids = Object.keys(S.users).filter((id) => !isOwner(id));
      await send(chat, `📣 Versturen naar ${ids.length} gebruikers…`);
      let ok = 0, fail = 0;
      for (const id of ids) {
        try { await tg('copyMessage', { chat_id: id, from_chat_id: chat, message_id: msg.reply_to_message.message_id, reply_markup: { inline_keyboard: [[{ text: '🛒 Order now', callback_data: 'cat' }]] } }); ok++; }
        catch (e) { fail++; if (/blocked|deactivated|not found/i.test(e.message)) delete S.users[id]; }
        await sleep(60);
      }
      save();
      return send(chat, `✅ Verstuurd: ${ok} · mislukt: ${fail}`);
    }
    case '/prijs': {
      const [code, price] = arg.split(/\s+/);
      const p = CAT.products.find((x) => x.code.toLowerCase() === String(code).toLowerCase());
      if (!p || !(Number(price) > 0)) return send(chat, 'Gebruik: /prijs TR10 42');
      const old = p.price; p.price = Number(price); saveCatalog();
      return send(chat, `✅ ${esc(p.code)} ${esc(p.name)} ${esc(p.size)}: ${usd(old)} → <b>${usd(p.price)}</b>`);
    }
    case '/nieuw': {
      const [code, name, size, price] = arg.split('|').map((s) => s.trim());
      if (!code || !name || !size || !(Number(price) > 0)) return send(chat, 'Gebruik: /nieuw CODE | Naam | 10mg × 10 vials | 55');
      if (CAT.products.some((x) => x.code.toLowerCase() === code.toLowerCase())) return send(chat, 'Die code bestaat al. Gebruik /prijs om de prijs te wijzigen.');
      CAT.products.push({ code, name, size, price: Number(price), cat: 'Single peptides' }); saveCatalog();
      return send(chat, `✅ Toegevoegd: ${line(CAT.products.at(-1))}`);
    }
    case '/coa': return (msg.photo || msg.document || msg.reply_to_message) ? addCoa(msg, arg) : (arg ? sendCoas(chat, arg) : addCoa(msg, ''));
    case '/coas': {
      const ks = coaKeys();
      return send(chat, ks.length ? `📄 <b>COA's</b>\n${ks.map((c) => `<code>${c}</code> ${esc(byCode(c)?.name || '')} · ${S.coas[c].length}× ${esc([...new Set(S.coas[c].map((x) => x.lab).filter(Boolean))].join(', '))}`).join('\n')}` : 'Nog geen COA\'s. Stuur een foto/PDF met bijschrift <code>/coa TR10 Freedom Diagnostics</code>.');
    }
    case '/coaweg': {
      const c = byCode(arg)?.code; if (!c || !S.coas?.[c]) return send(chat, 'Gebruik: /coaweg TR10');
      delete S.coas[c]; save(); return send(chat, `🗑 COA's van <code>${c}</code> verwijderd.`);
    }
    case '/weg': {
      const i = CAT.products.findIndex((x) => x.code.toLowerCase() === arg.trim().toLowerCase());
      if (i < 0) return send(chat, 'Code niet gevonden. Gebruik: /weg CODE');
      const [p] = CAT.products.splice(i, 1); saveCatalog();
      return send(chat, `🗑 Verwijderd: ${esc(p.code)} ${esc(p.name)} ${esc(p.size)}`);
    }
    case '/zoek': return customerText(msg, arg);
    case '/bestellingen': {
      const os = Object.values(S.orders).sort((a, b) => b.no - a.no).slice(0, 15);
      if (!os.length) return send(chat, 'Nog geen bestellingen.');
      const st = { new: '🆕 nieuw', paid: '✅ betaald', sent: '📦 verzonden', cancel: '❌ geannuleerd' };
      return send(chat, `🧾 <b>Laatste bestellingen</b>\n\n${os.map((o) => `#${o.no} · ${esc(o.who)} · <b>${usd(o.total)}</b> · ${st[o.status]} · ${new Date(o.at).toLocaleDateString('nl-NL')}`).join('\n')}`);
    }
    case '/verzend': {
      const [no, amt] = arg.replace('#', '').split(/\s+/), o = S.orders[no], ship = Number(String(amt || '').replace(',', '.'));
      if (!o || !(ship >= 0) || amt === undefined) return send(chat, 'Gebruik: /verzend 1001 25  (bestelnummer + verzendkosten in $)');
      o.ship = ship; save(); await sendPay(no, false);
      return send(chat, `✅ Klant van #${no} heeft het eindbedrag gekregen: <b>${usd(o.total + ship)}</b> (incl. ${usd(ship)} verzending).`);
    }
    case '/menu': return screen(chat, null, 'menu', msg.from);
    default: return false;
  }
}

// ---------------------------------------------------------------- relay: customer → owners, owner reply → customer
async function toSales(msg) {
  const u = msg.from, who = `${esc([u.first_name, u.last_name].filter(Boolean).join(' '))}${u.username ? ' @' + esc(u.username) : ''}`;
  for (const o of CFG.owners) {
    const head = await send(o, `📩 <b>Bericht van klant</b> ${who} (<code>${u.id}</code>)\n<i>Antwoord op dit bericht of het bericht hieronder om terug te schrijven.</i>`);
    const copy = await tg('copyMessage', { chat_id: o, from_chat_id: msg.chat.id, message_id: msg.message_id });
    S.relay[`${o}:${head.message_id}`] = u.id; S.relay[`${o}:${copy.message_id}`] = u.id;
  }
  const keys = Object.keys(S.relay); if (keys.length > 4000) for (const k of keys.slice(0, keys.length - 4000)) delete S.relay[k];
  save();
}
async function ownerReply(msg) {
  const to = S.relay[`${msg.chat.id}:${msg.reply_to_message.message_id}`];
  if (!to) return false;
  await send(to, '💬 <b>Reply from sales:</b>');
  await tg('copyMessage', { chat_id: to, from_chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: [[{ text: '💬 Reply', callback_data: 'sales' }, { text: '🏠 Menu', callback_data: 'menu' }]] } });
  await send(msg.chat.id, '✅ Verstuurd naar de klant.');
  return true;
}

// ---------------------------------------------------------------- orders
async function productView(chatId, msgId, p, ctx) {
  const ps = CAT.products.filter((x) => x.name === p.name);
  return show(chatId, msgId, familyText(p.name) + '\n\nTap <b>➕</b> to add a box to your order.', [...addRow(ps, ctx),
    [{ text: cartLabel(chatId), callback_data: 'cart' }], [{ text: '⬅️ Back', callback_data: `c${ctx}` }, { text: '🏠 Menu', callback_data: 'menu' }]]);
}
function searchKb(old, uid) {     // refresh the cart counter on a search result after adding
  const kb = old?.inline_keyboard || [];
  return kb.map((row) => row.map((b) => (b.callback_data === 'cart' ? { ...b, text: cartLabel(uid) } : b)));
}
async function placeOrder(msg, details) {
  const uid = msg.chat.id, u = msg.from, { rows, total } = cartLines(uid);
  if (!rows.length) { delete S.mode[uid]; save(); return screen(uid, null, 'cart', u); }
  const no = S.nextOrder++;
  S.orders[no] = { no, uid, items: { ...S.cart[uid] }, total, details, status: 'new', at: Date.now(), who: [u.first_name, u.last_name].filter(Boolean).join(' '), username: u.username || '' };
  delete S.cart[uid]; delete S.mode[uid]; save();
  const who = `${esc(S.orders[no].who)}${u.username ? ' @' + esc(u.username) : ''} (<code>${uid}</code>)`;
  for (const o of CFG.owners) {
    const m = await send(o, `🛒 <b>NIEUWE BESTELLING #${no}</b>\nVan: ${who}\n\n${rows.join('\n')}\n\nProducten: ${usd(total)}\n${CFG.shipping ? (shipFor(S.orders[no].items) ? `Verzending: ${usd(shipFor(S.orders[no].items))}` : '🎁 Verzending: GRATIS') + `\n<b>Te betalen: ${usd(total + shipFor(S.orders[no].items))}</b>` : '<b>+ verzending</b>'}\n\n📮 <b>Verzendgegevens</b>\n${esc(details)}\n\n<i>De klant heeft het eindbedrag en de bunq-betaallink al gekregen. Antwoord op dit bericht om de klant te schrijven.</i>`,
      [[{ text: '✅ Betaald', callback_data: `o:${no}:paid` }, { text: '📦 Verzonden', callback_data: `o:${no}:sent` }], [{ text: '❌ Annuleren', callback_data: `o:${no}:cancel` }]]);
    S.relay[`${o}:${m.message_id}`] = uid;
  }
  save();
  S.mode[uid] = 'sales'; save();     // payment screenshots and questions go straight to sales
  if (CFG.shipping) { S.orders[no].ship = shipFor(S.orders[no].items); save(); return sendPay(no, true); }
  return send(uid, `✅ <b>Order #${no} received!</b>\n\n${rows.join('\n')}\n\n<b>Subtotal: ${usd(total)}</b> + shipping\n\nSales will confirm the shipping cost here and send you the payment details for the total.\n\n<i>Anything you send here now goes to sales.</i>`, [[{ text: '🏠 Menu', callback_data: 'menu' }]]);
}
// customer gets the final amount (goods + shipping) with the payment details / bunq.me button
async function sendPay(no, first) {
  const o = S.orders[no], all = o.total + (o.ship || 0);
  const lines = CFG.payment.map((l) => '• ' + esc(l)).join('\n');
  const how = (lines || CFG.bunq) ? `💳 <b>How to pay</b>\n${lines || '• bunq.me (button below)'}\n${esc(CFG.payNote).replace('order number', `order number (<b>#${no}</b>)`)}` : 'Sales will send you the payment details here.';
  const head = first ? `✅ <b>Order #${no} received!</b>\n\n${cartRows(o.items).join('\n')}\n\n` : `🧾 <b>Order #${no} – final amount</b>\n\n`;
  return send(o.uid, `${head}Products: ${usd(o.total)} (${boxes(o.items)} box${boxes(o.items) === 1 ? '' : 'es'})\n${o.ship ? `Fast shipping (next day): ${usd(o.ship)}` : '🎁 Shipping: <b>FREE</b> (next day)'}\n<b>To pay: ${usd(all)}</b>\n\n${how}\n\n<i>Anything you send here goes to sales.</i>`,
    [...bunqBtn(no, all), [{ text: '🏠 Menu', callback_data: 'menu' }]]);
}
async function orderStatus(cb, no, st) {
  const o = S.orders[no]; if (!o) return send(cb.message.chat.id, `Bestelling #${no} niet gevonden.`);
  o.status = st; save();
  const msg = { paid: `✅ <b>Payment received</b> for order #${no}. We are preparing your boxes.`, sent: `📦 <b>Order #${no} has been shipped!</b> You will receive the tracking number from sales.`, cancel: `❌ Order #${no} has been cancelled. Questions? Tap 💬 Talk to sales.` }[st];
  await send(o.uid, msg, [[{ text: '💬 Talk to sales', callback_data: 'sales' }, { text: '🏠 Menu', callback_data: 'menu' }]]).catch(() => {});
  const label = { paid: '✅ BETAALD', sent: '📦 VERZONDEN', cancel: '❌ GEANNULEERD' }[st];
  await tg('editMessageReplyMarkup', { chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: { inline_keyboard: st === 'paid' ? [[{ text: '📦 Verzonden', callback_data: `o:${no}:sent` }]] : [] } }).catch(() => {});
  return send(cb.message.chat.id, `${label}: bestelling #${no} · klant heeft bericht gekregen.${st === 'sent' ? ' Stuur de track & trace door op de bestelling te antwoorden.' : ''}`);
}

// ---------------------------------------------------------------- incoming
async function customerText(msg, text) {
  const hits = search(text);
  if (!hits.length) return send(msg.chat.id, `🔎 No product found for “${esc(text)}”.\nTry another name (e.g. <code>BPC</code>, <code>NAD</code>, <code>tirz</code>) or ask sales.`, [[{ text: '💰 Price list', callback_data: 'cat' }, { text: '💬 Talk to sales', callback_data: 'sales' }], [{ text: '🏠 Menu', callback_data: 'menu' }]]);
  const names = [...new Set(hits.map((p) => p.name))].slice(0, 8);
  const body = names.map((n) => `💊 <b>${esc(n)}</b>\n${CAT.products.filter((p) => p.name === n).map(line).join('\n')}`).join('\n\n');
  const ps = CAT.products.filter((p) => names.includes(p.name)).slice(0, 12);
  const kb = [...ps.reduce((rows, p, i) => { if (i % 2 === 0) rows.push([]); rows.at(-1).push({ text: `➕ ${p.code} · ${usd(p.price)}`, callback_data: `a:${p.code}` }); return rows; }, []),
    [{ text: cartLabel(msg.chat.id), callback_data: 'cart' }], [{ text: '💬 Ask sales', callback_data: 'sales' }, { text: '🏠 Menu', callback_data: 'menu' }]];
  return send(msg.chat.id, `${body}\n\n<i>${CAT.currency} per box of 10 vials. Tap ➕ to add a box to your order.</i>`, kb);
}
async function handle(msg) {
  if (msg.chat.type !== 'private') {
    // welcome new members in the group the bot manages
    if (msg.new_chat_members && String(msg.chat.id) === String(CFG.channel)) {
      const names = msg.new_chat_members.filter((m) => !m.is_bot).map((m) => esc(m.first_name)).join(', ');
      if (names) {
        if (S.welcomeMsg) await tg('deleteMessage', { chat_id: msg.chat.id, message_id: S.welcomeMsg }).catch(() => {});   // keep the group clean
        const pop = CAT.products.filter((p) => /^(TR|RT)\d/.test(p.code)).slice(0, 14).map((p) => `${esc(p.name)} ${esc(p.size.split(' ×')[0])} · <b>${usd(p.price)}</b>`).join('\n');
        const m = await send(msg.chat.id, `👋 Welcome ${names} to <b>${esc(CFG.name)}</b>!\n\n🔥 <b>Popular boxes</b> (10 vials)\n${pop}\n\n📋 Type <b>/pricelist</b> for all ${CAT.products.length} products, or <b>/price tirz</b> for one product.\n🛒 Order via the button below.\n${CFG.freeFrom ? `🎁 <b>Order ${CFG.freeFrom} boxes = FREE shipping</b> · sent the next day.` : '🚚 Fast shipping, sent the next day.'}`, channelButtons());
        S.welcomeMsg = m.message_id; save();
      }
    }
    return groupCommand(msg);
  }
  const id = msg.chat.id, u = msg.from;
  S.users[id] = { name: [u.first_name, u.last_name].filter(Boolean).join(' '), username: u.username || '', first: S.users[id]?.first || Date.now(), seen: Date.now() };
  save();
  const text = (msg.text || msg.caption || '').trim();

  if (!CFG.owners.length) return send(id, `Jouw Telegram-ID is <code>${id}</code>. Zet in .env: OWNER_ID=${id} en start de bot opnieuw.`);

  if (isOwner(id)) {
    if (msg.reply_to_message && !text.startsWith('/')) {
      if (await ownerReply(msg)) return;
      return send(id, '⚠️ Bij dit bericht hoort geen klant. Antwoord op het 📩-bericht of op het gekopieerde klantbericht eronder.');
    }
    const m = text.match(/^(\/\w+)(?:@\w+)?\s*([\s\S]*)$/);
    if (m && m[1] !== '/start') { const r = await ownerCommand(msg, m[1].toLowerCase(), m[2].trim()); if (r !== false) return; }
    if (m && m[1] === '/start') { await screen(id, null, 'menu', u); return send(id, 'ℹ️ Jij bent beheerder: /beheer voor alle commando\'s.'); }
  }

  const st = text.match(/^\/start(?:\s+(\S+))?/);
  if (st) {
    const p = st[1];
    if (p === 'sales') return screen(id, null, 'sales', u);
    if (p === 'prices') return screen(id, null, 'cat', u);
    return screen(id, null, 'menu', u);
  }
  if (/^\/coas?\b/i.test(text)) return sendCoas(id, text.replace(/^\/coas?(@\w+)?/i, '').trim());
  if (/^\/(menu|help)\b/.test(text)) return screen(id, null, 'menu', u);
  if (/^\/prices\b/.test(text)) return screen(id, null, 'cat', u);
  if (/^\/sales\b/.test(text)) return screen(id, null, 'sales', u);

  if (S.mode[id] === 'checkout') {
    if (!text || text.length < 15) return send(id, '📮 Please send your full shipping details as text (name, address, country, phone).', [[{ text: '⬅️ Back to order', callback_data: 'cart' }]]);
    return placeOrder(msg, text);
  }
  if (S.mode[id] === 'sales' || !text || text.length > 40) {   // photos, voice, long messages → sales
    await toSales(msg);
    return send(id, T.salesSent(), [[{ text: '🏠 Menu', callback_data: 'menu' }]]);
  }
  return customerText(msg, text);
}
async function handleCallback(cb) {
  const chatId = cb.message?.chat.id, msgId = cb.message?.message_id, d = cb.data || '';
  if (!d.startsWith('a:')) tg('answerCallbackQuery', { callback_query_id: cb.id }).catch(() => {});
  if (!chatId) return;
  let m;
  if ((m = d.match(/^c:(\d+):(\d+)$/))) {
    const cat = CATS()[Number(m[1])]; if (!cat) return screen(chatId, msgId, 'cat');
    return show(chatId, msgId, `💰 <b>${esc(cat)}</b>\n\nTap a product to see all sizes and prices.`, familyKb(cat, Number(m[2])));
  }
  if ((m = d.match(/^f:(\d+):(\d+):(\d+)$/))) {
    const p = CAT.products[Number(m[1])]; if (!p) return screen(chatId, msgId, 'cat');
    return productView(chatId, msgId, p, `:${m[2]}:${m[3]}`);
  }
  if ((m = d.match(/^a:([^:]+)(?::(\d+):(\d+))?$/))) {          // add one box
    const p = byCode(m[1]); if (!p) return;
    const c = cartOf(chatId); c[p.code] = (c[p.code] || 0) + 1; save();
    tg('answerCallbackQuery', { callback_query_id: cb.id, text: `✅ Added ${p.code} · now ${c[p.code]} box${c[p.code] > 1 ? 'es' : ''} (${usd(p.price * c[p.code])})` }).catch(() => {});
    if (m[2] !== undefined) return productView(chatId, msgId, p, `:${m[2]}:${m[3]}`);
    return tg('editMessageReplyMarkup', { chat_id: chatId, message_id: msgId, reply_markup: { inline_keyboard: searchKb(cb.message.reply_markup, chatId) } }).catch(() => {});
  }
  if ((m = d.match(/^q:([^:]+):(-?1|x)$/))) {                    // change quantity in the cart
    const c = cartOf(chatId);
    if (m[2] === 'x') delete c[m[1]]; else { c[m[1]] = Math.max(0, (c[m[1]] || 0) + Number(m[2])); if (!c[m[1]]) delete c[m[1]]; }
    save(); return screen(chatId, msgId, 'cart', cb.from);
  }
  if ((m = d.match(/^o:(\d+):(paid|sent|cancel)$/)) && isOwner(cb.from.id)) return orderStatus(cb, Number(m[1]), m[2]);
  return screen(chatId, msgId, d, cb.from);
}

// the bot was added to / made admin of a group or channel: remember it (only when an owner did it)
async function botAdded(cm) {
  const st = cm.new_chat_member?.status, chat = cm.chat;
  if (!['administrator', 'member'].includes(st) || chat.type === 'private') return;
  if (!isOwner(cm.from?.id)) return;
  if (st === 'administrator' && !process.env.CHANNEL) { S.channel = String(chat.id); CFG.channel = S.channel; save(); }
  for (const o of CFG.owners) await send(o, st === 'administrator'
    ? `✅ Ik ben beheerder van <b>${esc(chat.title || '')}</b> (<code>${chat.id}</code>).${process.env.CHANNEL ? '' : ' Dit is nu het kanaal/de groep voor /post, /prijslijst en /knoppen.'}`
    : `ℹ️ Ik ben toegevoegd aan <b>${esc(chat.title || '')}</b>. Maak me <b>beheerder</b> zodat ik berichten kan plaatsen.`).catch(() => {});
}

// ---------------------------------------------------------------- COAs (lab certificates)
// owner: send a photo/PDF with caption "/coa TR10 Freedom Diagnostics" (or reply "/coa TR10 …" to it)
const coaKeys = () => Object.keys(S.coas || {}).filter((c) => S.coas[c]?.length);
function coaFind(q) {
  const exact = byCode(q);
  const ps = exact ? [exact] : search(q);
  return ps.filter((p) => S.coas?.[p.code]?.length);
}
async function sendCoas(chat, q, opts = {}) {
  const ps = q ? coaFind(q) : [];
  if (!q || !ps.length) {
    const have = coaKeys().map(byCode).filter(Boolean);
    const list = have.length ? `\n\n📄 <b>COAs available for:</b>\n${[...new Set(have.map((p) => p.name))].map(esc).join(' · ')}` : '';
    return send(chat, `${q ? `No COA online yet for "<b>${esc(q)}</b>". Ask sales, we send it on request.` : '📄 Type <b>/coa</b> + product, e.g. <code>/coa tirz</code> or <code>/coa TR10</code>.'}${list}`, [[{ text: '💬 Ask sales for a COA', url: BOT.username ? deepLink('sales') : CFG.orderUrl }]], opts);
  }
  const seen = new Map();   // one certificate covering several codes is sent once, captioned with all of them
  for (const p of ps) for (const c of S.coas[p.code]) { if (!seen.has(c.id)) seen.set(c.id, { c, ps: [] }); seen.get(c.id).ps.push(p); }
  for (const { c, ps: list } of [...seen.values()].slice(0, 8)) {
    const caption = `📄 <b>COA · ${esc(list[0].name)} ${list.map((p) => esc(p.size.split(' ×')[0])).join(' / ')}</b> ${list.map((p) => `<code>${esc(p.code)}</code>`).join(' ')}${c.lab ? `\n🔬 ${esc(c.lab)}` : ''}`;
    await tg(c.kind === 'photo' ? 'sendPhoto' : 'sendDocument', { chat_id: chat, [c.kind === 'photo' ? 'photo' : 'document']: c.id, caption, parse_mode: 'HTML', ...opts });
  }
}
async function addCoa(msg, arg) {
  const src = (msg.photo || msg.document) ? msg : msg.reply_to_message;
  const media = src?.photo ? { kind: 'photo', id: src.photo.at(-1).file_id } : src?.document ? { kind: 'document', id: src.document.file_id } : null;
  const words = arg.split(/[\s,]+/).filter(Boolean), codes = [], lab = [];
  for (const w of words) (byCode(w) && !lab.length ? codes.push(byCode(w).code) : lab.push(w));
  if (!media || !codes.length) return send(msg.chat.id, '📄 <b>COA toevoegen:</b> stuur een foto of PDF met als bijschrift\n<code>/coa TR10 Freedom Diagnostics</code>\n(meerdere codes mag: <code>/coa TR10 TR15 Janoshik</code>)\n\nOf antwoord op de foto/PDF met die tekst.\n/coas · overzicht · /coaweg TR10 · verwijderen');
  S.coas = S.coas || {};
  for (const c of codes) (S.coas[c] = S.coas[c] || []).push({ ...media, lab: lab.join(' '), at: Date.now() });
  save();
  return send(msg.chat.id, `✅ COA opgeslagen voor ${codes.map((c) => `<code>${c}</code>`).join(', ')}${lab.length ? ` (${esc(lab.join(' '))})` : ''}. Klanten krijgen hem met <code>/coa ${codes[0]}</code>.`);
}

// commands anyone can use in the group: /pricelist, /price name, /order, /help
async function groupCommand(msg) {
  const m = (msg.text || '').match(/^\/(pricelist|prices|prijslijst|list|price|prijs|boxes|photo|coa|coas|order|menu|help|start)(?:@(\w+))?\s*([\s\S]*)$/i);
  if (!m || (m[2] && BOT.username && m[2].toLowerCase() !== BOT.username.toLowerCase())) return;
  const cmd = m[1].toLowerCase(), arg = m[3].trim(), chat = msg.chat.id, opts = { reply_to_message_id: msg.message_id, allow_sending_without_reply: true };
  if (['pricelist', 'prices', 'prijslijst', 'list'].includes(cmd)) {
    if (String(chat) === String(CFG.channel)) {
      if (Date.now() - (S.lastList || 0) < 2 * 60e3) return send(chat, '👆 The full price list was just posted above.', null, opts);
      return postPriceList();
    }
    return send(chat, fullPriceList(), channelButtons());
  }
  if (cmd === 'boxes' || cmd === 'photo') return sendBoxPhoto(chat, channelButtons(), opts);
  if (cmd === 'coa' || cmd === 'coas') return sendCoas(chat, arg, opts);
  if ((cmd === 'price' || cmd === 'prijs') && arg) {
    const hits = search(arg).slice(0, 12);
    if (!hits.length) return send(chat, `No product found for "${esc(arg)}". Type /pricelist for everything.`, null, opts);
    return send(chat, `${hits.map((p) => `<code>${esc(p.code)}</code> ${esc(p.name)} ${esc(p.size)} · <b>${usd(p.price)}</b>`).join('\n')}\n\n<i>Per box of 10 vials · fast shipping, sent the next day.</i>`, channelButtons(), opts);
  }
  return send(chat, `🛒 <b>${esc(CFG.name)}</b>\n\n/pricelist · all ${CAT.products.length} products with prices\n/price tirz · prices for one product\n/boxes · photo of how the boxes arrive\n/coa tirz · lab certificates (COA)\n\nOrder or ask sales with the buttons 👇`, channelButtons(), opts);
}

// price list in the group: replaces the previous one, repeats every AUTO_PRICELIST_DAYS
async function postPriceList() {
  for (const id of S.listMsgs || []) await tg('deleteMessage', { chat_id: CFG.channel, message_id: id }).catch(() => {});
  const m = await send(CFG.channel, fullPriceList(), channelButtons());
  S.listMsgs = m.ids; S.lastList = Date.now(); save();
}
async function autoPriceList() {
  if (!CFG.channel || !CFG.listDays || Date.now() - (S.lastList || 0) < CFG.listDays * 864e5) return;
  await postPriceList().catch((e) => { console.error('prijslijst:', e.message); S.lastList = Date.now() - (CFG.listDays * 864e5) + 36e5; save(); });  // retry in 1h
}

// ---------------------------------------------------------------- start
BOT = await tg('getMe').catch((e) => { console.error(e.message); if (/Unauthorized|Not Found/i.test(e.message)) { console.error('TELEGRAM_TOKEN klopt niet.'); process.exit(1); } return BOT; });
console.log(`✅ ${CFG.name} bot gestart als @${BOT.username} · ${CAT.products.length} producten · kanaal: ${CFG.channel || '(niet ingesteld)'}`);
await tg('setMyCommands', { commands: [
  { command: 'start', description: 'Main menu' }, { command: 'prices', description: 'Price list' }, { command: 'sales', description: 'Talk to sales' },
] }).catch((e) => console.error(e.message));
await tg('setMyCommands', { scope: { type: 'all_group_chats' }, commands: [
  { command: 'pricelist', description: 'All products & prices' }, { command: 'price', description: 'Price of one product, e.g. /price tirz' }, { command: 'boxes', description: 'How the boxes arrive (photo)' }, { command: 'coa', description: 'Lab certificates, e.g. /coa tirz' }, { command: 'order', description: 'Order or ask sales' },
] }).catch((e) => console.error(e.message));
await tg('setMyDescription', { description: `${CFG.name}: high-grade peptide boxes, 10 vials per box, ${CAT.products.length} products. Prices, ordering and direct contact with sales. For research use only.` }).catch(() => {});
await tg('setMyShortDescription', { short_description: `${CFG.name} · prices, orders & sales support` }).catch(() => {});

for (;;) {
  try {
    await autoPriceList();
    const ups = await tg('getUpdates', { offset: S.offset, timeout: 50, allowed_updates: ['message', 'callback_query', 'my_chat_member'] });
    for (const u of ups) {
      S.offset = u.update_id + 1; save();
      if (u.message) await handle(u.message).catch((e) => console.error('message:', e.message));
      else if (u.callback_query) await handleCallback(u.callback_query).catch((e) => console.error('button:', e.message));
      else if (u.my_chat_member) await botAdded(u.my_chat_member).catch((e) => console.error('member:', e.message));
    }
  } catch (e) {
    console.error('Telegram:', e.message);
    if (/Unauthorized|Not Found/i.test(e.message)) { console.error('TELEGRAM_TOKEN klopt niet.'); process.exit(1); }
    await sleep(5000);
  }
}
