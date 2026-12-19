// Wholesale Boxes 99% — Telegram bot for the HG wholesale channel.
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
  channel: process.env.CHANNEL || '',                                    // @username or -100… id
  channelLink: process.env.CHANNEL_LINK || '',                           // https://t.me/… (invite link for private channels)
  orderUrl: process.env.ORDER_URL || 'https://hgpep.com/wholesale',
  site: process.env.SITE || 'hgpep.com',
  whatsapp: process.env.WHATSAPP || '',                                  // e.g. https://wa.me/…
  contact: process.env.CONTACT || '@Hgpep',
  name: process.env.SHOP_NAME || 'Wholesale Boxes 99%',
  api: process.env.TG_API || 'https://api.telegram.org',                 // only changed for testing
};
if (!CFG.token) { console.error('TELEGRAM_TOKEN ontbreekt in wholesale-bot/.env (zie .env.voorbeeld)'); process.exit(1); }

const DATA = path.join(HERE, 'data');
fs.mkdirSync(DATA, { recursive: true });
const STATE_FILE = path.join(DATA, 'state.json');
const CATALOG_FILE = path.join(HERE, 'catalog.json');

let S = { users: {}, relay: {}, mode: {}, offset: 0 };
try { S = { ...S, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) }; } catch {}
let saveTimer = null;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => fs.writeFileSync(STATE_FILE, JSON.stringify(S, null, 1)), 300); };

let CAT = JSON.parse(fs.readFileSync(CATALOG_FILE, 'utf8'));
const saveCatalog = () => { CAT.updated = new Date().toISOString().slice(0, 10); fs.writeFileSync(CATALOG_FILE, JSON.stringify(CAT, null, 1)); };

// ---------------------------------------------------------------- Telegram
async function tg(method, body = {}) {
  const r = await fetch(`${CFG.api}/bot${CFG.token}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
  return j.result;
}
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
async function send(chat_id, html, kb, extra = {}) {
  const parts = [];
  let cur = '';
  for (const line of String(html).split('\n')) { if ((cur + line).length > 3800) { parts.push(cur); cur = ''; } cur += line + '\n'; }
  parts.push(cur);
  let last;
  for (let i = 0; i < parts.length; i++) {
    last = await tg('sendMessage', { chat_id, text: parts[i].trim() || '…', parse_mode: 'HTML', disable_web_page_preview: true,
      ...(i === parts.length - 1 && kb ? { reply_markup: { inline_keyboard: kb } } : {}), ...extra });
  }
  return last;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isOwner = (id) => CFG.owners.includes(String(id));
let BOT = { username: '' };
const deepLink = (p) => `https://t.me/${BOT.username}?start=${p}`;

// ---------------------------------------------------------------- texts (customers, English)
const FINE = '<i>Products are supplied without labels; images are for display only. For research use only. Not for human consumption.</i>';
const T = {
  welcome: (n) => `👋 <b>Welcome${n ? ', ' + esc(n) : ''}, to ${esc(CFG.name)}</b>
High-grade peptide boxes by <b>HG Peptide</b>, with clear pricing and 10 vials per box.

🔹 ${CAT.products.length} products · simple USD box prices
🔹 Batch documentation for applicable batches
🔹 Direct fulfillment with tracking
🔹 Quality promise: up to 10× compensation*

Choose an option below, or just <b>type a product name</b> (for example <code>tirzepatide</code> or <code>BPC</code>) to see the prices.

<i>*If a verifiable third-party lab confirms a tested batch fails the agreed specification. Terms apply.</i>`,
  how: () => `📦 <b>How to order</b>

1️⃣ Check the price list here in the bot, or open the order page.
2️⃣ Add your boxes to the cart on <b>${esc(CFG.site)}</b>, or send us your list (product code + number of boxes) via <b>💬 Talk to sales</b>.
3️⃣ Pay with <b>Alibaba.com payment</b> (default). For crypto, ask sales for the wallet address.
4️⃣ We ship and send you the tracking number.

💡 New here? <b>Start small. Test it. Compare the difference.</b>`,
  shipping: () => `🚚 <b>Shipping & fulfillment</b>

✓ Shipping to you, or directly to your customer (approved partners)
✓ Order-by-order fulfillment, no need to hold stock
✓ Tracking is sent after fulfillment

Shipping time and cost depend on your country and order size. Ask <b>💬 Talk to sales</b> for an exact quote before you order.`,
  quality: () => `🔬 <b>Quality & documentation</b>

Quality is built into every step: purification, formulation, precise filling, controlled lyophilization, solvent and moisture control, and final testing.

✓ Batch documentation (COA) for applicable products and batches, ask sales for the COA of your product
✓ Product code, strength and box size shown before ordering

🛡 <b>Quality promise</b>
If an independent, verifiable third-party laboratory confirms that a tested batch fails the agreed specification, compensation of up to <b>10×</b> the tested product value may apply under the quality guarantee terms.

${FINE}`,
  partner: () => `🤝 <b>HG Partner Program</b>

01 · <b>Free to start.</b> No membership fee, no large upfront inventory.
02 · <b>Ready-to-use storefront.</b> No need to build a website yourself.
03 · <b>Fulfillment support.</b> We ship, you focus on your market.
04 · <b>Partner pricing.</b> Better terms as verified volume grows.

Interested? Tap <b>💬 Talk to sales</b> and tell us a bit about what you do.`,
  sales: () => `💬 <b>Talk to sales</b>

Type your message now: questions, a quote request or your order list (product code + number of boxes, e.g. <code>TR10 x 5, RT5 x 3</code>).
A sales rep will reply here as soon as possible.

Tap <b>🏠 Menu</b> when you are done.`,
  salesSent: () => '✅ Sent to sales. You will get the reply here in this chat.',
};

function mainMenu() {
  const kb = [
    [{ text: '🛒 Order wholesale', url: CFG.orderUrl }],
    [{ text: '💰 Price list', callback_data: 'cat' }, { text: '🔥 Popular', callback_data: 'pop' }],
    [{ text: '📦 How to order', callback_data: 'how' }, { text: '🚚 Shipping', callback_data: 'ship' }],
    [{ text: '🔬 Quality & COA', callback_data: 'qual' }, { text: '🤝 Partner program', callback_data: 'part' }],
    [{ text: '💬 Talk to sales', callback_data: 'sales' }],
  ];
  const links = [];
  if (CFG.channelLink) links.push({ text: '📢 Our channel', url: CFG.channelLink });
  if (CFG.whatsapp) links.push({ text: '🟢 WhatsApp', url: CFG.whatsapp });
  if (links.length) kb.push(links);
  return kb;
}
const back = (to = 'menu') => [[{ text: '⬅️ Back', callback_data: to }, { text: '🏠 Menu', callback_data: 'menu' }], [{ text: '🛒 Order wholesale', url: CFG.orderUrl }]];

// ---------------------------------------------------------------- catalog
const usd = (n) => `$${Number.isInteger(Number(n)) ? Number(n) : Number(n).toFixed(2)}`;
const families = (cat) => [...new Set(CAT.products.filter((p) => !cat || p.cat === cat).map((p) => p.name))];
const CATS = () => [...new Set(CAT.products.map((p) => p.cat))];
const line = (p) => `<code>${esc(p.code)}</code> · ${esc(p.size)} · <b>${usd(p.price)}</b>/box`;
function familyText(name) {
  const ps = CAT.products.filter((p) => p.name === name);
  return `💊 <b>${esc(name)}</b>\n\n${ps.map(line).join('\n')}\n\n<i>Prices in ${CAT.currency} per box of 10 vials. Updated ${CAT.updated}.</i>`;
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
  let out = `💰 <b>${esc(CFG.name)} · price list</b>\n<i>${CAT.currency} per box of 10 vials · updated ${CAT.updated}</i>\n`;
  for (const c of CATS()) {
    out += `\n<b>${esc(c.toUpperCase())}</b>\n`;
    for (const name of families(c)) out += `• ${esc(name)}: ${CAT.products.filter((p) => p.name === name).map((p) => `${esc(p.size.split(' ×')[0])} ${usd(p.price)}`).join(' · ')}\n`;
  }
  return out + `\n🛒 Order: ${esc(CFG.orderUrl)}\n${FINE}`;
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
  if (key === 'menu') { delete S.mode[chatId]; save(); return show(chatId, msgId, T.welcome(user?.first_name), mainMenu()); }
  if (key === 'how') return show(chatId, msgId, T.how(), back());
  if (key === 'ship') return show(chatId, msgId, T.shipping(), back());
  if (key === 'qual') return show(chatId, msgId, T.quality(), back());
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
}

// ---------------------------------------------------------------- owner commands (Dutch)
const HELP_OWNER = `🛠 <b>Beheer (alleen jij ziet dit)</b>

<b>Kanaal</b>
/post tekst · plaatst een bericht in het kanaal met knoppen (Bestellen + Vraag via bot)
/post als <i>antwoord</i> op een bericht/foto/video · kopieert dat naar het kanaal met knoppen
/prijslijst · plaatst de volledige prijslijst in het kanaal
/knoppen · plaatst een vast menubericht in het kanaal

<b>Klanten</b>
Berichten van klanten (Talk to sales) komen hier binnen. <b>Antwoord</b> erop (swipe ← of tik Antwoorden) en de bot stuurt het naar de klant.
/broadcast als antwoord op een bericht · stuurt het naar alle bot-gebruikers
/stats · aantal gebruikers

<b>Prijzen</b>
/prijs TR10 42 · prijs aanpassen
/nieuw CODE | Naam | 10mg × 10 vials | 55 · product toevoegen (categorie: Single peptides)
/weg CODE · product verwijderen
/zoek tirz · zoeken zoals een klant

/menu · het klantenmenu zien`;

function channelButtons() {
  const kb = [[{ text: '🛒 Order now', url: CFG.orderUrl }]];
  if (BOT.username) kb.push([{ text: '💰 Price list', url: deepLink('prices') }, { text: '💬 Ask sales', url: deepLink('sales') }]);
  return kb;
}
async function ownerCommand(msg, cmd, arg) {
  const chat = msg.chat.id;
  const need = () => { if (!CFG.channel) { send(chat, '⚠️ Zet eerst CHANNEL=@jouwkanaal in .env en maak de bot beheerder van het kanaal.'); return false; } return true; };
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
      await send(CFG.channel, fullPriceList(), channelButtons());
      return send(chat, '✅ Prijslijst geplaatst in het kanaal.');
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
        try { await tg('copyMessage', { chat_id: id, from_chat_id: chat, message_id: msg.reply_to_message.message_id, reply_markup: { inline_keyboard: [[{ text: '🛒 Order now', url: CFG.orderUrl }]] } }); ok++; }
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
    case '/weg': {
      const i = CAT.products.findIndex((x) => x.code.toLowerCase() === arg.trim().toLowerCase());
      if (i < 0) return send(chat, 'Code niet gevonden. Gebruik: /weg CODE');
      const [p] = CAT.products.splice(i, 1); saveCatalog();
      return send(chat, `🗑 Verwijderd: ${esc(p.code)} ${esc(p.name)} ${esc(p.size)}`);
    }
    case '/zoek': return customerText(msg, arg);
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

// ---------------------------------------------------------------- incoming
async function customerText(msg, text) {
  const hits = search(text);
  if (!hits.length) return send(msg.chat.id, `🔎 No product found for “${esc(text)}”.\nTry another name (e.g. <code>BPC</code>, <code>NAD</code>, <code>tirz</code>) or ask sales.`, [[{ text: '💰 Price list', callback_data: 'cat' }, { text: '💬 Talk to sales', callback_data: 'sales' }], [{ text: '🏠 Menu', callback_data: 'menu' }]]);
  const names = [...new Set(hits.map((p) => p.name))].slice(0, 8);
  const body = names.map((n) => `💊 <b>${esc(n)}</b>\n${CAT.products.filter((p) => p.name === n).map(line).join('\n')}`).join('\n\n');
  return send(msg.chat.id, `${body}\n\n<i>${CAT.currency} per box of 10 vials.</i>`, [[{ text: '🛒 Order wholesale', url: CFG.orderUrl }], [{ text: '💬 Ask sales', callback_data: 'sales' }, { text: '🏠 Menu', callback_data: 'menu' }]]);
}
async function handle(msg) {
  if (msg.chat.type !== 'private') return;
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
  if (/^\/(menu|help)\b/.test(text)) return screen(id, null, 'menu', u);
  if (/^\/prices\b/.test(text)) return screen(id, null, 'cat', u);
  if (/^\/sales\b/.test(text)) return screen(id, null, 'sales', u);

  if (S.mode[id] === 'sales' || !text || text.length > 40) {   // photos, voice, long messages → sales
    await toSales(msg);
    return send(id, T.salesSent(), [[{ text: '🏠 Menu', callback_data: 'menu' }]]);
  }
  return customerText(msg, text);
}
async function handleCallback(cb) {
  const chatId = cb.message?.chat.id, msgId = cb.message?.message_id, d = cb.data || '';
  tg('answerCallbackQuery', { callback_query_id: cb.id }).catch(() => {});
  if (!chatId) return;
  let m;
  if ((m = d.match(/^c:(\d+):(\d+)$/))) {
    const cat = CATS()[Number(m[1])]; if (!cat) return screen(chatId, msgId, 'cat');
    return show(chatId, msgId, `💰 <b>${esc(cat)}</b>\n\nTap a product to see all sizes and prices.`, familyKb(cat, Number(m[2])));
  }
  if ((m = d.match(/^f:(\d+):(\d+):(\d+)$/))) {
    const p = CAT.products[Number(m[1])]; if (!p) return screen(chatId, msgId, 'cat');
    return show(chatId, msgId, familyText(p.name), [[{ text: '🛒 Order wholesale', url: CFG.orderUrl }], [{ text: '💬 Ask sales', callback_data: 'sales' }], [{ text: '⬅️ Back', callback_data: `c:${m[2]}:${m[3]}` }, { text: '🏠 Menu', callback_data: 'menu' }]]);
  }
  return screen(chatId, msgId, d, cb.from);
}

// ---------------------------------------------------------------- start
BOT = await tg('getMe').catch((e) => { console.error(e.message); if (/Unauthorized|Not Found/i.test(e.message)) { console.error('TELEGRAM_TOKEN klopt niet.'); process.exit(1); } return BOT; });
console.log(`✅ ${CFG.name} bot gestart als @${BOT.username} · ${CAT.products.length} producten · kanaal: ${CFG.channel || '(niet ingesteld)'}`);
await tg('setMyCommands', { commands: [
  { command: 'start', description: 'Main menu' }, { command: 'prices', description: 'Price list' }, { command: 'sales', description: 'Talk to sales' },
] }).catch((e) => console.error(e.message));
await tg('setMyDescription', { description: `${CFG.name}: high-grade peptide boxes, 10 vials per box, ${CAT.products.length} products. Prices, ordering and direct contact with sales. For research use only.` }).catch(() => {});
await tg('setMyShortDescription', { short_description: `${CFG.name} · prices, orders & sales support` }).catch(() => {});

for (;;) {
  try {
    const ups = await tg('getUpdates', { offset: S.offset, timeout: 50, allowed_updates: ['message', 'callback_query'] });
    for (const u of ups) {
      S.offset = u.update_id + 1; save();
      if (u.message) await handle(u.message).catch((e) => console.error('message:', e.message));
      else if (u.callback_query) await handleCallback(u.callback_query).catch((e) => console.error('button:', e.message));
    }
  } catch (e) {
    console.error('Telegram:', e.message);
    if (/Unauthorized|Not Found/i.test(e.message)) { console.error('TELEGRAM_TOKEN klopt niet.'); process.exit(1); }
    await sleep(5000);
  }
}
