// Ghost Poster: de Telegram-bot in je groep.
//
// Voor leden:   /deals /prijs /peptides /info /reken /coa /korting /regels /alarm /voorraad /mijnalarmen /alarmuit /help
// Voor de groep: welkom, "ik ben geen bot"-knop, anti-spam (links van andere shops, scams), systeemberichten opruimen,
//                peptide van de week, nieuws vastpinnen (dat laatste doet social.js)
// Voor jou:      dagelijks overzicht en /stats in een privébericht
//
// Prijzen komen ALLEEN van de ingestelde shop (bijv. nlpeptideshop.nl), uit de prijsvolger.
// Werkt met long polling (getUpdates): geen webhook of open poort nodig, dus ook op een telefoon.

const fs = require('fs');
const path = require('path');
const INFO = require('./peptide-info');
const QUIZ = require('./peptide-quiz');
const card = require('./card');
const quiet = require('./quiet');
const video = require('./video');
const createAI = require('./ai');

module.exports = function createBot({ dir, getSettings, saveSettings, tg, pwData, money, footer, xLimit = () => 280, xLength = t => t.length, fetchNews = async () => [], makeBackup = null, pub = null }) {
  const st = () => getSettings().bot;
  // ---------- Reclame-rem: hooguit een paar verkoopberichten per dag in de groep, met tijd ertussen ----------
  // Geldt voor: voorraad, deals, prijsdalingen, nieuw/weer op voorraad, acties, peptide van de week, shop-posts uit de planning.
  // Weetjes, nieuws, quiz en peilingen tellen niet mee. Wat niet in de groep mag, krijg jij nog wel als bericht (📤 Delen).
  function adCfg() { const a = st().ads || {}; return { on: a.enabled !== false, perDay: Number.isFinite(+a.perDay) ? Math.max(0, +a.perDay) : 2, gapHours: Number.isFinite(+a.gapHours) ? Math.max(0, +a.gapHours) : 4 }; }
  function adState() { const day = nl().day; D.ads ||= {}; if (D.ads.day !== day) D.ads = { day, n: 0, last: D.ads.last || 0, skipped: 0 }; return D.ads; }
  function adOk(kind) {
    const c = adCfg();
    if (!c.on) return true;
    const a = adState();
    if (a.n >= c.perDay || Date.now() - (a.last || 0) < c.gapHours * 3600e3) { a.skipped = (a.skipped || 0) + 1; save(); return false; }
    a.n++; a.last = Date.now(); a.kinds = [...(a.kinds || []), kind]; save(); return true;
  }
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const host = u => { try { return new URL(/^https?:/.test(u) ? u : 'https://' + u).host.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
  const mention = u => `<a href="tg://user?id=${u.id}">${esc(u.first_name || u.username || 'daar')}</a>`;
  const isGroup = c => c && (c.type === 'group' || c.type === 'supergroup');
  const DISCLAIMER = '<i>ℹ️ Alleen ter informatie, geen medisch advies.</i>';

  // ---------- Opslag ----------
  const FILE = path.join(dir, 'data', 'social', 'bot-data.json');
  let D = { users: {}, alarms: [], pending: {}, stats: {}, spotIdx: 0, lastSpot: '', lastSummary: '', welcomeMsg: {} };
  try { D = { ...D, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}
  let saveTimer;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(D)); }, 500); };

  // Tijd in Nederland, ook als de server in UTC draait.
  function nl() {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
      .formatToParts(new Date()).map(x => [x.type, x.value]));
    return { day: `${p.year}-${p.month}-${p.day}`, h: +p.hour, m: +p.minute, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
  }
  const past = (t, time) => { const [h, m] = String(time || '00:00').split(':').map(Number); return t.h > h || (t.h === h && t.m >= m); };
  // Gevraagd maar niet in de shop (voor "Wat leden willen").
  function statMiss(name) {
    const n = String(name || '').trim().slice(0, 40);
    if (!n) return;
    const s = (D.stats[nl().day] ||= { joins: 0, verified: 0, kicked: 0, spam: 0, muted: 0, questions: 0, alarms: 0, peptides: {} });
    s.misses ||= {};
    s.misses[n] = (s.misses[n] || 0) + 1; save();
  }
  function statSet(key, value) {
    const s = (D.stats[nl().day] ||= { joins: 0, verified: 0, kicked: 0, spam: 0, muted: 0, questions: 0, alarms: 0, peptides: {} });
    s[key] = value; save();
  }
  function stat(key, peptide) {
    const s = (D.stats[nl().day] ||= { joins: 0, verified: 0, kicked: 0, spam: 0, muted: 0, questions: 0, alarms: 0, peptides: {} });
    if (key) s[key] = (s[key] || 0) + 1;
    if (peptide) s.peptides[peptide] = (s.peptides[peptide] || 0) + 1;
    const keep = Object.keys(D.stats).sort().slice(-60); D.stats = Object.fromEntries(keep.map(k => [k, D.stats[k]]));
    save();
  }

  // ---------- Prijzen van de gekozen shop ----------
  function shopOffers() {
    const s = st();
    const want = host(s.shop || '');
    const { shops, offers } = pwData(s.region || 'nl');
    const shop = shops.find(x => host(x.url) === want);
    if (!shop) return { shop: null, list: [], want };
    return { shop, list: offers.filter(o => o.shopId === shop.id && o.price > 0), want };
  }
  const cur = () => (st().region === 'us' ? 'USD' : 'EUR');
  const price = o => money(o.priceBase ?? o.price, cur());
  // De naam die leden zien: de shopnaam, met de werkzame stof erachter als die anders heet ("Big T (Tirzepatide)").
  const roman = x => norm(x).replace(/iii$/, '3').replace(/ii$/, '2');
  function labelOf(o) {
    const shopName = String(o.name || '').replace(/\s*\d+(?:[.,]\d+)?\s?(mg|mcg|ml|iu)\b.*$/i, '').trim();
    if (!o.peptide || !shopName || !o.peptides || o.peptides.length !== 1) return o.peptide || o.name;
    if (roman(shopName).includes(roman(o.peptide))) return shopName;
    return `${shopName} (${o.peptide})`;
  }
  const line = o => {
    const dose = o.dose || o.variant || '';
    const per = o.perMg ? ` · ${money(o.perMg, cur())}/mg` : '';
    const stock = o.inStock === false ? ' · <i>uitverkocht</i>' : '';
    // Heet het product in de shop anders (bijv. "Big T"), dan die naam erbij: "Big T (Tirzepatide)".
    const shopName = String(o.name || '').replace(/\s*\d+(?:[.,]\d+)?\s?(mg|mcg|ml|iu)\b.*$/i, '').trim();
    const label = labelOf(o);
    return `• <a href="${esc(o.url)}">${esc(label)}${dose ? ' ' + esc(dose) : ''}</a>: <b>${esc(price(o))}</b>${per}${stock}`;
  };
  const shopLink = shop => `\n\n🛒 <a href="${esc(shop.url)}">${esc(host(shop.url))}</a>`;
  const noPrices = want => `De prijzen van ${esc(want)} zijn nu even niet beschikbaar. Probeer het later nog eens.`;
  // Zoeken op naam, maar ook op merknamen en bijnamen (Mounjaro → Tirzepatide, GLP-3 → Retatrutide …).
  function match(list, q) {
    const n = norm(q);
    if (!n) return [];
    const info = findInfo(q);
    const names = info ? new Set([norm(info.name), ...info.keys]) : null;
    // Heel korte zoekwoorden (zoals "r") alleen via de bijnamenlijst, anders past alles.
    const loose = n.length >= 3 || !names;
    return list.filter(o => (loose && (norm(o.peptide).includes(n) || norm(o.name).includes(n))) ||
      (names && ([o.peptide, ...(o.peptides || [])].some(p => p && names.has(norm(p))))));
  }
  // "Bedoelde je …?" bij een tikfout.
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function suggest(list, q) {
    const n = norm(q);
    const peps = [...new Set(list.map(o => o.peptide).filter(Boolean))];
    const scored = peps.map(p => { const k = norm(p); return { p, d: Math.min(lev(n, k), lev(n, k.slice(0, n.length))) }; })
      .filter(x => x.d <= Math.max(1, Math.floor(n.length / 3))).sort((a, b) => a.d - b.d).slice(0, 3);
    return scored.length ? `\n\nBedoelde je ${scored.map(x => `<code>/prijs ${esc(x.p)}</code>`).join(' of ')}?` : '';
  }
  const findInfo = q => { const n = norm(q); return n ? INFO.find(p => p.keys.includes(n) || norm(p.name) === n) || INFO.find(p => p.keys.some(k => k.startsWith(n) && n.length >= 3)) : null; };

  // ---------- Commando's ----------
  function cmdDeals() {
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return noPrices(want);
    // Per peptide de goedkoopste per mg; op voorraad gaat voor, anders "uitverkocht".
    const best = new Map();
    const better = (o, b) => !b || ((o.inStock !== false) !== (b.inStock !== false) ? o.inStock !== false : o.perMg < b.perMg);
    for (const o of list) {
      if (!o.peptide || !o.perMg || (o.peptides && o.peptides.length !== 1)) continue;
      if (better(o, best.get(o.peptide))) best.set(o.peptide, o);
    }
    const rows = [...best.values()].sort((a, b) => labelOf(a).localeCompare(labelOf(b), 'nl')).slice(0, 30);
    // Mengsels (Glow, Klow, Wolverine, CJC + Ipamorelin …): per product de voordeligste verpakking.
    const blends = new Map();
    for (const o of list) {
      if (!(o.peptides && o.peptides.length > 1)) continue;
      const k = norm(o.name);
      const b = blends.get(k);
      if (!b || better(o, b) || (!o.perMg && (o.priceBase ?? o.price) < (b.priceBase ?? b.price))) blends.set(k, o);
    }
    const blendRows = [...blends.values()].sort((a, b) => a.name.localeCompare(b.name)).slice(0, 15)
      .map(o => line({ ...o, peptide: o.name.replace(/\s*\d+(?:[.,]\d+)?\s?mg.*$/i, '') || o.name }) + ` <i>(${esc(o.peptides.join(' + '))})</i>`);
    if (!rows.length && !blendRows.length) return noPrices(want);
    return `🔥 <b>Prijzen bij ${esc(host(shop.url))}</b>\n<i>Per peptide de voordeligste verpakking</i>\n\n${rows.map(line).join('\n')}` +
      (blendRows.length ? `\n\n🧪 <b>Combinaties</b>\n${blendRows.join('\n')}` : '') +
      `\n\nZoek een peptide met /prijs, bijvoorbeeld <code>/prijs bpc</code>${shopLink(shop)}`;
  }

  function cmdPrice(q) {
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return noPrices(want);
    if (!norm(q)) return 'Typ achter /prijs welke peptide je zoekt, bijvoorbeeld:\n<code>/prijs bpc</code>\n<code>/prijs retatrutide</code>\n\nAlle peptides: /peptides';
    const hits = match(list, q).sort((a, b) => (a.inStock === false) - (b.inStock === false) || (a.totalMg || 0) - (b.totalMg || 0) || a.priceBase - b.priceBase).slice(0, 20);
    if (!hits.length) { const fi = findInfo(q); statMiss(fi ? fi.name : q); return `"${esc(q)}" heb ik niet gevonden bij ${esc(host(shop.url))}.${suggest(list, q)}\n\nBekijk alle peptides met /peptides`; }
    const peps = [...new Set(hits.map(o => o.peptide).filter(Boolean))];
    stat(null, peps[0] || q);
    const extra = findInfo(peps[0] || q) ? `\n\nMeer weten? <code>/info ${esc(q)}</code>` : '';
    return `💰 <b>${esc(peps.length === 1 ? peps[0] : q)} bij ${esc(host(shop.url))}</b>\n\n${hits.map(line).join('\n')}${extra}\n🔔 Prijsalarm: <code>/alarm ${esc(q)} ${Math.max(1, Math.floor(Math.min(...hits.map(h => h.priceBase || h.price)) * 0.9))}</code>${shopLink(shop)}`;
  }

  function cmdList() {
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return noPrices(want);
    const peps = [...new Set(list.filter(o => o.peptide).map(o => o.peptide))].sort((a, b) => a.localeCompare(b));
    return `🧪 <b>Peptides bij ${esc(host(shop.url))}</b> (${peps.length})\n\n${peps.map(esc).join(' · ')}\n\nPrijs: <code>/prijs naam</code> · Uitleg: <code>/info naam</code>${shopLink(shop)}`;
  }

  function infoText(p, withPrice = true) {
    let t = `📚 <b>${esc(p.name)}</b>\n\n${esc(p.what)}\n\n🔬 <b>Onderzoek</b>\n${esc(p.research)}\n\n⚖️ <b>Status</b>\n${esc(p.status)}\n\n🧊 <b>Bewaren</b>\n${esc(p.storage)}`;
    if (withPrice) {
      const { shop, list } = shopOffers();
      const hits = shop ? match(list, p.name).filter(o => o.inStock !== false) : [];
      if (hits.length) {
        const c = hits.reduce((a, b) => ((b.perMg || 1e9) < (a.perMg || 1e9) ? b : a));
        t += `\n\n💰 Bij ${esc(host(shop.url))} vanaf <b>${esc(price(c))}</b>${c.perMg ? ` (${money(c.perMg, cur())}/mg)` : ''}: <code>/prijs ${esc(p.keys[0])}</code>`;
      }
    }
    return t + `\n\n${DISCLAIMER}`;
  }
  function cmdInfo(q) {
    if (!norm(q)) return `Typ achter /info welke peptide, bijvoorbeeld <code>/info bpc</code>.\n\nIk weet iets over: ${INFO.map(p => esc(p.name)).join(' · ')}`;
    const p = findInfo(q);
    if (!p) { statMiss(q); return `Over "${esc(q)}" heb ik nog geen informatie.\n\nIk weet iets over: ${INFO.map(x => esc(x.name)).join(' · ')}`; }
    stat(null, p.name);
    { const { shop, list } = shopOffers(); if (shop && !match(list, p.name).length) statMiss(p.name); }
    return infoText(p);
  }

  // /reken 10mg 2ml 250mcg → hoeveel ml en hoeveel streepjes op een U-100 insulinespuit
  function cmdCalc(arg) {
    const help = '🧮 <b>Rekenhulp</b>\n\nTyp: <code>/reken [mg in flesje] [ml water] [hoeveelheid]</code>\n\nVoorbeelden:\n<code>/reken 10mg 2ml 250mcg</code>\n<code>/reken 5mg 1ml 0.5mg</code>\n\nIk reken uit hoeveel ml dat is en hoeveel streepjes (units) op een insulinespuit van 1 ml (U-100).';
    const nums = [...String(arg || '').replace(/,/g, '.').matchAll(/(\d+(?:\.\d+)?)\s*(mcg|µg|ug|mg|ml|iu|ie)?/gi)].map(m => ({ v: parseFloat(m[1]), u: (m[2] || '').toLowerCase() }));
    if (nums.length < 3) return help;
    let [vial, water, dose] = nums;
    const vialMg = vial.u === 'mcg' || vial.u === 'µg' || vial.u === 'ug' ? vial.v / 1000 : vial.v;
    const ml = water.v;
    // Zonder eenheid: onder 10 → mg, anders mcg (bijv. "250" is bijna altijd mcg)
    const doseMg = ['mcg', 'µg', 'ug'].includes(dose.u) ? dose.v / 1000 : dose.u === 'mg' ? dose.v : dose.v >= 10 ? dose.v / 1000 : dose.v;
    if (!(vialMg > 0 && ml > 0 && doseMg > 0)) return help;
    const conc = vialMg / ml;
    const vol = doseMg / conc;
    const units = vol * 100;
    const r = (x, d = 2) => (Math.round(x * 10 ** d) / 10 ** d).toString().replace('.', ',');
    let t = `🧮 <b>Rekenhulp</b>\n\n🧪 ${r(vialMg)} mg opgelost in ${r(ml)} ml = <b>${r(conc, 3)} mg/ml</b> (${r(conc * 1000, 0)} mcg per ml)\n\n💉 ${r(doseMg * 1000, 0)} mcg (${r(doseMg, 3)} mg) = <b>${r(vol, 3)} ml</b> = <b>${r(units, 1)} units</b> op een U-100-spuit`;
    t += `\n\n📦 Eén flesje is goed voor ${r(vialMg / doseMg, 1)} keer deze hoeveelheid.`;
    if (units > 100) t += '\n\n⚠️ Dat is meer dan 1 ml: dat past niet in één insulinespuit van 1 ml.';
    if (units < 2) t += '\n\n⚠️ Minder dan 2 units is lastig nauwkeurig af te meten. Meer water gebruiken maakt het makkelijker.';
    return t + '\n\n<i>ℹ️ Alleen een rekenhulp, geen doseringsadvies.</i>';
  }

  function cmdCoa(q) {
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return noPrices(want);
    if (!norm(q)) return 'Typ achter /coa welke peptide, bijvoorbeeld <code>/coa bpc</code>.';
    const hits = match(list, q);
    if (!hits.length) return `"${esc(q)}" heb ik niet gevonden bij ${esc(host(shop.url))}.`;
    const links = new Map(); let purity = null; const labs = new Set();
    for (const o of hits) {
      for (const l of (o.coa && o.coa.links) || []) if (!links.has(l.url)) links.set(l.url, l);
      if (o.coa && o.coa.purity) purity = Math.max(purity || 0, o.coa.purity);
      for (const l of (o.coa && o.coa.labs) || []) labs.add(l);
    }
    const name = hits[0].peptide || q;
    if (!links.size) return `🔬 <b>COA ${esc(name)}</b>\n\nIk heb op de productpagina van ${esc(host(shop.url))} (nog) geen COA-link gevonden.\n\n👉 <a href="${esc(hits[0].url)}">Bekijk het product</a>`;
    return `🔬 <b>COA ${esc(name)} bij ${esc(host(shop.url))}</b>\n${labs.size ? `Lab: ${esc([...labs].join(', '))}\n` : ''}${purity ? `Zuiverheid: <b>${String(purity).replace(".", ",")}%</b>\n` : ''}\n${[...links.values()].slice(0, 6).map(l => `📄 <a href="${esc(l.url)}">${esc(l.lab || l.label || 'COA')}</a>`).join('\n')}`;
  }

  const cmdDiscount = () => (st().discount?.text || '').trim() ? `🎁 ${esc(st().discount.text.trim())}\n\n🛒 ${esc(st().shop)}` : `🎁 Er is op dit moment geen kortingscode. Houd de groep in de gaten!`;
  const cmdRules = () => esc(st().rules?.text || 'Wees respectvol en houd het netjes.');

  // ---------- Voorraadoverzicht ----------
  // ✅ wat op voorraad is (met alle verpakkingen) en ❌ wat uitverkocht is (met een tikbaar alarm-commando).
  function stockText(withHelp) {
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return noPrices(want);
    const groups = new Map();
    for (const o of list) {
      if (!o.peptide && !o.name) continue;
      // Combinaties met hun shopnaam (Glow, Wolverine …), losse peptides als "Big T (Tirzepatide)".
      const blend = o.peptides && o.peptides.length > 1;
      const n = (blend ? String(o.name || o.peptide) : labelOf(o)).replace(/\s+\d+(?:[.,+]\d+)*\s?(mg|mcg|ml)\b.*$/i, '').trim();
      const g = groups.get(n) || { inn: [], out: [] };
      (o.inStock === false ? g.out : g.inn).push(o);
      groups.set(n, g);
    }
    const names = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'nl'));
    const doses = arr => [...new Set(arr.sort((a, b) => (a.totalMg || 0) - (b.totalMg || 0)).map(o => o.dose).filter(Boolean))].join(', ');
    const inn = names.filter(n => groups.get(n).inn.length), out = names.filter(n => !groups.get(n).inn.length);
    const part = names.filter(n => groups.get(n).inn.length && groups.get(n).out.length);
    const t = shop.lastScan ? new Date(shop.lastScan).toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' }) : '';
    const cmd = n => esc(n.replace(/\s*\(.*\)$/, '').toLowerCase());
    let txt = `📦 <b>Voorraad bij ${esc(host(shop.url))}</b>${t ? ` <i>(bijgewerkt ${t})</i>` : ''}\n\n`;
    txt += inn.length ? `✅ <b>Op voorraad</b>\n${inn.map(n => `• ${esc(n)}${doses(groups.get(n).inn) ? ': ' + esc(doses(groups.get(n).inn)) : ''}`).join('\n')}` : '✅ Op dit moment is niets op voorraad.';
    if (part.length) txt += `\n\n⚠️ <b>Deels uitverkocht</b>\n${part.map(n => `• ${esc(n)} ${esc(doses(groups.get(n).out))}: <code>/voorraad ${cmd(n)}</code>`).join('\n')}`;
    if (out.length) txt += `\n\n❌ <b>Uitverkocht</b>\n${out.map(n => `• ${esc(n)}: <code>/voorraad ${cmd(n)}</code>`).join('\n')}`;
    txt += (out.length || part.length) ? `\n\n🔔 Tik op een commando, dan krijg je een privébericht zodra het weer binnen is.` : '';
    txt += `\n💰 Prijzen: /deals${shopLink(shop)}`;
    return txt;
  }
  async function postStock() {
    const text = stockText();
    if (!text || text.startsWith('De prijzen van')) return false;
    if (!adOk('stock')) return false;
    D.stockMsg ||= {};
    for (const c of getSettings().telegram.chats || []) {
      // Vorige overzicht weghalen, zodat de groep niet volloopt.
      if (D.stockMsg[c]) await tg('deleteMessage', { chat_id: c, message_id: D.stockMsg[c] }).catch(() => {});
      try { const m = await tg('sendMessage', { chat_id: c, text, parse_mode: 'HTML', disable_web_page_preview: true }); D.stockMsg[c] = m.message_id; save(); }
      catch (e) { status.error = e.message; }
    }
    return true;
  }

  // ---------- Alarmen ----------
  function botStartLink(param) { return status.username ? `https://t.me/${status.username}?start=${param}` : ''; }
  function needPrivate(u) {
    if (D.users[u.id] && D.users[u.id].private) return '';
    const link = botStartLink('alarm');
    return link ? `\n\n⚠️ Ik mag je nog geen privébericht sturen. Tik eerst op <a href="${link}">deze link</a> en daarna op <b>Start</b>.` : '';
  }
  function cmdAlarm(u, arg, type) {
    if (st().alarms && st().alarms.enabled === false) return 'Alarmen staan uit.';
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return noPrices(want);
    const parts = String(arg || '').trim().split(/\s+/).filter(Boolean);
    let max = null;
    if (type === 'price') {
      const last = parts.length > 1 ? parts[parts.length - 1].replace(/[€$]/g, '').replace(',', '.') : '';
      if (/^\d+(\.\d+)?$/.test(last)) { max = parseFloat(last); parts.pop(); }
      if (!parts.length || max == null) return '🔔 <b>Prijsalarm</b>\n\nTyp: <code>/alarm [peptide] [maximale prijs]</code>\nBijvoorbeeld: <code>/alarm bpc 8</code>\n\nZodra BPC-157 bij ' + esc(host(shop.url)) + ' €8 of minder kost, krijg je een privébericht.';
    } else if (!parts.length) return stockText(true);
    const q = parts.join(' ');
    const hits = match(list, q);
    if (!hits.length) return `"${esc(q)}" heb ik niet gevonden bij ${esc(host(shop.url))}. Bekijk alle peptides met /peptides`;
    const name = hits[0].peptide || q;
    if (type === 'stock' && hits.some(o => o.inStock !== false)) return `✅ ${esc(name)} is nu op voorraad bij ${esc(host(shop.url))}!\n\n${cmdPrice(q).split('\n\n').slice(1, 2).join('')}`;
    const mine = D.alarms.filter(a => a.user === u.id);
    if (mine.length >= 10) return 'Je hebt al 10 alarmen. Verwijder ze met /alarmuit.';
    D.alarms = D.alarms.filter(a => !(a.user === u.id && a.type === type && norm(a.q) === norm(q)));
    D.alarms.push({ user: u.id, name: u.first_name || '', type, q, peptide: name, max, created: Date.now(), last: null });
    D.users[u.id] = { ...(D.users[u.id] || {}), name: u.first_name || u.username || '' };
    save(); stat('alarms', name);
    return (type === 'price' ? `🔔 Alarm gezet! Zodra <b>${esc(name)}</b> bij ${esc(host(shop.url))} <b>${esc(money(max, cur()))}</b> of minder kost, stuur ik je een privébericht.`
      : `📦 Alarm gezet! Zodra <b>${esc(name)}</b> weer op voorraad is bij ${esc(host(shop.url))}, stuur ik je een privébericht.`) + needPrivate(u) + '\n\nJe alarmen: /mijnalarmen';
  }
  function cmdMyAlarms(u) {
    const mine = D.alarms.filter(a => a.user === u.id);
    if (!mine.length) return 'Je hebt geen alarmen. Zet er een met bijvoorbeeld <code>/alarm bpc 8</code> of <code>/voorraad retatrutide</code>.';
    return '🔔 <b>Je alarmen</b>\n\n' + mine.map(a => a.type === 'price' ? `• ${esc(a.peptide)} onder ${esc(money(a.max, cur()))}` : `• ${esc(a.peptide)} weer op voorraad`).join('\n') + '\n\nAlles verwijderen: /alarmuit';
  }
  function cmdAlarmOff(u) {
    const n = D.alarms.filter(a => a.user === u.id).length;
    D.alarms = D.alarms.filter(a => a.user !== u.id); save();
    return n ? `🔕 ${n} alarm${n > 1 ? 'en' : ''} verwijderd.` : 'Je had geen alarmen.';
  }
  async function checkAlarms() {
    if (!D.alarms.length) return;
    const { shop, list } = shopOffers();
    if (!shop || !list.length) return;
    let changed = false;
    for (const a of [...D.alarms]) {
      const hits = match(list, a.q);
      const inStock = hits.filter(o => o.inStock !== false);
      let msg = '';
      if (a.type === 'stock' && inStock.length) {
        msg = `📦 <b>${esc(a.peptide)} is weer op voorraad</b> bij ${esc(host(shop.url))}!\n\n${inStock.slice(0, 8).map(line).join('\n')}`;
        D.alarms = D.alarms.filter(x => x !== a); changed = true;
      }
      if (a.type === 'price' && inStock.length) {
        const c = inStock.reduce((x, y) => ((y.priceBase ?? y.price) < (x.priceBase ?? x.price) ? y : x));
        const p = c.priceBase ?? c.price;
        if (p <= a.max && (a.last == null || p < a.last)) {
          msg = `🔔 <b>Prijsalarm: ${esc(a.peptide)}</b>\n\nNu <b>${esc(price(c))}</b> bij ${esc(host(shop.url))} (jouw grens: ${esc(money(a.max, cur()))})\n\n${line(c)}\n\nAlarm uitzetten: /alarmuit`;
          a.last = p; changed = true;
        } else if (p > a.max && a.last != null) { a.last = null; changed = true; }
      }
      if (msg) {
        try { await tg('sendMessage', { chat_id: a.user, text: msg + shopLink(shop), parse_mode: 'HTML', disable_web_page_preview: true }); }
        catch (e) { if (/403|blocked|chat not found|initiate/i.test(e.message)) { D.users[a.user] = { ...(D.users[a.user] || {}), private: false }; } }
      }
    }
    if (changed) save();
  }

  // ---------- Anti-spam ----------
  const adminCache = new Map();
  async function isAdmin(chatId, userId) {
    const c = adminCache.get(chatId);
    if (c && Date.now() - c.t < 10 * 60e3) return c.ids.has(userId);
    try {
      const list = await tg('getChatAdministrators', { chat_id: chatId });
      const ids = new Set(list.map(a => a.user.id));
      adminCache.set(chatId, { t: Date.now(), ids });
      return ids.has(userId);
    } catch { return false; }
  }
  function allowedHosts() {
    const s = st();
    const list = String(s.antispam?.whitelist || '').split(/[\s,]+/).map(host).filter(Boolean);
    list.push(host(s.shop));
    for (const p of getSettings().promos || []) for (const m of String(p).matchAll(/([a-z0-9-]+\.)+[a-z]{2,}/gi)) list.push(host(m[0]));
    return [...new Set(list.filter(Boolean))];
  }
  function ownChats() { return (getSettings().telegram.chats || []).filter(c => c.startsWith('@')).map(c => c.slice(1).toLowerCase()); }
  const SCAM = /\b(crypto ?signals?|forex|bitcoin investment|investment opportunit|double your|airdrop|onlyfans|sugar ?daddy|dm me for|message me for|whatsapp me|earn \$?\d+ ?(per|a) (day|week)|binary options|recovery expert|hack(ed)? account)\b/i;
  // ---------- Verkopers van peptides in de groep: bericht weg + meteen verbannen ----------
  // Alleen als iemand peptides AANBIEDT (ik verkoop / te koop met prijs / DM me voor …). Vragen als "waar kan ik BPC kopen?" zijn prima.
  const PEP_WORDS = /\b(peptide[ns]?|bpc|tb-?\s?500|tirz\w*|sema(glutide)?|reta(trutide)?|cagri\w*|ipamorelin|cjc|mots-?c|ghk|selank|semax|epitalon|aod|melanotan|mt-?2|pt-?141|hgh|gh ?frag\w*|nad\+?|kpv|ss-?31|tesamorelin|hexarelin|igf\w*|mgf|dsip|kisspeptin|eloralintide|mazdutide|survodutide|vials?|ampul\w*|glp-?1)\b/i;
  const SELL_STRONG = /\b(ik verkoop|wij verkopen|we verkopen|verkoop ik|verkopen wij|i sell|we sell|i'?m selling|we'?re selling|selling|for sale|prijslijst|price ?list|wholesale|groothandel|bulk ?(prijs|prijzen|price|order|deal)\w*|wie (wil|wilt|heeft interesse|zoekt)|iemand interesse|interesse\?|anyone (want|interested)|who wants|ik lever|wij leveren|we leveren|ik heb .{0,40} (te koop|over|liggen))\b/i;
  const SELL_WEAK = /\b(te koop|verkoop|levering|leveren|verzend\w*|op voorraad|beschikbaar|available|in stock|goedkoop|cheap|korting|discount|aanbieding|deal)\b/i;
  const DM_OFFER = /\b((dm|pm|pb)(\s*(me|mij|voor|for|ons|us))?\b|stuur (me |mij |ons )?(een )?(dm|pm|pb|privé ?bericht|berichtje|appje)|(inbox|message|text|contact) (me|us)|whats ?app|wickr|threema|op signal|via signal|signal ?app|snapchat|telegram ?@)|\+?\d[\d\s-]{8,}\d/i;
  const PRICE = /(€|\$|£)\s?\d|\d+([.,]\d+)?\s?(€|euro|eur|usd|dollar)\b/i;
  const BUYER = /\b(waar|wie|weet iemand|heeft iemand|kan iemand|zoek\w*|op zoek|where|who|anyone|looking for|ervaring)\b/i;
  function sellerReason(m) {
    const text = (m.text || m.caption || '').replace(/\s+/g, ' ');
    if (!PEP_WORDS.test(text)) return '';
    const buyer = BUYER.test(text) && !SELL_STRONG.test(text);
    if (SELL_STRONG.test(text)) return 'biedt peptides te koop aan';
    if (buyer) return '';
    // Iemand die een deal van jouw eigen shop deelt, is geen verkoper.
    const lower = text.toLowerCase();
    if (!DM_OFFER.test(text) && allowedHosts().some(h => h && lower.includes(h))) return '';
    if (DM_OFFER.test(text) && (SELL_WEAK.test(text) || PRICE.test(text))) return 'verkoopt peptides via privéberichten';
    if (DM_OFFER.test(text)) return 'vraagt om een privébericht voor peptides';
    if (SELL_WEAK.test(text) && PRICE.test(text)) return 'biedt peptides met prijzen aan';
    if (badLink(m) && (SELL_WEAK.test(text) || PRICE.test(text))) return 'plaatst een link naar een andere verkoper';
    return '';
  }
  // Naam of gebruikersnaam die op een verkoper wijst (bijv. "Peptide Shop", "@bpc_supplier") → al bij binnenkomst weren.
  const SELLER_NAME = /(shop|store|supplier|supply|seller|sale|verkoop|wholesale|vendor|direct|official)/i;
  function sellerName(u) {
    const n = [u.first_name, u.last_name, u.username].filter(Boolean).join(' ').replace(/_/g, ' ');
    return PEP_WORDS.test(n) && SELLER_NAME.test(n) ? n : '';
  }
  async function banSeller(chatId, user, reason, text, msgId) {
    const sv = st().sellers || {};
    if (msgId) await tg('deleteMessage', { chat_id: chatId, message_id: msgId }).catch(() => {});
    try { await tg('banChatMember', { chat_id: chatId, user_id: user.id, revoke_messages: true }); }
    catch { status.error = 'Kan verkopers niet verbannen: maak de bot beheerder met het recht "Gebruikers verbannen".'; return false; }
    stat('sellers');
    D.sellerBans = [{ id: user.id, name: user.first_name || '', username: user.username || '', chat: String(chatId), reason, text: String(text || '').slice(0, 300), t: Date.now() }, ...(D.sellerBans || [])].slice(0, 100);
    save();
    if (sv.notice !== false) {
      try { const w = await tg('sendMessage', { chat_id: chatId, text: `🚫 ${mention(user)} is verbannen: verkopen is hier niet toegestaan.`, parse_mode: 'HTML' }); setTimeout(() => tg('deleteMessage', { chat_id: chatId, message_id: w.message_id }).catch(() => {}), 60e3); } catch {}
    }
    const s = st();
    if (s.adminId) await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', disable_web_page_preview: true,
      text: `🚫 <b>Verkoper verbannen</b>\n\n👤 ${esc(user.first_name || '')}${user.username ? ' (@' + esc(user.username) + ')' : ''}\n❓ ${esc(reason)}${text ? `\n\n💬 <i>${esc(String(text).slice(0, 300))}</i>` : ''}\n\nWas dit een vergissing? Tik op de knop.`,
      reply_markup: { inline_keyboard: [[{ text: '↩️ Ban opheffen', callback_data: `unban:${user.id}:${chatId}` }]] } }).catch(() => {});
    return true;
  }
  function findLinks(m) {
    const text = m.text || m.caption || '';
    const out = [];
    for (const e of [...(m.entities || []), ...(m.caption_entities || [])]) {
      if (e.type === 'url') out.push(text.substr(e.offset, e.length));
      if (e.type === 'text_link') out.push(e.url);
      if (e.type === 'mention') out.push('t.me/' + text.substr(e.offset + 1, e.length - 1)); // @kanaal kan ook reclame zijn
    }
    for (const x of text.match(/(?:https?:\/\/|www\.)\S+|t\.me\/\S+|\b[a-z0-9-]+\.(?:com|nl|net|org|io|shop|store|eu|be|de|xyz|co|bio|site|online|info|biz|me|ru|top)\b\S*/gi) || []) out.push(x);
    return [...new Set(out)];
  }
  function badLink(m) {
    const ok = allowedHosts(), own = ownChats();
    for (const raw of findLinks(m)) {
      const h = host(raw);
      if (!h) continue;
      if (h === 't.me' || h === 'telegram.me') {
        const name = (raw.replace(/^(https?:\/\/)?(www\.)?(t|telegram)\.me\//i, '').split(/[/?#\s]/)[0] || '').toLowerCase();
        if (own.includes(name) || name === String(status.username || '').toLowerCase()) continue;
        // @gebruikersnaam van een persoon is prima; alleen echte uitnodigingslinks en links naar kanalen weren
        if (!/^(https?:\/\/)?(www\.)?(t|telegram)\.me\//i.test(raw)) continue;
        return raw;
      }
      if (ok.some(a => h === a || h.endsWith('.' + a))) continue;
      return raw;
    }
    return '';
  }
  async function antispam(m) {
    const s = st().antispam || {};
    if (!s.enabled || !isGroup(m.chat) || !m.from || m.from.is_bot) return false;
    if (m.sender_chat && m.sender_chat.id === m.chat.id) return false; // anoniem beheerder
    const text = m.text || m.caption || '';
    if ((st().sellers || {}).enabled !== false) {
      const why = sellerReason(m);
      if (why && !(await isAdmin(m.chat.id, m.from.id))) return banSeller(m.chat.id, m.from, why, text, m.message_id);
    }
    const link = badLink(m);
    const words = String(s.words || '').split(/[\n,]+/).map(w => w.trim().toLowerCase()).filter(Boolean);
    const lower = text.toLowerCase();
    const badWord = words.find(w => lower.includes(w));
    const scam = SCAM.test(text) || !!badWord;
    const fwd = !!(m.forward_from_chat || (m.forward_origin && m.forward_origin.type === 'channel')) && !!link;
    if (!link && !scam && !fwd) return false;
    if (await isAdmin(m.chat.id, m.from.id)) return false;
    try { await tg('deleteMessage', { chat_id: m.chat.id, message_id: m.message_id }); } catch (e) { status.error = 'Kan berichten niet verwijderen: maak de bot beheerder met het recht "Berichten verwijderen".'; return false; }
    stat('spam');
    const u = (D.users[m.from.id] ||= { name: m.from.first_name || '' });
    u.warn = (u.warn || 0) + 1;
    const max = s.maxWarn || 3, hours = s.muteHours || 24;
    let text2;
    if (u.warn >= max) {
      u.warn = 0;
      try {
        await tg('restrictChatMember', { chat_id: m.chat.id, user_id: m.from.id, until_date: Math.floor(Date.now() / 1000) + hours * 3600, permissions: { can_send_messages: false } });
        stat('muted');
        text2 = `🔇 ${mention(m.from)} mag ${hours} uur niets sturen (${max} waarschuwingen).`;
      } catch { text2 = `⚠️ ${mention(m.from)}, laatste waarschuwing.`; }
    } else {
      text2 = `⚠️ ${mention(m.from)}, ${badWord ? 'dat woord is' : scam ? 'spam en reclame zijn' : 'links naar andere shops en groepen zijn'} hier niet toegestaan. Waarschuwing ${u.warn}/${max}. Zie /regels`;
    }
    save();
    try { const w = await tg('sendMessage', { chat_id: m.chat.id, text: text2, parse_mode: 'HTML' }); setTimeout(() => tg('deleteMessage', { chat_id: m.chat.id, message_id: w.message_id }).catch(() => {}), 60e3); } catch {}
    return true;
  }

  // ---------- Flood-bescherming: te veel berichten in korte tijd ----------
  const floodLog = new Map();
  async function flood(m) {
    const f = st().flood || {};
    if (!f.enabled || !isGroup(m.chat) || !m.from || m.from.is_bot) return false;
    const k = `${m.chat.id}:${m.from.id}`, now = Date.now(), win = (f.seconds || 10) * 1000;
    const list = (floodLog.get(k) || []).filter(t => now - t < win);
    list.push(now); floodLog.set(k, list);
    if (floodLog.size > 5000) floodLog.clear();
    if (list.length <= (f.messages || 6)) return false;
    if (await isAdmin(m.chat.id, m.from.id)) return false;
    floodLog.delete(k);
    const min = f.muteMinutes || 10;
    tg('deleteMessage', { chat_id: m.chat.id, message_id: m.message_id }).catch(() => {});
    try {
      await tg('restrictChatMember', { chat_id: m.chat.id, user_id: m.from.id, until_date: Math.floor(now / 1000) + min * 60, permissions: { can_send_messages: false } });
      stat('muted');
      const w = await tg('sendMessage', { chat_id: m.chat.id, text: `🌊 ${mention(m.from)} stuurt te veel berichten achter elkaar en mag ${durText(min * 60)} niets sturen.`, parse_mode: 'HTML' });
      setTimeout(() => tg('deleteMessage', { chat_id: m.chat.id, message_id: w.message_id }).catch(() => {}), 60e3);
    } catch { status.error = 'Kan leden niet dempen: maak de bot beheerder met het recht "Gebruikers verbannen".'; }
    return true;
  }

  // ---------- Beheerderscommando's (als antwoord op een bericht) ----------
  function parseDur(a) {
    const m = /(\d+)\s*(m|min|minuten?|u|h|uur|d|dag|dagen|w|week|weken)?\b/i.exec(String(a || ''));
    if (!m) return 0;
    const n = +m[1], u = (m[2] || 'm').toLowerCase()[0];
    return n * ({ m: 60, u: 3600, h: 3600, d: 86400, w: 604800 }[u] || 60);
  }
  function durText(sec) {
    if (sec % 604800 === 0) { const n = sec / 604800; return `${n} ${n === 1 ? 'week' : 'weken'}`; }
    if (sec % 86400 === 0) { const n = sec / 86400; return `${n} ${n === 1 ? 'dag' : 'dagen'}`; }
    if (sec % 3600 === 0) return `${sec / 3600} uur`;
    const n = Math.round(sec / 60); return `${n} ${n === 1 ? 'minuut' : 'minuten'}`;
  }
  const ADMIN_CMDS = ['ban', 'unban', 'kick', 'mute', 'unmute', 'warn', 'unwarn', 'del', 'adminhelp'];
  const adminHelp = () => '👮 <b>Beheerderscommando\'s</b>\n<i>Antwoord op een bericht van iemand en typ:</i>\n\n' +
    '/warn – waarschuwing geven (na ' + ((st().antispam || {}).maxWarn || 3) + ' keer gedempt)\n/unwarn – waarschuwingen wissen\n' +
    '/mute – dempen (24 uur), of bijv. <code>/mute 30m</code>, <code>/mute 2u</code>, <code>/mute 3d</code>\n/unmute – weer laten praten\n' +
    '/kick – uit de groep halen (kan opnieuw lid worden)\n/ban – verbannen (kan niet terugkomen)\n/unban – verbanning opheffen\n/del – het bericht verwijderen' +
    '\n\n<b>Privé met de bot:</b>\n⚡ /flash bpc 20% 3u – flash deal in de groep\n🎁 /winnaars – uitgedeelde prijzen · /gebruikt CODE\n🗓️ /week – top-3-check en planning\n🕵️ /concurrentie · /mijnkorting 15 · /negeer shop.nl\n🗓️ /planning – AI-weekplanning (/planning nieuw)\n🤖 /autopost aan|uit – berichten automatisch plaatsen op X, Facebook en Instagram\n📣 /reclame – hoeveel reclame per dag in de groep (bijv. /reclame 1)\n🚫 /verkopers – verkopers automatisch verbannen (aan/uit, lijst)\n🤫 /automatisch aan|uit – zelf posten in groepen (deals, acties, quiz, nieuws)';
  async function permsOf(chatId) {
    try { const c = await tg('getChat', { chat_id: chatId }); if (c.permissions) return c.permissions; } catch {}
    return { can_send_messages: true, can_send_audios: true, can_send_documents: true, can_send_photos: true, can_send_videos: true, can_send_video_notes: true, can_send_voice_notes: true, can_send_polls: true, can_send_other_messages: true, can_add_web_page_previews: true };
  }
  async function adminCmd(m, cmd, arg) {
    if (!isGroup(m.chat)) return 'Dit werkt alleen in de groep.';
    if (!(await isAdmin(m.chat.id, m.from.id))) return '⛔ Alleen beheerders kunnen dit.';
    if (cmd === 'adminhelp') return adminHelp();
    const r = m.reply_to_message, target = r && r.from;
    if (!target) return `Antwoord op een bericht van iemand en typ /${cmd}.\n\nAlle commando's: /adminhelp`;
    const chatId = m.chat.id;
    if (cmd === 'del') {
      await tg('deleteMessage', { chat_id: chatId, message_id: r.message_id }).catch(() => {});
      await tg('deleteMessage', { chat_id: chatId, message_id: m.message_id }).catch(() => {});
      return '';
    }
    if (target.is_bot) return 'Dat is een bot. 🙂';
    if (await isAdmin(chatId, target.id)) return 'Dat is een beheerder, die kan ik niets doen.';
    const who = mention(target);
    try {
      switch (cmd) {
        case 'ban':
          await tg('banChatMember', { chat_id: chatId, user_id: target.id, revoke_messages: false });
          await tg('deleteMessage', { chat_id: chatId, message_id: r.message_id }).catch(() => {});
          return `🚫 ${who} is verbannen.${arg ? ' Reden: ' + esc(arg) : ''}`;
        case 'unban':
          await tg('unbanChatMember', { chat_id: chatId, user_id: target.id, only_if_banned: true });
          return `✅ ${who} mag weer lid worden.`;
        case 'kick':
          await tg('banChatMember', { chat_id: chatId, user_id: target.id, until_date: Math.floor(Date.now() / 1000) + 60 });
          await tg('unbanChatMember', { chat_id: chatId, user_id: target.id, only_if_banned: true });
          return `👢 ${who} is uit de groep gehaald.${arg ? ' Reden: ' + esc(arg) : ''}`;
        case 'mute': {
          const sec = parseDur(arg) || 86400;
          await tg('restrictChatMember', { chat_id: chatId, user_id: target.id, until_date: Math.floor(Date.now() / 1000) + sec, permissions: { can_send_messages: false } });
          stat('muted');
          return `🔇 ${who} mag ${durText(sec)} niets sturen.`;
        }
        case 'unmute':
          await tg('restrictChatMember', { chat_id: chatId, user_id: target.id, permissions: await permsOf(chatId) });
          return `🔊 ${who} mag weer praten.`;
        case 'warn': {
          const u = (D.users[target.id] ||= { name: target.first_name || '' });
          u.warn = (u.warn || 0) + 1;
          const max = (st().antispam || {}).maxWarn || 3, hours = (st().antispam || {}).muteHours || 24;
          if (u.warn >= max) {
            u.warn = 0; save();
            await tg('restrictChatMember', { chat_id: chatId, user_id: target.id, until_date: Math.floor(Date.now() / 1000) + hours * 3600, permissions: { can_send_messages: false } });
            stat('muted');
            return `🔇 ${who} heeft ${max} waarschuwingen en mag ${durText(hours * 3600)} niets sturen.`;
          }
          save();
          return `⚠️ ${who} krijgt een waarschuwing (${u.warn}/${max}).${arg ? ' Reden: ' + esc(arg) : ''}`;
        }
        case 'unwarn':
          if (D.users[target.id]) { D.users[target.id].warn = 0; save(); }
          return `✅ Waarschuwingen van ${who} zijn gewist.`;
      }
    } catch (e) { return '⚠️ Dat lukte niet: ' + esc(e.message.replace('Telegram: ', '')) + '\nHeeft de bot het recht "Gebruikers verbannen"?'; }
    return '';
  }

  // Is deze persoon beheerder (of eigenaar) van een van de gekoppelde groepen?
  async function isGroupAdmin(userId) {
    for (const c of getSettings().telegram.chats || []) {
      try { const m = await tg('getChatMember', { chat_id: c, user_id: userId }); if (['creator', 'administrator'].includes(m.status)) return true; } catch {}
    }
    return false;
  }

  // ---------- Vastgepind helpbericht ----------
  const pinHelpText = () => {
    const s = st();
    return `📌 <b>Zo gebruik je de bot</b>\n\nTyp een commando in de groep (of tik links naast het tekstvak op het menu):\n\n` +
      `💰 /deals – alle prijzen van ${esc(s.shop)}\n💰 /prijs bpc – prijs van één peptide\n📚 /info bpc – uitleg over een peptide\n` +
      `🧮 /reken 10mg 2ml 250mcg – rekenhulp\n🔬 /coa bpc – labrapport\n` +
      (s.alarms?.enabled !== false ? `🔔 /alarm bpc 8 – bericht als de prijs zakt\n📦 /voorraad reta – bericht als het weer leverbaar is\n` : '') +
      ((s.invite || {}).enabled !== false ? `🎟️ /uitnodigen – nodig vrienden uit en win\n` : '') +
      `🎁 /korting · 📜 /regels · ❓ /help\n\n<i>Vervang "bpc" door de peptide die je zoekt.</i>`;
  };
  async function pinHelp() {
    const chats = getSettings().telegram.chats || [];
    if (!chats.length) throw new Error('Er is nog geen groep gekoppeld.');
    D.helpMsg ||= {};
    for (const c of chats) {
      const old = D.helpMsg[c];
      if (old) { await tg('unpinChatMessage', { chat_id: c, message_id: old }).catch(() => {}); await tg('deleteMessage', { chat_id: c, message_id: old }).catch(() => {}); }
      const m = await tg('sendMessage', { chat_id: c, text: pinHelpText(), parse_mode: 'HTML', disable_web_page_preview: true });
      D.helpMsg[c] = m.message_id; save();
      try { await tg('pinChatMessage', { chat_id: c, message_id: m.message_id, disable_notification: true }); }
      catch (e) { throw new Error('Geplaatst, maar vastpinnen lukte niet. Geef de bot het recht "Berichten vastpinnen".'); }
    }
  }

  // ---------- Nieuwe leden: knop "ik ben geen bot" en welkom ----------
  function welcomeText(users) {
    const s = st();
    return esc(String(s.welcome?.text || 'Welkom {naam}!')).replace(/\{naam\}/g, users.map(mention).join(', ')).replace(/\{shop\}/g, esc(s.shop));
  }
  async function sendWelcome(chatId, users) {
    if (!st().welcome?.enabled) return;
    // Alleen het laatste welkomstbericht laten staan, zodat de groep niet volloopt.
    const prev = D.welcomeMsg[chatId];
    if (prev) tg('deleteMessage', { chat_id: chatId, message_id: prev }).catch(() => {});
    const wm = welcomeMarkup();
    const m = await tg('sendMessage', { chat_id: chatId, text: welcomeText(users), parse_mode: 'HTML', disable_web_page_preview: true, ...(wm ? { reply_markup: wm } : {}) });
    D.welcomeMsg[chatId] = m.message_id; save();
  }
  async function onJoin(m) {
    let people = m.new_chat_members.filter(x => !x.is_bot);
    if ((st().sellers || {}).enabled !== false && (st().sellers || {}).names !== false) {
      for (const p of people.filter(sellerName)) await banSeller(m.chat.id, p, `naam lijkt op een verkoper ("${sellerName(p)}")`, '', 0);
      people = people.filter(p => !sellerName(p));
    }
    if (!people.length) return;
    for (const p of people) stat('joins');
    await checkMilestone(m.chat.id, people).catch(() => {});
    const cap = st().captcha || {};
    if (!cap.enabled) return sendWelcome(m.chat.id, people);
    for (const p of people) {
      try {
        await tg('restrictChatMember', { chat_id: m.chat.id, user_id: p.id, permissions: { can_send_messages: false, can_send_audios: false, can_send_documents: false, can_send_photos: false, can_send_videos: false, can_send_video_notes: false, can_send_voice_notes: false, can_send_polls: false, can_send_other_messages: false, can_add_web_page_previews: false } });
      } catch (e) {
        status.error = 'Kan nieuwe leden niet tijdelijk beperken: maak de bot beheerder met het recht "Gebruikers verbannen".';
        await sendWelcome(m.chat.id, [p]); continue;
      }
      const min = cap.minutes || 5;
      const q = await tg('sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML',
        text: `👋 Welkom ${mention(p)}!\n\nTik binnen ${min} ${min === 1 ? 'minuut' : 'minuten'} op de knop hieronder, dan kun je meteen meepraten.`,
        reply_markup: { inline_keyboard: [[{ text: '✅ Ik ben geen bot', callback_data: `v:${p.id}` }]] } });
      D.pending[`${m.chat.id}:${p.id}`] = { chat: m.chat.id, user: p.id, first_name: p.first_name, msg: q.message_id, until: Date.now() + min * 60e3 };
      save();
    }
  }
  async function onCallback(cq) {
    const [kind, id, arg] = String(cq.data || '').split(':');
    if (kind === 'pub' || kind === 'plan' || kind === 'unban') return onAdminButton(cq, kind, id, arg);
    if (kind !== 'v') return tg('answerCallbackQuery', { callback_query_id: cq.id });
    if (String(cq.from.id) !== id) return tg('answerCallbackQuery', { callback_query_id: cq.id, text: 'Deze knop is niet voor jou 🙂', show_alert: false });
    const chatId = cq.message.chat.id;
    const key = `${chatId}:${id}`;
    try {
      const chat = await tg('getChat', { chat_id: chatId });
      const perms = chat.permissions || { can_send_messages: true, can_send_audios: true, can_send_documents: true, can_send_photos: true, can_send_videos: true, can_send_video_notes: true, can_send_voice_notes: true, can_send_polls: true, can_send_other_messages: true, can_add_web_page_previews: true };
      await tg('restrictChatMember', { chat_id: chatId, user_id: cq.from.id, permissions: perms });
    } catch {}
    delete D.pending[key]; save();
    stat('verified');
    creditInvite(cq.from.id);
    await tg('answerCallbackQuery', { callback_query_id: cq.id, text: '✅ Welkom!' }).catch(() => {});
    await tg('deleteMessage', { chat_id: chatId, message_id: cq.message.message_id }).catch(() => {});
    await sendWelcome(chatId, [cq.from]).catch(() => {});
  }
  // Knoppen voor de beheerder: plaatsen (pub) en de weekplanning (plan).
  async function onAdminButton(cq, kind, id, arg) {
    const s = st();
    const answer = text => tg('answerCallbackQuery', { callback_query_id: cq.id, text }).catch(() => {});
    if (!s.adminId || cq.from.id !== s.adminId) return answer('Deze knop is alleen voor de beheerder.');
    const msg = cq.message || {};
    const keepUrlRows = () => ((msg.reply_markup || {}).inline_keyboard || []).filter(r => r.every(b => b.url));
    if (kind === 'unban') {
      try { await tg('unbanChatMember', { chat_id: arg, user_id: Number(id), only_if_banned: true }); }
      catch (e) { return answer('Lukt niet: ' + e.message); }
      D.sellerBans = (D.sellerBans || []).filter(b => String(b.id) !== id); save();
      await tg('editMessageText', { chat_id: msg.chat.id, message_id: msg.message_id, parse_mode: 'HTML', text: (msg.text ? esc(msg.text.split('\n\nWas dit')[0]) : 'Verkoper') + '\n\n↩️ <b>Ban opgeheven.</b> Diegene kan weer lid worden via de groepslink.' }).catch(() => {});
      return answer('Ban opgeheven');
    }
    if (kind === 'pub') {
      const d = (D.xDrafts || []).find(x => x.id === id);
      if (!d) return answer('Dit bericht is niet meer bewaard (te oud).');
      const av = pub ? pub.available(d) : {};
      const targets = arg === 'all' ? ['x', 'facebook', 'instagram'].filter(t => av[t]) : [arg];
      if (!targets.length || !targets.every(t => av[t])) return answer('Dit kan hier niet: niet gekoppeld, of een verkoopbericht (die mogen niet op Facebook/Instagram).');
      await answer(arg === 'reel' ? '⏳ Video maken en plaatsen… (kan een paar minuten duren)' : '⏳ Bezig met plaatsen…');
      // Op de achtergrond: een reel kan minuten duren en de bot moet intussen gewoon blijven werken.
      (async () => {
        await publishDraftNow(d, targets, msg.message_id);
        await tg('editMessageReplyMarkup', { chat_id: msg.chat.id, message_id: msg.message_id, reply_markup: { inline_keyboard: [...pubRows(d), ...keepUrlRows()] } }).catch(() => {});
      })().catch(e => { status.error = 'Plaatsen: ' + e.message; });
      return;
    }
    // Weekplanning
    const plan = D.plan || { items: [] };
    if (id === 'all') {
      let n = 0;
      for (const it of plan.items) if (it.status === 'pending') { it.status = 'approved'; n++; }
      save();
      await answer(n ? `✅ ${n} posts goedgekeurd` : 'Er was niets meer goed te keuren');
      for (const it of plan.items) if (it.msg) await tg('editMessageReplyMarkup', { chat_id: s.adminId, message_id: it.msg, reply_markup: { inline_keyboard: planButtons(it) } }).catch(() => {});
      return;
    }
    const it = plan.items.find(x => x.id === id);
    if (!it) return answer('Deze post staat niet meer in de planning.');
    if (it.status === 'posted' || it.status === 'posting') return answer('Deze post is al geplaatst.');
    if (arg === 'now') {
      await answer('🚀 Bezig met plaatsen…');
      (async () => {
        await postPlanItem(it);
        await tg('editMessageText', { chat_id: s.adminId, message_id: it.msg, parse_mode: 'HTML', text: planItemText(it), reply_markup: { inline_keyboard: planButtons(it) } }).catch(() => {});
      })().catch(e => { it.status = 'failed'; save(); status.error = 'Planning: ' + e.message; });
      return;
    }
    if (arg === 'ok') { it.status = 'approved'; save(); await answer('✅ Goedgekeurd'); }
    else if (arg === 'no') { it.status = 'rejected'; save(); await answer('🗑️ Gaat niet online'); }
    else if (arg === 'new') {
      await answer('🔄 Nieuwe versie schrijven…');
      try {
        const [fresh] = await planWrite(1, plan.items.map(x => x.title));
        if (fresh) { Object.assign(it, { title: fresh.title, text: fresh.text, shop: !!fresh.shop, status: 'pending' }); save(); }
      } catch (e) { await tg('sendMessage', { chat_id: s.adminId, text: '⚠️ ' + e.message }).catch(() => {}); }
      await tg('editMessageText', { chat_id: s.adminId, message_id: it.msg, parse_mode: 'HTML', text: planItemText(it), reply_markup: { inline_keyboard: planButtons(it) } }).catch(() => {});
      return;
    }
    await tg('editMessageText', { chat_id: s.adminId, message_id: it.msg, parse_mode: 'HTML', text: planItemText(it), reply_markup: { inline_keyboard: planButtons(it) } }).catch(() => {});
  }

  // ---------- 🗓️ AI-weekplanning ----------
  // Elke week schrijft de AI posts voor de komende week. Jij keurt ze goed in Telegram (of past ze aan door
  // op het bericht te antwoorden met je eigen tekst). Op de geplande tijd gaan de goedgekeurde posts online.
  const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
  const addDays = (day, n) => new Date(Date.parse(day + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  const dayName = day => DAYS[new Date(day + 'T12:00:00Z').getUTCDay()];
  function parseJsonList(out) {
    const t = String(out || '').replace(/```(?:json)?/gi, '');
    const a = t.indexOf('['), b = t.lastIndexOf(']');
    if (a < 0 || b <= a) throw new Error('De AI gaf geen bruikbare lijst terug. Probeer het opnieuw.');
    const arr = JSON.parse(t.slice(a, b + 1));
    return (Array.isArray(arr) ? arr : []).map(x => ({
      title: String(x.titel || x.title || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      shop: /shop|verkoop|service/i.test(String(x.soort || x.type || '')),
      text: String(x.tekst || x.text || '').trim().slice(0, 1500),
    })).filter(x => x.title && x.text);
  }
  async function planWrite(n, avoid = []) {
    const a = st().ai || {};
    if (!a.key) throw new Error('Voor de weekplanning is een Gemini-sleutel nodig (Poster → 🔗 Koppelen → 🤖 Bot → AI).');
    const { shop, list } = shopOffers();
    const peps = [...new Set(list.filter(o => o.inStock !== false).map(o => o.peptide).filter(Boolean))].slice(0, 40);
    const g = groupLink();
    const sys = `Je bent de social-media-redacteur van ${shop ? host(shop.url) : 'een Nederlandse peptide-webshop'}${g ? ` en de Telegram-groep ${g}` : ''}. ` +
      `Schrijf ${n} verschillende posts voor X, Instagram, Facebook en Telegram. Regels: ` +
      'Nederlands, gewone taal, enthousiast maar eerlijk; elke post 2 tot 4 korte zinnen (maximaal 450 tekens) met 1 tot 3 passende emoji; ' +
      'wissel de soorten af: een weetje over een peptide of over onderzoek, uitleg van een begrip (bijvoorbeeld COA, zuiverheid, bewaren, labtests), een vraag aan de volgers, iets wat veel mensen niet weten, en af en toe (hooguit 1 op de 5) iets over de service van de shop (snelle verzending, labtest bij elke batch); ' +
      'de informatieve posts (soort "info") gaan ook naar Instagram en Facebook en moeten daarom puur informatief zijn: niets verkopen, geen shop noemen, geen oproep om iets te kopen; alleen posts van soort "shop" mogen over de shop gaan; ' +
      'noem alleen peptides uit de gegeven lijst; geen medisch advies, geen doseringen, geen beloftes over gezondheid of resultaten; alles is alleen voor onderzoek (research use only); ' +
      'verzin geen prijzen, kortingen, acties of cijfers; geen hashtags en geen links (die komen er vanzelf onder). ' +
      'Antwoord alleen met JSON: een lijst van objecten {"soort": "info" of "shop", "titel": "korte kop van maximaal 35 tekens voor op het plaatje", "tekst": "de post"}.';
    const user = `Peptides in de shop: ${peps.join(', ') || 'onbekend'}.\nOnderwerpen die al geweest zijn (niet herhalen): ${[...avoid, ...(D.planTopics || [])].slice(-40).join('; ') || 'geen'}.`;
    const out = await ai.ask(sys, [{ role: 'user', text: user }], { maxTokens: Math.min(8000, 600 + n * 400), temperature: 0.9 });
    return parseJsonList(out).slice(0, n);
  }
  const planWhen = it => `${dayName(it.date)} ${it.date.slice(8, 10)}-${it.date.slice(5, 7)} om ${it.time}`;
  function planItemText(it) {
    const state = { pending: '⏳ wacht op jou', approved: '✅ goedgekeurd', rejected: '🗑️ gaat niet online', posted: '🚀 geplaatst', failed: '⚠️ mislukt' }[it.status] || '';
    const where = it.shop ? '🛒 shop-post: alleen X en Telegram' : 'ℹ️ info-post: ook Facebook en Instagram';
    return `🗓️ <b>${esc(planWhen(it))}</b> · ${state}\n<b>${esc(it.title)}</b>\n<i>${where}</i>\n\n${esc(it.text)}` +
      (it.status === 'pending' ? '\n\n<i>✏️ Aanpassen? Antwoord op dit bericht met je eigen tekst.</i>' : '');
  }
  function planButtons(it) {
    if (it.status === 'posted') return [];
    if (it.status === 'posting') return [];
    const b = (text, a) => ({ text, callback_data: `plan:${it.id}:${a}` });
    return [[
      it.status === 'approved' ? b('↩️ Niet plaatsen', 'no') : it.status === 'rejected' ? b('✅ Toch wel', 'ok') : b('✅ Goed', 'ok'),
      ...(it.status === 'pending' ? [b('🗑️ Weg', 'no')] : []),
      b('🔄 Nieuw', 'new'),
    ], [b('🚀 Nu plaatsen', 'now')]];
  }
  async function makePlan() {
    const s = st(), pl = s.plan || {};
    if (!s.adminId) throw new Error('Koppel jezelf eerst als beheerder (/koppel CODE).');
    const n = Math.min(14, Math.max(1, pl.count || 7));
    const posts = await planWrite(n);
    if (!posts.length) throw new Error('De AI schreef geen posts. Probeer het opnieuw.');
    // Tijden: één post per dag (vanaf morgen); meer dan 7 → ook een tweede post om 19:00 (of 12:00).
    const t1 = pl.postTime || '12:00', t2 = t1 >= '17:00' ? '12:00' : '19:00';
    const slots = [];
    for (let d = 1; slots.length < posts.length; d++) {
      slots.push({ date: addDays(nl().day, d), time: t1 });
      if (posts.length > 7) slots.push({ date: addDays(nl().day, d), time: t2 });
    }
    slots.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const crypto = require('crypto');
    // Een nieuwe planning vervangt posts die nog niet goedgekeurd waren; goedgekeurde blijven staan.
    const keep = ((D.plan || {}).items || []).filter(x => x.status === 'approved' && x.date > nl().day);
    const items = posts.map((p, i) => ({ id: crypto.randomBytes(4).toString('hex'), ...slots[i], title: p.title, text: p.text, shop: !!p.shop, status: 'pending', msg: 0 }));
    D.plan = { made: nl().day, items: [...keep, ...items] };
    D.planTopics = [...(D.planTopics || []), ...items.map(x => x.title)].slice(-60);
    save();
    const where = (pl.targets || []).map(t => PUB_NAME[t] || t).join(', ');
    await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', text: `🗓️ <b>Planning voor de komende week</b>\n\nIk heb ${items.length} posts geschreven. Ze gaan online op: ${esc(where) || '(nog niets gekozen)'}.\n\n` +
      'Per post: ✅ goedkeuren · 🗑️ weg · 🔄 een nieuwe versie. Wil je de tekst zelf aanpassen? Antwoord dan op die post met je eigen tekst.\n\n<i>Alleen goedgekeurde posts worden geplaatst.</i>',
      reply_markup: { inline_keyboard: [[{ text: `✅ Alles goedkeuren (${items.length})`, callback_data: 'plan:all' }]] } });
    for (const it of items) {
      const m = await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', text: planItemText(it), reply_markup: { inline_keyboard: planButtons(it) } }).catch(() => null);
      if (m) { it.msg = m.message_id; save(); }
    }
    return items.length;
  }
  // Een post uit de planning plaatsen: plaatje maken, dan naar de gekozen platforms.
  async function postPlanItem(it) {
    const s = st(), pl = s.plan || {};
    it.status = 'posting'; save();
    // Productfoto alleen bij shop-posts; info-posts krijgen een plaatje zonder product (geschikt voor Facebook en Instagram).
    const pep = it.shop ? shopOffers().list.find(o => o.peptide && o.inStock !== false && (it.title + ' ' + it.text).toLowerCase().includes(String(o.peptide).toLowerCase()) && o.peptides && o.peptides.length === 1) : null;
    const item = { safe: !it.shop, groupText: it.text, text: forX(it.text, it.title + ' ' + it.text), card: { kind: 'tip', offer: pep || null, data: { title: it.title, text: it.text.replace(/\s+/g, ' ').slice(0, 260), footer: it.shop ? s.shop : groupLink() || '' } } };
    const targets = (pl.targets || []).filter(t => !it.shop || ['x', 'telegram'].includes(t));
    const lines = [];
    if (targets.includes('telegram')) { if (!it.shop || adOk('plan')) { await toGroupAlways(item); lines.push('✅ ' + PUB_NAME.telegram); } else lines.push('⏭️ Telegram-groep overgeslagen (reclame-rem: vandaag al genoeg reclame, zie /reclame)'); }
    const others = targets.filter(t => t !== 'telegram');
    let ok = true;
    if (others.length && pub) {
      const d = await sendXDraft('plan', item, { quiet: true });
      const av = pub.available(d);
      const can = others.filter(t => av[t]);
      if (can.length) {
        const res = await pub.draft(d, can, { makeVideo });
        save();
        lines.push(pubResult(res));
        ok = Object.values(res).some(r => r.ok);
      }
      const missing = others.filter(t => !av[t]);
      if (missing.length) lines.push(`⏭️ Overgeslagen (niet gekoppeld): ${missing.map(t => PUB_NAME[t] || t).join(', ')}`);
    }
    it.status = ok ? 'posted' : 'failed'; save();
    if (s.adminId) await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', disable_web_page_preview: true, text: `🗓️ <b>Geplande post: ${esc(it.title)}</b>\n${lines.join('\n') || 'Geen platforms gekozen.'}` }).catch(() => {});
  }
  // Zoals toGroup, maar ook als "ook in de groep" bij de X-berichten uit staat.
  async function toGroupAlways(item) {
    const html = esc(item.groupText || item.text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
    const img = await png(item);
    for (const c of getSettings().telegram.chats || []) {
      try {
        if (img && html.length <= 1024) await sendPhoto(c, img, html);
        else { if (img) await sendPhoto(c, img); await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML', disable_web_page_preview: true }); }
      } catch (e) { status.error = e.message; }
    }
  }
  function planOverview() {
    const items = ((D.plan || {}).items || []).filter(x => x.date >= nl().day && x.status !== 'rejected').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    const ap = st().autopost || {};
    const head = `🗓️ <b>Weekplanning</b>\n`;
    const list = items.length ? items.map(x => `${{ pending: '⏳', approved: '✅', posted: '🚀', failed: '⚠️', posting: '⏳' }[x.status] || '•'} ${esc(planWhen(x))}: ${esc(x.title)}`).join('\n') : 'Er staat nog niets gepland.';
    return head + list + `\n\n<b>Commando's</b>\n/planning nieuw – nu een nieuwe planning laten schrijven\n/autopost ${ap.enabled ? 'uit' : 'aan'} – kant-en-klare berichten ${ap.enabled ? 'niet meer' : 'voortaan'} automatisch plaatsen (nu ${ap.enabled ? 'aan' : 'uit'})`;
  }
  async function planTick(t) {
    const s = st(), pl = s.plan || {};
    if (!pl.enabled || !s.adminId) return;
    // Nieuwe planning op de gekozen dag en tijd
    if (D.planMade !== t.day && t.wd === Number(pl.day ?? 0) && past(t, pl.time || '17:00') && (s.ai || {}).key) {
      D.planMade = t.day; save();
      await makePlan().catch(e => tg('sendMessage', { chat_id: s.adminId, text: '⚠️ Weekplanning: ' + e.message }).catch(() => {}));
    }
    // Goedgekeurde posts plaatsen als hun tijd gekomen is (niet meer dan een dag te laat, bijv. na een storing)
    for (const it of ((D.plan || {}).items || [])) {
      if (it.status !== 'approved') continue;
      if (it.date < addDays(t.day, -1)) { it.status = 'failed'; save(); continue; }
      if (it.date < t.day || (it.date === t.day && past(t, it.time))) await postPlanItem(it).catch(e => { it.status = 'failed'; save(); status.error = 'Planning: ' + e.message; });
    }
  }

  async function checkPending() {
    // Knop uitgezet? Wie nog wacht meteen vrijgeven (niemand verwijderen).
    if (!((st().captcha || {}).enabled)) {
      for (const [key, p] of Object.entries(D.pending)) {
        delete D.pending[key]; save();
        await tg('restrictChatMember', { chat_id: p.chat, user_id: p.user, permissions: await permsOf(p.chat) }).catch(() => {});
        await tg('deleteMessage', { chat_id: p.chat, message_id: p.msg }).catch(() => {});
        creditInvite(p.user);
      }
      return;
    }
    for (const [key, p] of Object.entries(D.pending)) {
      if (p.until > Date.now()) continue;
      delete D.pending[key]; save();
      // Niet op de knop getikt: uit de groep halen (ze kunnen later opnieuw lid worden).
      try {
        await tg('banChatMember', { chat_id: p.chat, user_id: p.user, until_date: Math.floor(Date.now() / 1000) + 60 });
        await tg('unbanChatMember', { chat_id: p.chat, user_id: p.user, only_if_banned: true });
        stat('kicked');
      } catch {}
      await tg('deleteMessage', { chat_id: p.chat, message_id: p.msg }).catch(() => {});
    }
  }

  // ---------- Peptide van de week ----------
  function spotlightText() {
    const { shop, list } = shopOffers();
    if (!shop || !list.length) return '';
    const inStock = list.filter(o => o.peptide && o.inStock !== false && (!o.peptides || o.peptides.length === 1));
    const peps = [...new Set(inStock.map(o => o.peptide))].sort((a, b) => !!findInfo(b) - !!findInfo(a) || a.localeCompare(b));
    const withInfo = peps.filter(p => findInfo(p));
    const pool = withInfo.length ? withInfo : peps;
    if (!pool.length) return '';
    // Gekozen door de groep (peiling)? Dan die. Anders de volgende in de rij.
    const voted = spotWinner && pool.includes(spotWinner) ? spotWinner : null;
    const name = voted || pool[(D.spotIdx || 0) % pool.length];
    if (!voted) { D.spotIdx = ((D.spotIdx || 0) + 1) % pool.length; save(); }
    const offers = inStock.filter(o => o.peptide === name);
    const c = offers.reduce((a, b) => ((b.perMg || 1e9) < (a.perMg || 1e9) ? b : a));
    const info = findInfo(name);
    let t = `⭐ <b>Peptide van de week: ${esc(name)}</b>${voted ? '\n<i>Gekozen door jullie in de peiling!</i>' : ''}\n\n`;
    const short = String(c.name || '').replace(/\s*\d+(?:[.,]\d+)?\s?(mg|mcg|ml|iu)\b.*$/i, '').trim() || name;
    spotCard = { kind: 'spotlight', offer: c, data: { title: short, subtitle: [!norm(short).includes(norm(name)) ? name : '', c.dose, voted ? 'gekozen door de groep' : ''].filter(Boolean).join(' · '), from: 'Vanaf', price: price(c), perMg: c.perMg ? `${money(c.perMg, cur())} per mg` : '', footer: host(shop.url) } };
    spotPlain = `⭐ Peptide van de week: ${name}\n\n${info ? info.what + '\n\n' : ''}💰 Bij ${host(shop.url)} vanaf ${price(c)}${c.perMg ? ` (${money(c.perMg, cur())}/mg)` : ''}\n👉 ${c.url}`;
    if (info) t += `${esc(info.what)}\n\n🔬 ${esc(info.research)}\n\n⚖️ ${esc(info.status)}\n\n`;
    t += `💰 Bij ${esc(host(shop.url))} vanaf <b>${esc(price(c))}</b>${c.perMg ? ` (${money(c.perMg, cur())}/mg)` : ''}\n👉 <a href="${esc(c.url)}">Bekijk ${esc(name)}</a>\n\nAlle varianten: <code>/prijs ${esc(info ? info.keys[0] : name)}</code>${info ? ` · Meer info: <code>/info ${esc(info.keys[0])}</code>` : ''}\n\n${DISCLAIMER}`;
    const f = footer(name + ' ' + (info ? info.what : ''));
    return f ? t + `\n\n${esc(f)}` : t;
  }
  let spotWinner = null, spotCard = null, spotPlain = '';
  async function postSpotlight() {
    spotWinner = pollWinner();
    const text = spotlightText();
    spotWinner = null;
    if (!text) return false;
    if (!adOk('spotlight')) { if (st().adminId && st().xdrafts?.enabled) await sendXDraft('spotlight', { text: forX(spotPlain, spotPlain), card: spotCard }).catch(() => {}); return false; }
    const img = spotCard ? await png({ card: spotCard }) : null;
    for (const c of getSettings().telegram.chats || []) {
      try {
        if (img && text.length <= 1024) await sendPhoto(c, img, text);
        else { if (img) await sendPhoto(c, img); await tg('sendMessage', { chat_id: c, text, parse_mode: 'HTML', disable_web_page_preview: !!img }); }
      } catch (e) { status.error = e.message; }
    }
    // Ook een X-versie naar jou.
    if (st().adminId && st().xdrafts?.enabled) await sendXDraft('spotlight', { text: forX(spotPlain, spotPlain), card: spotCard }).catch(() => {});
    return true;
  }

  // ---------- Berichten voor X en WhatsApp (gratis: kant-en-klaar naar jou, met knoppen die de app openen) ----------
  const groupLink = () => { const c = (getSettings().telegram.chats || []).find(x => x.startsWith('@')); return c ? `t.me/${c.slice(1)}` : ''; };
  const useImages = () => st().images !== false;
  // Tekst + afsluiter (wisselende link en hashtags), ingekort tot wat op X past.
  function forX(body, tagsFrom) {
    let f = footer(tagsFrom || body);
    // Groepslink vast erbij (X en WhatsApp sturen zo mensen naar de groep)
    const g = groupLink();
    if (st().xGroupLink !== false && g && !(body + f).includes(g)) f = `💬 Praat mee: ${g}` + (f ? `\n${f}` : '');
    let t = f ? `${body}\n\n${f}` : body;
    // Te lang? Eerst de hashtags en wisselende link weglaten, maar de groepslink houden.
    if (xLength(t) > xLimit() && st().xGroupLink !== false && g && !body.includes(g)) t = `${body}\n\n💬 ${g}`;
    if (xLength(t) > xLimit()) t = body;
    // Nog te lang: regels van de tekst weglaten (van onderen), de groepslink blijft eronder staan.
    const gl = st().xGroupLink !== false && g && !body.includes(g) ? `\n\n💬 ${g}` : '';
    let b2 = body;
    while (xLength(t) > xLimit() && b2.includes('\n')) { b2 = b2.slice(0, b2.lastIndexOf('\n')).trim(); t = b2 + gl; }
    return t;
  }
  // Een bericht is { text, card }: card = { kind, data } voor het plaatje (of leeg).
  function xTip() {
    const { list } = shopOffers();
    const sold = new Set(list.map(o => o.peptide).filter(Boolean).flatMap(p => p.split(' + ')));
    const pool = INFO.filter(p => !p.name.match(/^(Glow|Klow)$/) && [...sold].some(n => p.keys.includes(norm(n)) || norm(p.name) === norm(n)));
    const all = pool.length ? pool : INFO;
    const p = all[(D.xTipIdx || 0) % all.length];
    D.xTipIdx = ((D.xTipIdx || 0) + 1) % all.length; save();
    const g = groupLink();
    const body = `🧬 Wist je dat… ${p.name}\n\n${p.what}\n\n🔬 ${p.research}` + (g ? `\n\n💬 Vragen? Praat mee in onze groep: ${g}` : '');
    // Foto: het losse product, of anders een combinatie waar deze peptide in zit (bijv. TB-500 → Wolverine).
    const has = o => o.inStock !== false && match([o], p.name).length;
    const off = list.filter(o => has(o) && o.peptides && o.peptides.length === 1)[0] || list.filter(o => has(o) && o.peptides && o.peptides.length > 1).sort((a, b) => a.peptides.length - b.peptides.length)[0] || null;
    return { text: forX(body, p.name), card: { kind: 'tip', offer: off, data: { title: p.name, text: `${p.what} ${p.research}`, footer: g || st().shop } } };
  }
  function xDeal() {
    const { shop, list } = shopOffers();
    const ok = list.filter(o => o.inStock !== false && o.perMg && o.peptide);
    if (!shop || !ok.length) return null;
    const names = [...new Set(ok.map(o => labelOf(o)))].sort((a, b) => a.localeCompare(b, 'nl'));
    const name = names[(D.xDealIdx || 0) % names.length];
    D.xDealIdx = ((D.xDealIdx || 0) + 1) % names.length; save();
    const offers = ok.filter(o => labelOf(o) === name).sort((a, b) => a.perMg - b.perMg);
    const c = offers[0];
    const body = `💰 ${name}${c.dose ? ' ' + c.dose : ''} bij ${host(shop.url)}: ${price(c)} (${money(c.perMg, cur())}/mg)` +
      (offers.length > 1 ? `\n📦 Ook in ${offers.slice(1, 4).map(o => o.dose).filter(Boolean).join(', ')}` : '') + `\n\n👉 ${c.url}`;
    const short = String(c.name || '').replace(/\s*\d+(?:[.,]\d+)?\s?(mg|mcg|ml|iu)\b.*$/i, '').trim() || name;
    const sub = [c.peptide && !norm(short).includes(norm(c.peptide)) ? c.peptide : '', c.dose].filter(Boolean).join(' · ');
    return { text: forX(body, c.peptide), card: { kind: 'deal', offer: c, data: { title: short, subtitle: sub, from: offers.length > 1 ? 'Vanaf' : 'Nu voor', price: price(c), perMg: `${money(c.perMg, cur())} per mg`, footer: host(shop.url) } } };
  }
  async function xNews() {
    const today = nl().day;
    let items = D.lastNews && D.lastNews.day === today ? D.lastNews.items : [];
    if (!items.length) { try { items = await fetchNews(); } catch {} }
    const it = items.find(i => !(D.xNewsSeen || []).includes(i.url));
    if (!it) return null;
    D.xNewsSeen = [it.url, ...(D.xNewsSeen || [])].slice(0, 300); save();
    return { text: forX(`🧬 Peptide-nieuws\n\n${it.titleNl || it.title}\n\n📰 ${it.source}\n${it.url}`, it.title) };
  }
  function xDrops() {
    const { shop } = shopOffers();
    if (!shop) return [];
    const { changes } = pwData(st().region || 'nl');
    if (!D.xDropSeen) { D.xDropSeen = (changes[0] && changes[0].t) || Date.now(); save(); return []; }
    const fresh = (changes || []).filter(c => c.shopId === shop.id && c.t > D.xDropSeen && c.old && c.new < c.old);
    if (changes && changes[0] && changes[0].t > D.xDropSeen) { D.xDropSeen = changes[0].t; save(); }
    const { list } = shopOffers();
    // Veel producten tegelijk goedkoper (nieuwe prijslijst)? Dan één bericht "Nieuwe lage prijzen" (zie postLaunch), geen losse meldingen.
    if (fresh.length >= 4 && (st().launch || {}).enabled !== false) return [];
    return fresh.slice(0, 3).map(c => {
      const pct = Math.round((1 - c.new / c.old) * 100), cu = c.currency || cur();
      const off = list.find(o => o.key === c.key) || list.find(o => o.url === c.url) || null;
      return {
        text: forX(`📉 Prijsdaling bij ${host(shop.url)}\n\n${c.name}${c.variant ? ' (' + c.variant + ')' : ''}: ${money(c.old, cu)} ➜ ${money(c.new, cu)} (−${pct}%)\n\n👉 ${c.url}`, c.name),
        card: { kind: 'drop', offer: off, data: { title: String(c.name).replace(/\s*\d+(?:[.,]\d+)?\s?(mg|mcg|ml|iu)\b.*$/i, '').trim() || c.name, subtitle: [off && off.peptide && !norm(c.name).includes(norm(off.peptide)) ? off.peptide : '', off ? off.dose : c.variant].filter(Boolean).join(' · '), oldPrice: money(c.old, cu), price: money(c.new, cu), badge: `−${pct}%`, footer: host(shop.url) } },
      };
    });
  }
  // ---------- Productfoto's van de shop ----------
  // Ghost zoekt bij elk product de echte foto (vial) op de website van de shop en bewaart die.
  const IMGDIR = path.join(dir, 'data', 'social', 'img-cache');
  let catalog = { t: 0, shop: '', items: [], og: '', brand: '' };
  const UA = { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36' };
  async function shopCatalog(shop) {
    if (catalog.shop === shop.url && Date.now() - catalog.t < 3 * 3600e3) return catalog;
    catalog = { t: Date.now(), shop: shop.url, items: [], og: '', brand: '', promo: null, hero: '' };
    try {
      const html = await (await fetch(shop.url, { headers: UA, signal: AbortSignal.timeout(20000) })).text();
      // Shops zoals nlpeptideshop.nl: productlijst + foto per product in de pagina
      const prods = /ALL_PRODUCTS\s*=\s*(\[[\s\S]*?\]);/.exec(html), imgs = /const IMG\s*=\s*(\{[\s\S]*?\});/.exec(html);
      if (prods && imgs) {
        const P = JSON.parse(prods[1]), I = JSON.parse(imgs[1].replace(/([{,]\s*)(\d+)\s*:/g, '$1"$2":'));
        catalog.items = P.filter(x => I[x.id]).map(x => ({ name: x.name, mg: x.mg, url: new URL(I[x.id], shop.url).href }));
      }
      // Actie op de website (bijv. Black Friday) en de sfeerfoto
      const pm = /SITE_PROMO\s*=\s*(\{[^;]*?\});/.exec(html);
      if (pm) { try { const p2 = JSON.parse(pm[1]); if (p2 && p2.percent > 0) catalog.promo = p2; } catch {} }
      const hero = /HERO_IMG\s*=\s*["']([^"']+)["']/.exec(html);
      if (hero) catalog.hero = new URL(hero[1], shop.url).href;
      const og = /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)/i.exec(html);
      if (og) catalog.og = new URL(og[1], shop.url).href;
      const site = /<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"']+)/i.exec(html) || /<title>([^<|–-]+)/i.exec(html);
      if (site) catalog.brand = site[1].trim().slice(0, 30);
    } catch {}
    return catalog;
  }
  async function download(url) {
    try {
      const f = path.join(IMGDIR, require('crypto').createHash('sha1').update(url).digest('hex').slice(0, 16));
      try { const st2 = fs.statSync(f); if (Date.now() - st2.mtimeMs < 7 * 864e5) return fs.readFileSync(f); } catch {}
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (!r.ok) return null;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 500 || buf.length > 8e6) return null;
      fs.mkdirSync(IMGDIR, { recursive: true }); fs.writeFileSync(f, buf);
      return buf;
    } catch { return null; }
  }
  // De foto die het best bij dit product past (zelfde naam en dosis), of null.
  async function imageFor(o) {
    const { shop } = shopOffers();
    if (!o || !shop) return null;
    const cat = await shopCatalog(shop);
    const name = norm(String(o.name || '').replace(/\s*\d+(?:[.,]\d+)?\s?(mg|mcg|ml|iu)\b.*$/i, ''));
    const dose = norm(o.dose || o.variant || '');
    const same = cat.items.filter(x => norm(x.name) === name || (o.peptide && norm(x.name) === norm(o.peptide)));
    const hit = same.find(x => norm(x.mg) === dose) || same[0];
    const url = hit ? hit.url : o.image || '';
    return url ? download(url) : null;
  }
  const shopBrand = () => catalog.brand || '';
  let groupTitle = '';
  async function groupName() {
    if (groupTitle) return groupTitle;
    const c = (getSettings().telegram.chats || [])[0];
    if (c) { try { groupTitle = (await tg('getChat', { chat_id: c })).title || ''; } catch {} }
    return groupTitle;
  }
  // Plaatje maken (null als de plaatjesmaker er (nog) niet is). Met productfoto als die er is.
  async function png(item, format) {
    if (!item || !item.card || !useImages()) return null;
    const data = { ...item.card.data };
    const { shop } = shopOffers();
    if (shop) await shopCatalog(shop);
    if (item.card.offer) data.image = await imageFor(item.card.offer);
    else if (item.card.photo) data.image = await download(item.card.photo);
    data.brand = item.card.kind === 'tip' ? (await groupName()) || shopBrand() : shopBrand() || data.brand || '';
    if (item.card.kind === 'tip') data.usps = ['Uitleg en nieuws', 'Geen medisch advies', 'Research use only'];
    if (format === 'story') { const g = groupLink(); data.cta = g ? `Join ${g}` : ''; if (item.card.kind !== 'tip' && shop && !item.safe) data.footer = host(shop.url); }
    return card.render(item.card.kind, data, format).catch(() => null);
  }
  async function sendPhoto(chatId, buf, captionHtml, markup) {
    const fd = new FormData();
    fd.append('chat_id', String(chatId));
    fd.append('photo', new Blob([buf], { type: 'image/png' }), 'ghost.png');
    if (captionHtml) { fd.append('caption', captionHtml); fd.append('parse_mode', 'HTML'); }
    if (markup) fd.append('reply_markup', JSON.stringify(markup));
    return tg('sendPhoto', fd);
  }
  const X_KIND = { weekly: '🧠 Weekoverzicht', news: '🧬 Nieuws', tip: '📚 Weetje', deal: '💰 Deal', drop: '📉 Prijsdaling', spotlight: '⭐ Peptide van de week', new: '🆕 Nieuw product', restock: '🎉 Weer op voorraad', promo: '🏷️ Actie', plan: '🗓️ Weekplanning' };
  // ---------- Plaatsen op X, Facebook en Instagram met één tik ----------
  const PUB_NAME = { x: '𝕏 X', facebook: '📘 Facebook', instagram: '📸 Instagram', reel: '🎬 Instagram-reel', story: '📱 Instagram-story', telegram: '✈️ Telegram-groep' };
  function pubRows(d) {
    if (!pub || !d) return [];
    const id = d.id, done = d.published || {};
    const av = pub.available(d); // verkoopberichten alleen naar X (Facebook en Instagram staan dat niet toe)
    const open = t => av[t] && !(done[t] && done[t].ok);
    const btn = (t, label) => open(t) ? { text: label, callback_data: `pub:${id}:${t}` } : null;
    const main = ['x', 'facebook', 'instagram'].filter(open);
    const rows = [];
    if (main.length > 1) rows.push([{ text: '🚀 Plaats op ' + main.map(t => ({ x: 'X', facebook: 'Facebook', instagram: 'Instagram' })[t]).join(' + '), callback_data: `pub:${id}:all` }]);
    const r1 = [btn('x', '𝕏 X'), btn('facebook', '📘 Facebook'), btn('instagram', '📸 Instagram')].filter(Boolean);
    const r2 = [btn('reel', '🎬 Reel'), btn('story', '📱 Story')].filter(Boolean);
    if (r1.length) rows.push(r1);
    if (r2.length) rows.push(r2);
    return rows;
  }
  const pubResult = res => Object.entries(res).map(([t, r]) => r.ok
    ? `✅ ${PUB_NAME[t] || t}` + (r.url ? ` · <a href="${esc(r.url)}">bekijken</a>` : '')
    : `❌ ${PUB_NAME[t] || t}: ${esc(r.error)}`).join('\n');
  // Plaatst een bericht uit "📤 Delen" en meldt het resultaat aan jou.
  async function publishDraftNow(d, targets, replyTo) {
    const res = await pub.draft(d, targets, { makeVideo });
    save();
    const s = st();
    if (s.adminId) await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', disable_web_page_preview: true, text: (d.label ? `<b>${esc(d.label)}</b>\n` : '') + pubResult(res),
      ...(replyTo ? { reply_to_message_id: replyTo, allow_sending_without_reply: true } : {}) }).catch(() => {});
    return res;
  }
  async function sendXDraft(kind, item, { quiet = false } = {}) {
    const s = st();
    if (!item || !item.text) return false;
    const text = item.text;
    if (['news', 'weekly'].includes(kind)) item.safe = true;
    const img = await png(item);
    // Bewaren voor het tabblad "📤 Delen" in de Poster: daar deel je tekst + plaatje in één keer via het deelmenu van Android.
    const id = require('crypto').randomBytes(6).toString('hex');
    const MEDIA = path.join(dir, 'data', 'social', 'media');
    if (img) { fs.mkdirSync(MEDIA, { recursive: true }); fs.writeFileSync(path.join(MEDIA, id + '.png'), img); }
    // Ook een story-versie (9:16) voor Instagram en TikTok
    const story = img ? await png(item, 'story') : null, sid = require('crypto').randomBytes(6).toString('hex');
    if (story) fs.writeFileSync(path.join(MEDIA, sid + '.png'), story);
    // safe = informatief (nieuws, weekoverzicht, info-posts uit de planning): mag ook op Facebook en Instagram.
    const safe = !!item.safe || ['news', 'weekly'].includes(kind);
    D.xDrafts = [{ id, kind, label: X_KIND[kind] || '', text, img: img ? id + '.png' : '', story: story ? sid + '.png' : '', safe, t: Date.now() }, ...(D.xDrafts || [])];
    for (const old of D.xDrafts.slice(40)) for (const f of [old.img, old.story, old.video]) if (f) fs.unlink(path.join(MEDIA, f), () => {});
    D.xDrafts = D.xDrafts.slice(0, 40); save();
    const draft = D.xDrafts[0];
    if (quiet) return draft; // weekplanning: die plaatst zelf en meldt het resultaat
    // En een korte video (reel) van de story, op de achtergrond: het bericht hoeft daar niet op te wachten.
    if (story && s.xdrafts?.video !== false) makeVideo(draft.id, { send: true }).catch(() => {});
    // Automatisch plaatsen staat aan: meteen op de gekozen platforms (de knoppen hieronder blijven voor de rest).
    const ap = s.autopost || {};
    if (pub && ap.enabled && (ap.targets || []).length) {
      const av = pub.available(draft);
      const targets = ap.targets.filter(t => av[t]);
      if (targets.length) publishDraftNow(draft, targets).catch(e => { status.error = 'Automatisch plaatsen: ' + e.message; });
    }
    const row1 = [
      { text: '𝕏 Alleen tekst', url: 'https://x.com/intent/post?text=' + encodeURIComponent(text) },
      { text: '📲 WhatsApp', url: 'https://wa.me/?text=' + encodeURIComponent(text) },
    ];
    if (!s.adminId) return true; // niet gekoppeld: alleen klaarzetten in de Poster (📤 Delen)
    const shareUrl = `http://localhost:${process.env.PORT || 3000}/poster.html?tab=share#${id}`;
    if (img) await sendPhoto(s.adminId, img, '🖼️ <i>Plaatje bij het bericht hieronder.</i>').catch(() => {});
    const pr = pubRows(draft);
    const head = pr.length ? `🚀 <b>Klaar om te plaatsen · ${X_KIND[kind] || ''}</b>\n` : `𝕏 <b>Klaar voor X en WhatsApp · ${X_KIND[kind] || ''}</b>\n`;
    const howto = pr.length ? `<i>Tik op een knop: ik plaats het bericht met plaatje meteen voor je.</i>\n\n`
      : img ? `<i>📤 Met plaatje: tik op "Delen met plaatje" (opent Ghost) en kies X of WhatsApp.</i>\n\n` : `<i>Tik op een knop, kies je account of chat en verstuur.</i>\n\n`;
    try {
      await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', disable_web_page_preview: true, text: head + howto + esc(text),
        reply_markup: { inline_keyboard: [...pr, ...(img ? [[{ text: '📤 Delen met plaatje', url: shareUrl }], row1] : [row1])] } });
    } catch (e) {
      // Accepteert Telegram de link naar Ghost op je telefoon niet? Dan zonder die knop, met uitleg.
      await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', disable_web_page_preview: true,
        text: head + (img && !pr.length ? `<i>📤 Met plaatje delen: open Ghost (${esc(shareUrl.replace(/#.*$/, ''))}) → tabblad 📤 Delen.</i>\n\n` : howto) + esc(text), reply_markup: { inline_keyboard: [...pr, row1] } });
    }
    stat('xdrafts');
    return true;
  }
  // ---------- 🎬 Korte video (reel, 9:16, 10 s) van de story ----------
  // Story-plaatje dat langzaam inzoomt, daarna het slotbeeld "Join de groep". Muziek kies je zelf in TikTok of Instagram.
  async function endCard(kind, safe = false) {
    const g = groupLink();
    if (!g) return null;
    let members = 0;
    try { const c = (getSettings().telegram.chats || [])[0]; if (c) members = Math.floor((await tg('getChatMemberCount', { chat_id: c })) / 10) * 10; } catch {}
    const t = card.theme(kind === 'news' || kind === 'weekly' ? 'deal' : kind);
    const { shop } = shopOffers();
    return card.renderEnd({ group: g, name: (await groupName()) || shopBrand(), members: members >= 50 ? members : 0, acc: t.acc, bg: t.bg, shop: shop && !safe ? host(shop.url) : '' });
  }
  async function makeVideo(id, { send = false } = {}) {
    const d = (D.xDrafts || []).find(x => x.id === id);
    if (!d || !d.story) return null;
    const MEDIA = path.join(dir, 'data', 'social', 'media');
    if (d.video && fs.existsSync(path.join(MEDIA, d.video))) return d.video;
    if (!(await video.available())) return null;
    const mp4 = await video.make(fs.readFileSync(path.join(MEDIA, d.story)), await endCard(d.kind, d.safe));
    if (!mp4) return null;
    const vid = require('crypto').randomBytes(6).toString('hex') + '.mp4';
    fs.writeFileSync(path.join(MEDIA, vid), mp4);
    d.video = vid; save(); stat('videos');
    const s = st();
    if (send && s.adminId) {
      const fd = new FormData();
      fd.append('chat_id', String(s.adminId));
      fd.append('video', new Blob([mp4], { type: 'video/mp4' }), `reel-${d.kind}.mp4`);
      fd.append('caption', d.safe
        ? `🎬 <b>Video voor TikTok, Reels en Shorts · ${X_KIND[d.kind] || ''}</b>\n✅ <i>Informatief: geschikt voor TikTok en YouTube. Tik op de video → ⋮ → Opslaan in galerij, en zet hem in de app. Kies daar zelf een muziekje.</i>`
        : `🎬 <b>Video · ${X_KIND[d.kind] || ''}</b>\n⚠️ <i>Gaat over prijzen of producten: alleen voor X en Telegram, niet voor TikTok, YouTube of Instagram (dat is daar niet toegestaan).</i>`);
      fd.append('parse_mode', 'HTML'); fd.append('supports_streaming', 'true'); fd.append('width', '1080'); fd.append('height', '1920'); fd.append('disable_notification', 'true');
      await tg('sendVideo', fd, 180000).catch(() => {});
    }
    return vid;
  }
  // Hetzelfde bericht ook in de groep zetten (het nieuws gaat daar al apart naartoe). Met plaatje als dat kan.
  async function toGroup(item) {
    if (!item || !item.text || !(st().xdrafts || {}).group) return;
    const text = item.text.replace(/\n\n💬 Vragen\? Praat mee in onze groep: \S+/, ''); // in de groep zelf overbodig
    const html = esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
    const img = await png(item);
    for (const c of getSettings().telegram.chats || []) {
      try {
        if (img && html.length <= 1024) await sendPhoto(c, img, html);
        else { if (img) await sendPhoto(c, img); await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML', disable_web_page_preview: !!img }); }
      } catch (e) { status.error = e.message; }
    }
  }
  // Alleen een bericht klaarzetten (voor jou en 📤 Delen), niet in de groep.
  async function makeXDraftOnly(kind) {
    const item = kind === 'news' ? await xNews() : kind === 'tip' ? xTip() : kind === 'deal' ? xDeal() : null;
    return item ? sendXDraft(kind, item) : false;
  }
  async function makeX(kind, { group = true } = {}) {
    if (kind === 'news') return sendXDraft('news', await xNews());
    const item = kind === 'tip' ? xTip() : kind === 'deal' ? xDeal() : null;
    if (!item) return false;
    if (group && (kind !== 'deal' || adOk('deal'))) await toGroup(item);
    return st().adminId ? sendXDraft(kind, item) : true;
  }
  // Zet social.js na het nieuws in de groep, zodat de X-versie hetzelfde nieuws gebruikt.
  function setNews(items) {
    D.lastNews = { day: nl().day, items: (items || []).slice(0, 10) };
    // Voor het weekoverzicht: nieuws van de afgelopen 10 dagen
    const seen = new Set((D.newsWeek || []).map(x => x.url));
    D.newsWeek = [...(items || []).filter(x => !seen.has(x.url)).map(x => ({ title: x.titleNl || x.title, orig: x.title, source: x.source, url: x.url, t: Date.now() })), ...(D.newsWeek || [])].filter(x => Date.now() - x.t < 10 * 864e5).slice(0, 80);
    save();
  }
  // ---------- 🧠 Weekoverzicht (AI) ----------
  async function postWeekly() {
    const items = (D.newsWeek || []).filter(x => Date.now() - x.t < 7.5 * 864e5);
    if (!items.length) throw new Error('Nog geen nieuws van deze week (het dagelijkse nieuws moet aan staan).');
    let summary = '';
    const a = st().ai || {};
    if (a.enabled !== false && a.key) {
      const sys = 'Je schrijft voor een Nederlandstalige Telegram-groep over peptides een kort weekoverzicht van het nieuws. Regels: alleen op basis van de gegeven berichten, niets verzinnen; precies 5 korte punten in gewoon Nederlands, elk 1 à 2 zinnen, wat er gebeurde en waarom het interessant is; per punt de bron tussen haakjes; geen medisch advies, geen doseringen, geen shops of producten noemen; begin elk punt met een passend emoji. Geen inleiding en geen afsluiting, alleen de 5 punten.';
      const list = items.slice(0, 30).map((x, i) => `${i + 1}. ${x.title} (${x.source})`).join('\n');
      try { summary = await ai.ask(sys, [{ role: 'user', text: 'Het nieuws van deze week:\n' + list }]); } catch (e) { status.error = 'AI: ' + e.message; }
    }
    // Zonder AI (of als die niet lukt): de 5 belangrijkste koppen
    const body = summary ? aiFormat(summary) : items.slice(0, 5).map(x => `🔹 ${esc(x.title)} <i>(${esc(x.source)})</i>`).join('\n\n');
    const week = Math.ceil(((new Date() - new Date(new Date().getFullYear(), 0, 1)) / 864e5 + new Date(new Date().getFullYear(), 0, 1).getDay() + 1) / 7);
    const links = items.slice(0, 5).map(x => `<a href="${esc(x.url)}">${esc(x.source)}</a>`).join(' · ');
    const html = `🧠 <b>Peptide-weekoverzicht · week ${week}</b>\n\n${body}\n\n📰 Bronnen: ${links}\n\n<i>ℹ️ Alleen ter informatie, geen medisch advies.</i>`;
    for (const c of getSettings().telegram.chats || []) await tg('sendMessage', { chat_id: c, text: html.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true }).catch(e => { status.error = e.message; });
    const plain = `🧠 Peptide-weekoverzicht · week ${week}\n\n${(summary || items.slice(0, 5).map(x => '🔹 ' + x.title).join('\n')).replace(/\*\*/g, '')}`;
    if ((st().xdrafts || {}).enabled) await sendXDraft('weekly', { text: forX(plain, plain) }).catch(() => {});
    return true;
  }

  // ---------- Peilingen (wekelijks) ----------
  // Om de week een peiling "Welke peptide wil je als peptide van de week?": de winnaar komt maandag in de spotlight.
  function pollQuestion() {
    const { list } = shopOffers();
    const peps = [...new Set(list.filter(o => o.inStock !== false && o.peptide && (!o.peptides || o.peptides.length === 1)).map(o => o.peptide))].filter(p => findInfo(p));
    const n = (D.pollIdx || 0);
    D.pollIdx = n + 1; save();
    if (n % 2 === 0 && peps.length >= 2) {
      const pick = peps.sort(() => Math.random() - 0.5).slice(0, Math.min(6, peps.length));
      // Tonen met de naam die leden kennen ("Big T (Tirzepatide)"), onthouden als peptide.
      const lab = pep => { const o = list.find(x => x.peptide === pep); return o ? labelOf(o) : pep; };
      return { kind: 'spot', question: '⭐ Welke peptide wil je maandag als Peptide van de week?', options: pick.map(lab), peps: pick, multi: false };
    }
    const other = [
      { question: '📊 Wat wil je meer zien in de groep?', options: ['📰 Nieuws en onderzoek', '💰 Deals en prijzen', '📚 Uitleg over peptides', '🔬 Labtests en COA\'s', '💬 Ervaringen van leden'], multi: true },
      { question: '🧠 Waar ben je het meest in geïnteresseerd?', options: ['⚖️ Gewicht en stofwisseling', '🩹 Herstel (pezen, spieren)', '✨ Huid en haar', '🧠 Focus en slaap', '⏳ Gezond ouder worden'], multi: true },
      { question: '🤖 Wat vind je van de bot in de groep?', options: ['🔥 Top!', '👍 Goed', '🤔 Kan beter', '🤷 Nog niet gebruikt'], multi: false },
      { question: '🔬 Wat vind je het belangrijkst bij een shop?', options: ['💶 Prijs', '🧪 COA van de batch', '🚚 Snelle levering', '📦 Discrete verpakking', '💬 Goede service'], multi: true },
    ];
    return { kind: 'other', ...other[Math.floor(n / 2) % other.length] };
  }
  async function postPoll() {
    const chats = getSettings().telegram.chats || [];
    if (!chats.length) return false;
    const q = pollQuestion();
    for (const c of chats) {
      try {
        const m = await tg('sendPoll', { chat_id: c, question: q.question, options: q.options.map(text => ({ text })), is_anonymous: true, allows_multiple_answers: q.multi });
        D.polls = [{ id: m.poll.id, chat: c, msg: m.message_id, kind: q.kind, options: q.options, peps: q.peps || null, votes: q.options.map(() => 0), t: Date.now() }, ...(D.polls || [])].slice(0, 20);
        save();
      } catch (e) { status.error = e.message; }
    }
    return true;
  }
  function onPoll(p) {
    const rec = (D.polls || []).find(x => x.id === p.id);
    if (rec) { rec.votes = p.options.map(o => o.voter_count); save(); }
    const qz = (D.quizzes || []).find(x => x.id === p.id);
    if (qz) { qz.total = p.total_voter_count; save(); }
  }
  // Winnaar van de laatste spotlight-peiling (van de afgelopen 8 dagen), of null.
  function pollWinner() {
    const rec = (D.polls || []).find(x => x.kind === 'spot' && Date.now() - x.t < 8 * 864e5 && !x.used);
    if (!rec) return null;
    const max = Math.max(...rec.votes);
    if (max <= 0) return null;
    rec.used = true; save();
    tg('stopPoll', { chat_id: rec.chat, message_id: rec.msg }).catch(() => {});
    const i = rec.votes.indexOf(max);
    return rec.peps ? rec.peps[i] : rec.options[i];
  }

  // ---------- Quiz met ranglijst ----------
  async function postQuiz() {
    const chats = getSettings().telegram.chats || [];
    if (!chats.length) return false;
    const order = D.quizOrder && D.quizOrder.length ? D.quizOrder : QUIZ.map((_, i) => i).sort(() => Math.random() - 0.5);
    const idx = order.shift(); D.quizOrder = order;
    const q = QUIZ[idx];
    // Antwoorden husselen, zodat het goede antwoord niet altijd op dezelfde plek staat.
    const opts = q.o.map((text, i) => ({ text, ok: i === q.c })).sort(() => Math.random() - 0.5);
    for (const c of chats) {
      try {
        const m = await tg('sendPoll', { chat_id: c, question: '🧠 Quiz: ' + q.q, options: opts.map(o => ({ text: o.text })), type: 'quiz', is_anonymous: false,
          correct_option_id: opts.findIndex(o => o.ok), explanation: q.e.slice(0, 200), open_period: 0 });
        D.quizzes = [{ id: m.poll.id, chat: c, correct: opts.findIndex(o => o.ok), t: Date.now(), answers: 0 }, ...(D.quizzes || [])].slice(0, 30);
        save();
      } catch (e) { status.error = e.message; }
    }
    return true;
  }
  function onPollAnswer(a) {
    const qz = (D.quizzes || []).find(x => x.id === a.poll_id);
    if (!qz || !a.user || !a.option_ids || !a.option_ids.length) return;
    D.scores ||= {};
    const sc = (D.scores[a.user.id] ||= { name: '', pts: 0, played: 0 });
    sc.name = a.user.first_name || a.user.username || sc.name;
    sc.played++;
    if (a.option_ids[0] === qz.correct) sc.pts++;
    qz.answers = (qz.answers || 0) + 1;
    save();
  }
  function cmdTop() {
    const rows = Object.values(D.scores || {}).filter(x => x.played).sort((a, b) => b.pts - a.pts || a.played - b.played).slice(0, 10);
    if (!rows.length) return '🏆 Nog geen punten. Doe mee met de volgende quiz!';
    const medal = ['🥇', '🥈', '🥉'];
    return `🏆 <b>Ranglijst quiz</b>\n\n${rows.map((r, i) => `${medal[i] || (i + 1) + '.'} ${esc(r.name || 'Lid')}: <b>${r.pts}</b> punt${r.pts === 1 ? '' : 'en'} <i>(${r.played} gespeeld)</i>`).join('\n')}\n\nElke goede quizvraag = 1 punt.`;
  }

  // ---------- Veelgestelde vragen: automatisch antwoord ----------
  const QUESTION = /\?|^(hoe|wat|waar|wanneer|kan|kun|mag|is|zijn|hebben|heb|doen|doe|welke|wie|waarom|hoeveel|krijg|word|wordt|moet)\b/i;
  const faqCooldown = new Map();
  async function faq(m) {
    const f = st().faq || {};
    if (!f.enabled || !m.text || m.text.startsWith('/') || !m.from || m.from.is_bot) return false;
    const text = m.text.toLowerCase();
    if (m.chat.type !== 'private' && !QUESTION.test(text.trim())) return false;
    for (const [i, item] of (f.items || []).entries()) {
      const keys = String(item.keys || '').split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
      if (!keys.length || !item.answer || !keys.some(k => text.includes(k))) continue;
      const ck = `${m.chat.id}:${i}`;
      if (m.chat.type !== 'private' && Date.now() - (faqCooldown.get(ck) || 0) < 15 * 60e3) return false;
      faqCooldown.set(ck, Date.now());
      await tg('sendMessage', { chat_id: m.chat.id, text: `💡 ${esc(item.answer)}`, parse_mode: 'HTML', disable_web_page_preview: true, reply_to_message_id: m.message_id, allow_sending_without_reply: true });
      stat('faq');
      return true;
    }
    return false;
  }

  // ---------- Concurrentie-alarm (alleen voor jou) ----------
  // Eerlijk vergelijken: alleen losse vials met dezelfde peptide en dezelfde grootte (±15%).
  // Geen pakken van 100 capsules, injectiepennen, bundels of kits: die zijn per mg altijd goedkoper en zeggen niets.
  const NOT_VIAL = /injectiepen|\bpens?\b|caps|capsul|tablet|\bpill|bundle|bundel|\bkit\b|stack|nasal|neus|spray|cr[eè]me|serum|\boral|druppel|\d+\s*[x×]\s*\d|[x×]\s*\d+\s*(mg|mcg)/i;
  const vialMg = o => +(o.totalMg || o.mg) || 0;
  // Jouw korting op alles: zelf ingesteld (/mijnkorting 15), anders een lopende actie op de website (SITE_PROMO).
  function myDiscount() {
    const co = st().compete || {}, today = nl().day;
    if (+co.discount > 0 && (!co.until || co.until >= today)) return { pct: +co.discount, until: co.until || '', from: 'zelf' };
    const p = catalog.promo;
    if (p && p.percent > 0 && (!p.untilDate || p.untilDate >= today)) return { pct: +p.percent, until: p.untilDate || '', from: 'site' };
    return { pct: 0 };
  }
  // Live nacontrole: vlak voor een melding de productpagina van de concurrent opnieuw lezen.
  // Prijzen uit de prijsvolger kunnen dagen oud zijn; een prijs die op de site niet meer klopt telt niet mee.
  const LIVE_TTL = 6 * 3600e3, MAX_AGE = 48 * 3600e3;
  const liveKey = o => `${o.url}|${o.price}`;
  const liveOf = o => { const x = (D.live || {})[liveKey(o)]; return x && Date.now() - x.at < LIVE_TTL ? x : null; };
  const ago = t => { const m = Math.max(1, Math.round((Date.now() - t) / 60e3)); return m < 60 ? `${m} min geleden` : m < 48 * 60 ? `${Math.round(m / 60)} uur geleden` : `${Math.round(m / 1440)} dagen geleden`; };
  const num = v => { v = String(v).trim(); if (/,\d{1,2}$/.test(v)) v = v.replace(/\./g, '').replace(',', '.'); else v = v.replace(/,/g, ''); const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : null; };
  function pagePrices(html) {
    const out = [];
    const vm = html.match(/data-product_variations=["']([^"']+)["']/);
    if (vm) { try { for (const v of JSON.parse(vm[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'))) { const n = num(v.display_price); if (n) out.push(n); } } catch {} }
    for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi))
      for (const p of m[1].matchAll(/"(?:price|lowPrice|highPrice)"\s*:\s*"?([\d.,]+)/g)) { const n = num(p[1]); if (n) out.push(n); }
    for (const m of html.matchAll(/(?:product|og):price:amount["'][^>]*content=["']([\d.,]+)/gi)) { const n = num(m[1]); if (n) out.push(n); }
    if (out.length) return out;
    // Geen gestructureerde prijs: zichtbare eurobedragen op de pagina
    const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&euro;|&#8364;/g, '€').replace(/&nbsp;|&#160;/g, ' ');
    for (const m of text.matchAll(/€\s*([\d.]+(?:,\d{2})?)|([\d.]+,\d{2})\s*€/g)) { const n = num(m[1] || m[2]); if (n) out.push(n); }
    return out;
  }
  async function checkLive(o) {
    const at = Date.now();
    try {
      const r = await fetch(o.url, { headers: UA, signal: AbortSignal.timeout(15000) });
      if (!r.ok) return { at, status: 'unknown' };
      const prices = pagePrices(await r.text());
      if (!prices.length) return { at, status: 'unknown' };
      const ok = prices.some(p => Math.abs(p - o.price) <= Math.max(0.05, o.price * 0.02));
      const near = prices.slice().sort((a, b) => Math.abs(a - o.price) - Math.abs(b - o.price))[0];
      return { at, status: ok ? 'ok' : 'changed', now: near };
    } catch { return { at, status: 'unknown' }; }
  }
  // Controleert de goedkoopste concurrent per regel; valt er een af, dan komt de volgende aan de beurt.
  async function refreshLive() {
    D.live = D.live || {};
    for (const k of Object.keys(D.live)) if (Date.now() - D.live[k].at > 7 * 864e5) delete D.live[k];
    for (let round = 0; round < 4; round++) {
      const todo = competition().rows.map(r => r.best).filter(o => !liveOf(o)).slice(0, 15);
      if (!todo.length) break;
      for (let i = 0; i < todo.length; i += 4) {
        const res = await Promise.all(todo.slice(i, i + 4).map(checkLive));
        res.forEach((x, j) => { D.live[liveKey(todo[i + j])] = x; });
      }
      save();
    }
  }
  function competition() {
    const s = st();
    const { shop, list } = shopOffers();
    if (!shop) return { shop: null, rows: [] };
    const { shops, offers } = pwData(s.region || 'nl');
    const nameOf = id => (shops.find(x => x.id === id) || {}).name || id;
    const vial = o => o.peptide && o.perMg && o.price > 0 && o.inStock !== false && (!o.peptides || o.peptides.length === 1)
      && (o.count || 1) === 1 && vialMg(o) > 0 && !NOT_VIAL.test(`${o.name || ''} ${o.variant || ''} ${o.dose || ''}`);
    // Per peptide en grootte jouw goedkoopste aanbod
    const disc = myDiscount(), f = 1 - disc.pct / 100;
    const ours = new Map();
    for (const x of list.filter(vial)) {
      const o = disc.pct ? { ...x, price: x.price * f, priceBase: (x.priceBase ?? x.price) * f, perMg: x.perMg * f, before: x.priceBase ?? x.price } : x;
      const k = o.peptide + '|' + vialMg(o); if (!ours.has(k) || o.price < ours.get(k).price) ours.set(k, o);
    }
    const min = (s.compete?.minPct ?? 5) / 100;
    // Shops die je zelf hebt uitgesloten (/negeer shop.nl)
    const ignore = new Set((s.compete?.ignore || []).map(h => host(h)));
    const ignored = id => ignore.has(host((shops.find(x => x.id === id) || {}).url || ''));
    const byPep = new Map();
    const odd = [], gone = new Map();
    let old = 0;
    const scanOf = id => +((shops.find(x => x.id === id) || {}).lastScan) || 0;
    for (const me of ours.values()) {
      const mg = vialMg(me);
      const same0 = offers.filter(o => o.shopId !== shop.id && !ignored(o.shopId) && o.peptide === me.peptide && vial(o) && Math.abs(vialMg(o) - mg) <= mg * 0.15);
      // Te oude prijzen (prijsvolger > 48 uur niet bij die shop geweest) en prijzen die live niet meer kloppen tellen niet mee
      const same = same0.filter(o => {
        if (Date.now() - scanOf(o.shopId) > MAX_AGE) { if (o.perMg < me.perMg) old++; return false; }
        const lv = liveOf(o);
        if (lv && lv.status === 'changed') { if (o.perMg < me.perMg && !gone.has(o.url)) gone.set(o.url, { o, me, lv, shopName: nameOf(o.shopId) }); return false; }
        return true;
      });
      // Verdacht lage prijs (minder dan de helft van het midden van alle shops): waarschijnlijk verkeerd uitgelezen
      // (bijv. de prijs van een kleinere vial). Niet meetellen, wel apart noemen zodat je het zelf kunt nakijken.
      const all = [...same.map(o => o.perMg), me.perMg / (1 - (myDiscount().pct || 0) / 100)].sort((a, b) => a - b);
      const median = all[Math.floor(all.length / 2)];
      const fair = all.length >= 3 ? same.filter(o => { const bad = o.perMg < median * 0.5; if (bad) odd.push({ o, me, shopName: nameOf(o.shopId) }); return !bad; }) : same;
      const cheaper = fair.filter(o => o.perMg < me.perMg * (1 - min)).sort((a, b) => a.perMg - b.perMg);
      if (!cheaper.length) continue;
      const row = { pep: me.peptide, me, best: cheaper[0], shopName: nameOf(cheaper[0].shopId), n: new Set(cheaper.map(o => o.shopId)).size, gap: 1 - cheaper[0].perMg / me.perMg, scanned: scanOf(cheaper[0].shopId) };
      // Per peptide alleen de grootte met het grootste verschil
      if (!byPep.has(row.pep) || row.gap > byPep.get(row.pep).gap) byPep.set(row.pep, row);
    }
    const rows = [...byPep.values()].sort((a, b) => b.gap - a.gap);
    return { shop, rows, disc, odd, gone: [...gone.values()], old };
  }
  function competeText(all) {
    const { shop, rows, disc, odd, gone, old } = competition();
    if (!shop) return 'De prijzen van je shop zijn nog niet bekend.';
    const until = disc.until ? ' t/m ' + new Date(disc.until + 'T12:00:00').toLocaleDateString('nl-NL', { day: 'numeric', month: 'long' }) : '';
    const dl = disc.pct ? `\n🏷️ <i>Met jouw korting van ${disc.pct}%${until} (${disc.from === 'site' ? 'actie op de website' : 'ingesteld met /mijnkorting'}): jouw prijzen ná korting.</i>` : `\n<i>Zonder korting. Heb je nu korting op alles? Stuur /mijnkorting 15</i>`;
    const goneTxt = gone.length ? `\n\n🔁 <b>Niet meer actueel</b> <i>(live gecheckt: de prijs op de site is veranderd, telt niet mee)</i>:\n` + gone.slice(0, 6).map(x => `• ${esc(labelOf(x.me))} ${esc(vialMg(x.me) + ' mg')}: <a href="${esc(x.o.url)}">${esc(x.shopName)}</a> <s>${esc(price(x.o))}</s> → nu ${esc(money(x.lv.now, cur()))}`).join('\n') : '';
    const oldTxt = old ? `\n\n🕒 <i>${old} prijs${old > 1 ? 'zen' : ''} van shops die al meer dan 48 uur niet zijn gecheckt, telt niet mee.</i>` : '';
    const when = r => { const lv = liveOf(r.best); return lv && lv.status === 'ok' ? ` <i>✅ live gecheckt ${esc(ago(lv.at))}</i>` : r.scanned ? ` <i>🕒 prijs van ${esc(ago(r.scanned))}${lv ? ', live niet te controleren' : ''}</i>` : ''; };
    if (!rows.length) return `✅ <b>Concurrentie</b>\n\nGeen enkele andere shop in de prijsvolger is goedkoper voor dezelfde vial dan ${esc(host(shop.url))}. 💪${dl}${goneTxt}${oldTxt}`;
    const show = all ? rows : rows.slice(0, 12);
    const size = o => (o.dose && !/[x×]/.test(o.dose) ? o.dose : vialMg(o) + ' mg');
    return `🕵️ <b>Concurrentie: hier zijn anderen goedkoper</b>\n<i>Dezelfde losse vial (zelfde grootte) bij een andere shop. Pakken, capsules, pennen en bundels tellen niet mee.</i>${dl}\n\n` +
      show.map(r => `• <b>${esc(labelOf(r.me))} ${esc(size(r.me))}</b>: jij ${r.me.before ? `<s>${esc(money(r.me.before, cur()))}</s> ` : ''}${esc(price(r.me))} · <a href="${esc(r.best.url)}">${esc(r.shopName)}</a> ${esc(price(r.best))}${vialMg(r.best) !== vialMg(r.me) ? ` (${esc(size(r.best))})` : ''} <b>−${Math.round(r.gap * 100)}%</b>${r.n > 1 ? ` · nog ${r.n - 1} shop${r.n > 2 ? 's' : ''} goedkoper` : ''}${when(r)}`).join('\n') +
      (rows.length > show.length ? `\n\n…en nog ${rows.length - show.length}. Alles: /concurrentie` : '') +
      (odd.length ? `\n\n⚠️ <b>Niet meegeteld, verdacht laag</b> <i>(minder dan de helft van wat de andere shops vragen, waarschijnlijk verkeerd uitgelezen):</i>\n` + odd.slice(0, 6).map(x => `• ${esc(labelOf(x.me))} ${esc(vialMg(x.me) + ' mg')}: <a href="${esc(x.o.url)}">${esc(x.shopName)}</a> ${esc(price(x.o))}`).join('\n') : '') +
      goneTxt + oldTxt +
      ((st().compete?.ignore || []).length ? `\n\n🙈 Genegeerd: ${esc(st().compete.ignore.join(', '))}` : '') +
      '\n\n<i>Klopt een shop niet? Stuur /negeer shopnaam.nl. Alleen voor jou zichtbaar.</i>';
  }

  // ---------- Wat leden willen (wekelijks, alleen voor jou) ----------
  function wishesText() {
    const days = Object.keys(D.stats).sort().slice(-7);
    const asked = {}, missed = {};
    let q = 0;
    for (const d of days) {
      const s = D.stats[d] || {};
      q += s.questions || 0;
      for (const [k, v] of Object.entries(s.peptides || {})) asked[k] = (asked[k] || 0) + v;
      for (const [k, v] of Object.entries(s.misses || {})) missed[k] = (missed[k] || 0) + v;
    }
    const top = Object.entries(asked).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const miss = Object.entries(missed).sort((a, b) => b[1] - a[1]).slice(0, 10);
    return `🛒 <b>Wat leden willen (afgelopen 7 dagen)</b>\n\n💬 ${q} vragen aan de bot\n\n` +
      (top.length ? `🔥 <b>Meest gevraagd</b>\n${top.map(([k, v]) => `• ${esc(k)} (${v}×)`).join('\n')}\n\n` : '') +
      (miss.length ? `❓ <b>Gevraagd maar niet in je shop</b>\n${miss.map(([k, v]) => `• ${esc(k)} (${v}×)`).join('\n')}\n<i>Misschien iets voor je assortiment?</i>` : '✅ Alles wat gevraagd werd, heb je in je shop.');
  }

  // ---------- Automatische meldingen: nieuw product, weer op voorraad, acties ----------
  const stripDose = n => String(n || '').replace(/\s*\d+(?:[.,+]\d+)*\s?(mg|mcg|ml|iu)\b.*$/i, '').trim();
  // Bericht in de groep (met plaatje) en een X-versie voor jou.
  async function announce(kind, html, plain, cardData, offer, photo) {
    const item = { text: forX(plain, plain), card: { kind, offer, photo, data: cardData } };
    const img = adOk(kind) ? await png(item) : false;
    for (const c of img === false ? [] : getSettings().telegram.chats || []) {
      try {
        if (img && html.length <= 1024) await sendPhoto(c, img, html);
        else { if (img) await sendPhoto(c, img); await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML', disable_web_page_preview: true }); }
      } catch (e) { status.error = e.message; }
    }
    if ((st().xdrafts || {}).enabled) await sendXDraft(kind, item).catch(() => {});
  }
  async function checkAnnouncements() {
    const { shop, list } = shopOffers();
    if (!shop) return;
    const { changes } = pwData(st().region || 'nl');
    if (!D.annSeen) { D.annSeen = (changes && changes[0] && changes[0].t) || Date.now(); save(); return; } // eerste keer: alleen wat er vanaf nu gebeurt
    const fresh = (changes || []).filter(c => c.shopId === shop.id && c.t > D.annSeen && (c.isNew || c.restock));
    if (changes && changes[0] && changes[0].t > D.annSeen) { D.annSeen = changes[0].t; save(); }
    if (!fresh.length) return;
    // Per product (naam) bundelen: "Big R 30 mg en 60 mg weer op voorraad" in één bericht
    for (const kind of ['new', 'restock']) {
      const group = new Map();
      for (const c of fresh.filter(c => kind === 'new' ? c.isNew : c.restock)) {
        const n = stripDose(c.name) || c.name;
        if (!group.has(n)) group.set(n, []);
        group.get(n).push(c);
      }
      for (const [n, cs] of [...group].slice(0, 4)) {
        const offers = cs.map(c => list.find(o => o.key === c.key) || list.find(o => o.url === c.url)).filter(Boolean);
        const o = offers[0];
        const label = o ? labelOf(o).replace(/\s+\d+(?:[.,+]\d+)*\s?(mg|mcg|ml)\b.*$/i, '') : n;
        const rows = (offers.length ? offers : cs).map(x => `• ${esc(x.dose || x.variant || '')}${x.dose || x.variant ? ': ' : ''}<b>${esc(money(x.priceBase ?? x.price ?? x.new, x.currency || cur()))}</b>${x.perMg ? ` (${money(x.perMg, cur())}/mg)` : ''}`).join('\n');
        const info = findInfo(o ? o.peptide || n : n);
        const url = (o || cs[0]).url;
        const head = kind === 'new' ? `🆕 <b>Nieuw bij ${esc(host(shop.url))}: ${esc(label)}</b>` : `🎉 <b>Weer op voorraad bij ${esc(host(shop.url))}: ${esc(label)}</b>`;
        const html = `${head}\n\n${rows}\n\n👉 <a href="${esc(url)}">Bekijk ${esc(label)}</a>${info ? `\n📚 Meer weten? <code>/info ${esc(info.keys[0])}</code>` : ''}`;
        const plain = `${kind === 'new' ? '🆕 Nieuw bij' : '🎉 Weer op voorraad bij'} ${host(shop.url)}: ${label}\n\n${(offers.length ? offers : cs).map(x => `• ${x.dose || x.variant || ''} ${money(x.priceBase ?? x.price ?? x.new, x.currency || cur())}`.trim()).join('\n')}\n\n👉 ${url}`;
        const cheapest = o ? offers.reduce((a, b) => ((b.priceBase ?? b.price) < (a.priceBase ?? a.price) ? b : a)) : null;
        await announce(kind, html, plain, { title: stripDose(o ? o.name : n) || n, subtitle: [o && o.peptide && !norm(n).includes(norm(o.peptide)) ? o.peptide : '', offers.map(x => x.dose).filter(Boolean).join(', ')].filter(Boolean).join(' · '),
          from: offers.length > 1 ? 'Vanaf' : 'Nu voor', price: cheapest ? price(cheapest) : '', perMg: cheapest && cheapest.perMg ? `${money(cheapest.perMg, cur())} per mg` : '', footer: host(shop.url) }, o);
        stat(kind === 'new' ? 'announcedNew' : 'announcedRestock');
      }
    }
  }
  // Acties op de website (zoals "Black Friday: 20% korting"): aankondigen bij de start, en een herinnering op de laatste dag.
  async function checkPromo() {
    const { shop } = shopOffers();
    if (!shop) return;
    catalog.t = 0; // vers ophalen
    const cat = await shopCatalog(shop);
    const p = cat.promo;
    if (!p || !p.id) return;
    const today = nl().day;
    if (p.untilDate && p.untilDate < today) return; // al voorbij
    D.promos ||= {};
    const rec = D.promos[p.id] || {};
    const last = p.untilDate === today;
    const kindOfMsg = !rec.announced ? (last ? 'last' : 'start') : (last && !rec.lastDay ? 'last' : '');
    if (!kindOfMsg) return;
    const until = p.untilDate ? new Date(p.untilDate + 'T12:00:00').toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
    const name = String(p.label || '').split('·')[0].trim() || 'Actie';
    const headTxt = kindOfMsg === 'last' ? `⏰ Laatste dag: ${p.percent}% korting` : `🏷️ ${p.percent}% korting bij ${host(shop.url)}`;
    const html = `<b>${esc(headTxt)}</b>\n\n${esc(p.banner || p.label || '')}${until ? `\n📅 Geldig t/m ${esc(until)}` : ''}\n\n👉 <a href="${esc(shop.url)}">Naar ${esc(host(shop.url))}</a>\n💰 Alle prijzen: /deals`;
    const plain = `${headTxt}\n\n${p.banner || p.label || ''}${until ? `\n📅 Geldig t/m ${until}` : ''}\n\n👉 ${shop.url}`;
    await announce('promo', html, plain, { title: kindOfMsg === 'last' ? 'Laatste dag!' : name, subtitle: [name !== 'Actie' && kindOfMsg === 'last' ? name : '', until ? 't/m ' + until : ''].filter(Boolean).join(' · '),
      from: 'Korting op alles', price: `${p.percent}%`, footer: host(shop.url) }, null, cat.hero || cat.og || '');
    D.promos[p.id] = { ...rec, announced: true, lastDay: rec.lastDay || kindOfMsg === 'last', t: Date.now() }; save();
  }

  // ---------- Waakhond en back-up (alleen voor jou) ----------
  async function watchdog() {
    const s = st();
    if (!s.adminId) return;
    const problems = [];
    const { shop, list } = shopOffers();
    if (!shop) problems.push(['noshop', `${s.shop} staat niet in de prijsvolger, dus de bot heeft geen prijzen.`]);
    else if (shop.lastScan && Date.now() - shop.lastScan > 26 * 3600e3) problems.push(['stale', `De prijzen van ${host(shop.url)} zijn al ${Math.round((Date.now() - shop.lastScan) / 3600e3)} uur niet bijgewerkt. Draait de prijsvolger? Staat automatisch bijwerken aan?`]);
    else if (shop.lastError) problems.push(['scanerr', `De laatste prijscheck van ${host(shop.url)} mislukte: ${shop.lastError}`]);
    if (shop && !list.length) problems.push(['noprices', `De prijsvolger vond geen prijzen bij ${host(shop.url)}.`]);
    if (/^Kan /.test(status.error)) problems.push(['rights', status.error]);
    if (/^AI: .*sleutel/i.test(status.error)) problems.push(['aikey', status.error.replace(/^AI: /, 'AI-chat: ')]);
    D.alerted ||= {};
    const day = nl().day;
    for (const [k, msg] of problems) {
      if (D.alerted[k] === day) continue; // per probleem hooguit één melding per dag
      D.alerted[k] = day; save();
      await tg('sendMessage', { chat_id: s.adminId, text: `🐕 <b>Waakhond</b>\n\n⚠️ ${esc(msg)}`, parse_mode: 'HTML' }).catch(() => {});
    }
  }
  async function sendBackup() {
    const s = st();
    if (!s.adminId || !makeBackup) return false;
    const buf = makeBackup();
    const fd = new FormData();
    fd.append('chat_id', String(s.adminId));
    fd.append('document', new Blob([buf], { type: 'application/json' }), `ghost-backup-${nl().day}.json`);
    fd.append('caption', '💾 Nachtelijke back-up van Ghost. Terugzetten: Poster → 🔗 Koppelen → 📦 Back-up terugzetten.\n⚠️ Bevat je sleutels: stuur dit bestand aan niemand door.');
    fd.append('disable_notification', 'true');
    await tg('sendDocument', fd, 120000);
    return true;
  }

  // ---------- Uitnodigingswedstrijd ----------
  // Elk lid een eigen uitnodigingslink; wie via die link lid wordt (en op "ik ben geen bot" tikt) levert een punt op.
  // Wie binnen 3 dagen weer vertrekt, telt niet mee. Per maand een winnaar.
  const month = () => nl().day.slice(0, 7);
  const monthName = m => new Date(m + '-15T12:00:00').toLocaleDateString('nl-NL', { month: 'long', year: 'numeric' });
  function inv() { D.inv ||= { links: {}, joins: [], pending: {} }; return D.inv; }
  // De maand waarvoor de wedstrijd nu telt. Start de wedstrijd in de laatste dagen van een maand,
  // dan telt alles meteen voor de volgende maand (geen wedstrijd van één dag).
  const nextMonth = m => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
  function contestMonth() { const m = month(); return inv().startMonth && inv().startMonth > m ? inv().startMonth : m; }
  async function myInviteLink(u) {
    const I = inv();
    const chat = (getSettings().telegram.chats || [])[0];
    if (!chat) throw new Error('Er is nog geen groep gekoppeld.');
    // Bestaande link blijven gebruiken, ook als de groep een andere @naam kreeg (de link hoort bij de groep zelf).
    if (I.links[u.id] && I.links[u.id].link) return I.links[u.id].link;
    const r = await tg('createChatInviteLink', { chat_id: chat, name: `${String(u.first_name || u.username || 'lid').slice(0, 20)} · ${u.id}`.slice(0, 32) });
    I.links[u.id] = { link: r.invite_link, chat, name: u.first_name || u.username || '', t: Date.now() };
    save();
    return r.invite_link;
  }
  // Telling: alleen bevestigde, niet (binnen 3 dagen) vertrokken leden.
  function counts(m) {
    const c = {};
    for (const j of inv().joins) if ((!m || j.m === m) && !j.left) c[j.by] = (c[j.by] || 0) + 1;
    return Object.entries(c).map(([id, n]) => ({ id: +id, n, name: (inv().links[id] || {}).name || (D.users[id] || {}).name || 'Lid' })).sort((a, b) => b.n - a.n);
  }
  function standings(m = contestMonth(), max = 10) {
    const rows = counts(m).slice(0, max);
    const medal = ['🥇', '🥈', '🥉'];
    return rows.length ? rows.map((r, i) => `${medal[i] || (i + 1) + '.'} ${esc(r.name)}: <b>${r.n}</b> ${r.n === 1 ? 'nieuw lid' : 'nieuwe leden'}`).join('\n') : '<i>Nog niemand. Wees de eerste!</i>';
  }
  // Prijzen voor plek 1, 2 en 3 en het minimum aantal nieuwe leden om mee te dingen.
  const prizes = () => { const v = st().invite || {}; return (v.prizes && v.prizes.some(Boolean)) ? v.prizes : (v.prize ? [v.prize] : []); };
  const minJoins = () => Math.max(1, +((st().invite || {}).min) || 1);
  const MEDAL = ['🥇', '🥈', '🥉'];
  const prizeText = () => {
    const p = prizes().map((x, i) => x ? `${MEDAL[i]} ${esc(x)}` : '').filter(Boolean);
    return p.length ? `\n🎁 Prijzen: <b>${p.join(' · ')}</b>${minJoins() > 1 ? ` <i>(min. ${minJoins()} nieuwe leden)</i>` : ''}` : '';
  };
  async function cmdInvite(u, priv) {
    const s = st();
    if ((s.invite || {}).enabled === false) return 'De uitnodigingswedstrijd staat uit.';
    let link;
    try { link = await myInviteLink(u); }
    catch (e) { status.error = 'Kan geen uitnodigingslinks maken: geef de bot het recht "Gebruikers uitnodigen via link".'; return '⚠️ Ik kan nu geen link maken. De beheerder moet mij het recht "Gebruikers uitnodigen via link" geven.'; }
    const mine = (counts(contestMonth()).find(r => r.id === u.id) || {}).n || 0;
    return `🎟️ <b>Jouw persoonlijke uitnodigingslink</b>\n${esc(link)}\n\nDeel hem met vrienden. Elk nieuw lid dat via jouw link binnenkomt, telt voor jou.\n\n📊 Jij deze maand: <b>${mine}</b>${prizeText()}\n\n🏆 <b>Ranglijst ${esc(monthName(contestMonth()))}</b>\n${standings(contestMonth(), 5)}` +
      (priv ? '' : '\n\n<i>Tip: stuur mij privé /uitnodigen, dan blijft je link netjes bij jou.</i>');
  }
  // Iemand komt binnen via een link (update "chat_member"): onthouden van wie de link was.
  function onChatMember(cm) {
    const I = inv();
    const was = cm.old_chat_member && cm.old_chat_member.status, now = cm.new_chat_member && cm.new_chat_member.status, user = cm.new_chat_member && cm.new_chat_member.user;
    if (!user || user.is_bot) return;
    const joined = ['left', 'kicked'].includes(was) && ['member', 'restricted'].includes(now);
    const left = ['member', 'restricted'].includes(was) && ['left', 'kicked'].includes(now);
    if (joined && cm.invite_link) {
      const owner = Object.entries(I.links).find(([, v]) => v.link === cm.invite_link.invite_link);
      if (owner && +owner[0] !== user.id && !I.joins.some(j => j.user === user.id)) {
        I.pending[user.id] = { by: +owner[0], t: Date.now() };
        if (!((st().captcha || {}).enabled)) creditInvite(user.id); // geen knop: meteen tellen
        save();
      }
    }
    if (left) {
      delete I.pending[user.id];
      // Binnen 3 dagen weer weg: telt niet mee
      const j = I.joins.find(x => x.user === user.id && !x.left);
      if (j && Date.now() - j.t < 3 * 864e5) { j.left = true; save(); }
    }
  }
  function creditInvite(userId) {
    const I = inv();
    const p = I.pending[userId];
    if (!p) return;
    delete I.pending[userId];
    if (I.joins.some(j => j.user === userId)) return;
    I.joins.push({ by: p.by, user: userId, t: Date.now(), m: contestMonth() });
    I.joins = I.joins.slice(-5000);
    stat('invited'); save();
  }
  // Aankondiging van de wedstrijd: met plaatje, knop naar je eigen link (privéchat met de bot) en vastgepind.
  async function postInviteAnnouncement() {
    const chats = getSettings().telegram.chats || [];
    if (!chats.length) throw new Error('Er is nog geen groep gekoppeld.');
    const P = prizes(), min = minJoins();
    // In de laatste dagen van de maand gestart: de wedstrijd geldt voor de volgende maand.
    if (!inv().startMonth) { inv().startMonth = +nl().day.slice(8) >= 26 ? nextMonth(month()) : month(); save(); }
    const cm = contestMonth();
    const { shop } = shopOffers();
    const cat = shop ? await shopCatalog(shop) : {};
    const html = `🎟️ <b>Nieuw: de uitnodigingswedstrijd!</b>\n\nNodig vrienden uit voor de groep en win mooie prijzen. Wie ${cm === month() ? 'deze maand' : 'in ' + esc(monthName(cm).split(' ')[0])} de meeste nieuwe leden binnenhaalt${min > 1 ? ` (minimaal ${min})` : ''}, wint:${cm !== month() ? '\n<i>(Wie je vanaf nu uitnodigt, telt al mee.)</i>' : ''}\n\n` +
      P.map((x, i) => x ? `${MEDAL[i]} ${esc(x)}` : '').filter(Boolean).join('\n') +
      `\n\n<b>Zo doe je mee:</b>\n1️⃣ Tik op de knop hieronder of typ /uitnodigen\n2️⃣ Deel je eigen link met vrienden\n3️⃣ Elk nieuw lid via jouw link = 1 punt\n\n🏆 Elke zondag de tussenstand, op de 1e van de maand de winnaars.${shop ? `\n\n🛒 Prijzen bij ${esc(host(shop.url))}` : ''}\n\nSucces! 🍀`;
    const markup = status.username ? { inline_keyboard: [[{ text: '🎟️ Mijn uitnodigingslink', url: `https://t.me/${status.username}?start=uitnodigen` }]] } : null;
    const item = { card: { kind: 'invite', photo: cat.hero || cat.og || '', data: { title: 'Nodig uit & win', subtitle: `Uitnodigingswedstrijd · ${monthName(cm)}`, from: '1e prijs: vial t.w.v.', price: '€55', footer: groupLink() || (shop ? host(shop.url) : ''), usps: ['Typ /uitnodigen', 'Deel je link', 'Win elke maand'] } } };
    const img = await png(item);
    for (const c of chats) {
      let m;
      if (img && html.length <= 1024) m = await sendPhoto(c, img, html, markup);
      else { if (img) await sendPhoto(c, img); m = await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML', disable_web_page_preview: true, ...(markup ? { reply_markup: markup } : {}) }); }
      if (m && m.message_id) await tg('pinChatMessage', { chat_id: c, message_id: m.message_id, disable_notification: false }).catch(() => {});
    }
    D.inviteAnnounced = Date.now(); save();
    return true;
  }
  async function postStandings() {
    const html = `🏆 <b>Uitnodigingswedstrijd: tussenstand ${esc(monthName(contestMonth()))}</b>\n\n${standings(contestMonth(), 10)}${prizeText()}\n\n🎟️ Doe mee: typ /uitnodigen voor je eigen link en nodig vrienden uit!`;
    for (const c of getSettings().telegram.chats || []) await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML', disable_web_page_preview: true }).catch(e => { status.error = e.message; });
  }
  async function announceWinner() {
    const prev = new Date(Date.now() - 20 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Europe/Amsterdam' }).slice(0, 7);
    const rows = counts(prev);
    if (!rows.length) return;
    // Alleen wie het minimum haalt, kan winnen. Plek 1, 2 en 3 krijgen elk hun eigen prijs.
    const P = prizes();
    const winners = rows.filter(r => r.n >= minJoins()).slice(0, Math.max(1, P.filter(Boolean).length || 1));
    const who = r => `<a href="tg://user?id=${r.id}">${esc(r.name)}</a>`;
    let html;
    if (!winners.length) {
      html = `🏆 <b>Uitnodigingswedstrijd ${esc(monthName(prev))}</b>\n\nDeze keer haalde niemand het minimum van ${minJoins()} nieuwe leden, dus er is geen winnaar.\n\n${standings(prev, 5)}\n\nNieuwe maand, nieuwe kans: typ /uitnodigen 🎟️${prizeText()}`;
    } else {
      html = `🎉 <b>Winnaars uitnodigingswedstrijd ${esc(monthName(prev))}</b>\n\n` +
        winners.map((r, i) => `${MEDAL[i]} ${who(r)}: <b>${r.n}</b> nieuwe leden${P[i] ? ` → ${esc(P[i])}` : ''}`).join('\n') +
        `\n\nGefeliciteerd en bedankt! 🙌 De winnaars krijgen een privébericht.\n\nNieuwe maand, nieuwe kans: typ /uitnodigen 🎟️`;
    }
    for (const c of getSettings().telegram.chats || []) await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML' }).catch(() => {});
    const s = st();
    if (s.adminId) await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', text: winners.length
      ? `🏆 <b>Winnaars ${esc(monthName(prev))}</b>\n\n${winners.map((r, i) => `${MEDAL[i]} ${who(r)} (${r.n} nieuwe leden)${P[i] ? `: ${esc(P[i])}` : ''}`).join('\n')}\n\nTik op een naam om de winnaar een privébericht te sturen en de prijs te regelen.`
      : `🏆 Uitnodigingswedstrijd ${esc(monthName(prev))}: niemand haalde het minimum van ${minJoins()}, dus geen prijzen.` }).catch(() => {});
  }

  // ---------- AI-chat (Gemini) ----------
  const ai = createAI({ getKey: () => (st().ai || {}).key || '', getModel: () => (st().ai || {}).model || '' });
  const chats = new Map(); // gespreksgeheugen per persoon per chat (laatste berichten, 30 min)
  const aiUse = { day: '', total: 0, users: {} };
  function aiSystem() {
    const s = st();
    const { shop, list } = shopOffers();
    const sh = shop ? host(shop.url) : s.shop;
    const single = list.filter(o => o.peptide && (!o.peptides || o.peptides.length === 1)).sort((a, b) => labelOf(a).localeCompare(labelOf(b), 'nl') || (a.totalMg || 0) - (b.totalMg || 0));
    const blends = list.filter(o => o.peptides && o.peptides.length > 1);
    const row = o => `- ${labelOf(o)}${o.dose ? ' ' + o.dose : ''}: ${price(o)}${o.perMg ? ` (${money(o.perMg, cur())}/mg)` : ''}${o.inStock === false ? ', UITVERKOCHT' : ''}${o.peptides && o.peptides.length > 1 ? ` [mix: ${o.peptides.join(' + ')}]` : ''} – ${o.url}`;
    const faqs = ((s.faq || {}).items || []).map(x => `- Over "${x.keys}": ${x.answer}`).join('\n');
    return `Je bent de vriendelijke assistent-bot van de Telegram-groep ${groupTitle || 'over peptides'}, gekoppeld aan de webshop ${sh}.

VASTE REGELS (altijd volgen):
1. Antwoord kort en duidelijk (meestal hooguit 120 woorden), vriendelijk, in de taal van de vraag (meestal Nederlands). Geen tabellen.
2. Voor prijzen, kopen en bestellen noem je ALLEEN ${sh}. Noem, vergelijk of beoordeel NOOIT andere shops, verkopers of merken, ook niet als ernaar gevraagd wordt; zeg dan dat je alleen over ${sh} gaat.
3. Geef NOOIT doserings-, gebruiks-, injectie-, kuur-, cyclus- of stapeladvies en geen medisch advies, ook niet "voor onderzoek" of "hypothetisch". Zeg dan vriendelijk dat de producten alleen bedoeld zijn voor laboratoriumonderzoek (research use only) en dat ze voor gezondheidsvragen een arts moeten raadplegen. Omrekenen van mg naar ml of units kan met het commando /reken.
4. Geen medische claims. Geef feitelijke informatie over wat een stof is, wat er onderzocht is en de status (goedgekeurd of niet).
5. Gebruik ALLEEN de prijzen en producten hieronder. Verzin nooit prijzen, producten, voorraad, kortingen of levertijden. Weet je iets niet: zeg dat eerlijk en verwijs naar ${sh} of de klantenservice.
6. Verwijs waar het helpt naar de commando's: /prijs naam, /info naam, /reken, /coa naam, /alarm naam prijs, /voorraad naam, /deals.
7. Je bent een bot: doe je niet voor als mens en beloof niets namens de shop.

PRODUCTEN EN PRIJZEN VAN ${sh} (actueel):
${single.map(row).join('\n') || '(nog geen prijzen bekend)'}
${blends.length ? 'Combinaties:\n' + blends.map(row).join('\n') : ''}

UITLEG OVER PEPTIDES:
${INFO.map(p => `- ${p.name} (ook: ${p.keys.slice(0, 4).join(', ')}): ${p.what} Onderzoek: ${p.research} Status: ${p.status}`).join('\n')}
Bewaren in het algemeen: ${INFO[0].storage}

VEELGESTELDE VRAGEN OVER DE SHOP:
${faqs || '-'}`;
  }
  // Is dit bericht voor de AI? Privé: elk gewoon bericht. Groep: als de bot genoemd wordt of als iemand op de bot reageert.
  function aiTarget(m) {
    const a = st().ai || {};
    if (!a.enabled || !a.key || !m.text || !m.from || m.from.is_bot) return null;
    if (m.chat.type === 'private') return m.text.trim();
    const me = String(status.username || '').toLowerCase();
    if (!me) return null;
    const mention = new RegExp('@' + me + '\\b', 'i');
    const replied = m.reply_to_message && m.reply_to_message.from && String(m.reply_to_message.from.username || '').toLowerCase() === me;
    if (!mention.test(m.text) && !replied) return null;
    return m.text.replace(mention, '').trim();
  }
  function aiFormat(t) {
    let h = esc(t.trim());
    h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|\n)\s*[*-]\s+/g, '$1• ').replace(/(^|\n)#{1,6}\s*(.+)/g, '$1<b>$2</b>').replace(/(?<![*\w])\*(?!\s)([^*\n]+?)\*(?!\w)/g, '<i>$1</i>');
    return h.length > 3900 ? h.slice(0, 3900) + '…' : h;
  }
  // Vragen van dezelfde persoon op volgorde afhandelen (niet overslaan als ze snel achter elkaar komen).
  const aiQueue = new Map();
  function aiChat(m, question) {
    const k = `${m.chat.id}:${m.from.id}`;
    const p = (aiQueue.get(k) || Promise.resolve()).then(() => aiChatNow(m, question)).catch(() => {});
    aiQueue.set(k, p);
    p.then(() => { if (aiQueue.get(k) === p) aiQueue.delete(k); });
    return p;
  }
  async function aiChatNow(m, question) {
    const a = st().ai || {}, from = m.from, day = nl().day;
    if (aiUse.day !== day) { aiUse.day = day; aiUse.total = 0; aiUse.users = {}; }
    const reply = text => tg('sendMessage', { chat_id: m.chat.id, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_to_message_id: m.message_id, allow_sending_without_reply: true });
    if (!question) return reply('Stel je vraag maar! 🙂');
    const u = (aiUse.users[from.id] ||= { n: 0, last: 0 });
    if (u.n >= (a.perUser || 30) || aiUse.total >= (a.daily || 400)) return reply('Ik heb vandaag al heel veel vragen beantwoord. Probeer het morgen weer, of gebruik /prijs, /info en /help. 🙂');
    u.last = Date.now(); u.n++; aiUse.total++;
    // "is aan het typen…" laten staan zolang de AI bezig is (Telegram toont het telkens 5 seconden)
    const typing = () => tg('sendChatAction', { chat_id: m.chat.id, action: 'typing' }).catch(() => {});
    typing(); const typer = setInterval(typing, 4500);
    await groupName();
    const key = `${m.chat.id}:${from.id}`;
    const hist = (chats.get(key) || { t: 0, h: [] });
    if (Date.now() - hist.t > 30 * 60e3) hist.h = [];
    hist.h.push({ role: 'user', text: question.slice(0, 1500) });
    try {
      const out = await ai.ask(aiSystem(), hist.h.slice(-8));
      if (!out) { clearInterval(typer); hist.h.pop(); return reply('Daar kan ik je helaas niet mee helpen. Producten zijn alleen voor onderzoek (research use only); voor gezondheidsvragen kun je het best een arts raadplegen.'); }
      hist.h.push({ role: 'model', text: out });
      hist.t = Date.now(); chats.set(key, hist);
      if (chats.size > 500) chats.delete(chats.keys().next().value);
      stat('ai');
      clearInterval(typer);
      await reply(aiFormat(out));
    } catch (e) {
      clearInterval(typer);
      hist.h.pop();
      status.error = 'AI: ' + e.message;
      await reply('😕 ' + esc(e.message) + '\n\nIntussen werken /prijs, /info en /help gewoon.');
    }
  }

  // ---------- Overzicht voor jou ----------
  function statsText(day = nl().day) {
    const s = D.stats[day] || { peptides: {} };
    const top = Object.entries(s.peptides || {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const pend = Object.keys(D.pending).length;
    return `📊 <b>Overzicht ${esc(day.split('-').reverse().join('-'))}</b>\n\n` +
      `👋 Nieuwe leden: <b>${s.joins || 0}</b>${s.verified ? ` (✅ ${s.verified} bevestigd)` : ''}${s.kicked ? ` · 🚪 ${s.kicked} verwijderd (niet op de knop getikt)` : ''}\n` +
      `💬 Vragen aan de bot: <b>${s.questions || 0}</b>\n` +
      `🔔 Nieuwe alarmen: <b>${s.alarms || 0}</b> · actief: ${D.alarms.length}\n` +
      `🛡️ Spam verwijderd: <b>${s.spam || 0}</b>${s.muted ? ` · 🔇 ${s.muted} gedempt` : ''}\n` +
      (pend ? `⏳ Wachten nog op de knop: ${pend}\n` : '') +
      (top.length ? `\n🔥 <b>Meest gevraagd</b>\n${top.map(([p, n]) => `• ${esc(p)} (${n}×)`).join('\n')}` : '');
  }

  const help = () => {
    const s = st();
    return `👋 <b>Dit kan ik</b>\n\n` +
      `💰 /deals – prijzen per peptide\n💰 /prijs bpc – prijs van één peptide\n🧪 /peptides – alle peptides\n` +
      `📚 /info bpc – uitleg over een peptide\n🧮 /reken 10mg 2ml 250mcg – rekenhulp\n🔬 /coa bpc – labrapport (COA)\n` +
      (s.alarms?.enabled !== false ? `🔔 /alarm bpc 8 – bericht als de prijs zakt\n📦 /voorraad reta – bericht als het weer op voorraad is\n📋 /mijnalarmen · /alarmuit\n` : '') +
      ((s.ai || {}).enabled && (s.ai || {}).key ? `🤖 /vraag … – stel me een vraag in gewone taal (of noem @${esc(status.username || 'bot')})\n` : '') +
      ((s.invite || {}).enabled !== false ? `🎟️ /uitnodigen – jouw eigen link, nodig vrienden uit en win\n` : '') +
      (welcomeGiftOn() ? `🎁 /welkom – je welkomstcadeau (privé)\n` : '') + `🎁 /korting – kortingscode\n📜 /regels – groepsregels\n🏆 /top – ranglijst van de quiz\n\nPrijzen van ${esc(s.shop)}.\n👮 Beheerders: /adminhelp`;
  };

  // ================= Extra's: prijzen (gratis BAC-water), adventskalender, mijlpalen, welkomstcadeau, flash deal, prijslancering, weekstart =================

  // ---------- Prijzen ophalen: persoonlijke code, alleen te zien voor de winnaar ----------
  // De winnaar tikt op een knop (t.me/bot?start=prijs_…), de bot checkt in de privéchat of het echt de winnaar is en geeft de code.
  // Jij ziet alle codes met /winnaars en zet ze op gebruikt met /gebruikt CODE.
  // Een prijs is maar een paar dagen geldig (standaard 3), zodat winnaars snel bestellen. Een dag van tevoren een herinnering.
  const prizeDays = () => Math.min(60, Math.max(1, +(st().prize?.days) || 3));
  const expired = p => !p.used && p.until && Date.now() > p.until;
  const untilTxt = p => p.until ? new Date(p.until).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  const giftText = () => (st().prize?.text || 'gratis BAC-water (10 ml) bij je volgende bestelling').trim();
  function newPrize(user, reason, what) {
    D.prizes ||= [];
    let code;
    do { code = 'GHOST-' + require('crypto').randomBytes(3).toString('hex').toUpperCase(); } while (D.prizes.some(p => p.code === code));
    const p = { code, user: user.id, name: user.first_name || user.username || 'Lid', username: user.username || '', reason, what: what || giftText(), t: Date.now(), until: Date.now() + prizeDays() * 864e5, claimed: false, used: false };
    D.prizes.unshift(p); D.prizes = D.prizes.slice(0, 500); save();
    return p;
  }
  const claimLink = p => botStartLink('prijs_' + p.code);
  const claimButton = p => claimLink(p) ? { inline_keyboard: [[{ text: '🎁 Haal je prijs op', url: claimLink(p) }]] } : null;
  async function tellAdminPrize(p) {
    const s = st();
    if (!s.adminId) return;
    await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', disable_web_page_preview: true,
      text: `🎁 <b>Prijs gewonnen</b> · ${esc(p.reason)}\n\n👤 <a href="tg://user?id=${p.user}">${esc(p.name)}</a>${p.username ? ' (@' + esc(p.username) + ')' : ''}\n🏷️ Code: <code>${esc(p.code)}</code>\n🎁 ${esc(p.what)}\n⏳ Geldig t/m ${esc(untilTxt(p))}\n\n<i>De winnaar zet deze code in het opmerkingenveld bij de bestelling. Gebruikt? Stuur /gebruikt ${esc(p.code)}. Alle codes: /winnaars</i>` }).catch(() => {});
  }
  function claimText(from, code) {
    const p = (D.prizes || []).find(x => x.code === code);
    if (!p) return '🤔 Deze prijs ken ik niet.';
    if (p.user !== from.id) return '🙂 Deze prijs is voor iemand anders. Doe mee met de volgende quiz of het volgende deurtje!';
    if (p.used) return `✅ Je prijs (<code>${esc(p.code)}</code>) is al gebruikt. Bedankt!`;
    if (expired(p)) return `⌛ Helaas, deze prijs was geldig t/m ${esc(untilTxt(p))} en is verlopen. Doe mee met het volgende deurtje of de volgende quiz!`;
    p.claimed = true; save();
    const shop = st().shop;
    return `🎉 <b>Gefeliciteerd, ${esc(p.name)}!</b>\n\nJe hebt gewonnen: <b>${esc(p.what)}</b>\n\n🏷️ Jouw code: <code>${esc(p.code)}</code>\n⏳ Geldig t/m <b>${esc(untilTxt(p))}</b>\n\n👉 Bestel op ${esc(shop)} en zet deze code in het <b>opmerkingenveld</b> bij je bestelling. Wij doen het er dan bij.\n\n<i>De code is persoonlijk en werkt één keer. Ik stuur je een dag van tevoren nog een herinnering.</i>`;
  }
  function winnersText() {
    const list = (D.prizes || []).slice(0, 30);
    if (!list.length) return '🎁 Nog geen prijzen uitgedeeld.';
    const open = list.filter(p => !p.used && !expired(p)).length;
    return `🎁 <b>Uitgedeelde prijzen</b> (${open} nog niet gebruikt)\n\n` + list.map(p => `${p.used ? '✅' : expired(p) ? '⌛' : p.claimed ? '📬' : '⏳'} <code>${esc(p.code)}</code> · <a href="tg://user?id=${p.user}">${esc(p.name)}</a>${p.username ? ' @' + esc(p.username) : ''} · ${esc(p.reason)} · ${new Date(p.t).toLocaleDateString('nl-NL', { day: 'numeric', month: 'short' })}`).join('\n') +
      `\n\n⏳ nog niet opgehaald · 📬 opgehaald · ✅ gebruikt · ⌛ verlopen\nGebruikt? Stuur /gebruikt CODE (dan krijgt de winnaar ook geen herinnering meer)`;
  }

  // ---------- 🎄 Adventskalender (1 t/m 24 december) ----------
  // Elke dag een deurtje: een vraag in de groep. Wie als eerste het goede antwoord stuurt, wint (iedereen maar één keer).
  // Alleen weetjes over peptides en onderzoek: nooit iets over gebruik of dosering.
  const ADVENT = [
    { q: 'Uit hoeveel aminozuren bestaat BPC-157?', a: ['15', 'vijftien'], e: 'BPC-157 is een peptide van 15 aminozuren.' },
    { q: 'Waar staan de letters BAC voor in BAC-water?', a: ['bacteriostatisch', 'bacteriostatic', 'bacteriostatische'], e: 'BAC staat voor bacteriostatisch: het water remt de groei van bacteriën.' },
    { q: 'Welk metaal zit er in GHK-Cu?', a: ['koper', 'copper', 'cu'], e: 'Cu is het scheikundige symbool voor koper.' },
    { q: 'Waar staat COA voor?', a: ['certificate of analysis', 'certificaat van analyse'], e: 'Een COA (Certificate of Analysis) is het labrapport dat laat zien hoe zuiver een product is.' },
    { q: 'Van welk dier komt het gif waar het eerste GLP-1-middel (exenatide) van afgeleid is?', a: ['gila', 'gilamonster', 'gila monster'], e: 'Exenatide is afgeleid van een stof uit het speeksel van het gilamonster, een hagedis.' },
    { q: 'Retatrutide werkt op drie receptoren: GLP-1, GIP en …?', a: ['glucagon'], e: 'Retatrutide is een "triple agonist": GLP-1, GIP en glucagon.' },
    { q: 'TB-500 is een synthetisch stukje van welk eiwit?', a: ['thymosine', 'thymosin', 'tb4', 'tβ4', 'beta-4', 'beta 4'], e: 'TB-500 is een synthetisch fragment van thymosine bèta-4.' },
    { q: 'Uit welk land komen Semax en Selank oorspronkelijk?', a: ['rusland', 'russia'], e: 'Semax en Selank zijn ontwikkeld in Rusland.' },
    { q: 'MOTS-c wordt gecodeerd door het DNA van welk onderdeel van de cel?', a: ['mitochondri', 'mitochondrion', 'mitochondrium'], e: 'MOTS-c komt uit het DNA van de mitochondriën, de "energiecentrales" van de cel.' },
    { q: 'Uit hoeveel aminozuren bestaat KPV?', a: ['3', 'drie'], e: 'KPV is een tripeptide: lysine, proline en valine.' },
    { q: 'Cagrilintide lijkt op welk lichaamseigen hormoon?', a: ['amyline', 'amylin'], e: 'Cagrilintide is een analoog van amyline.' },
    { q: 'ARA-290 is afgeleid van welk hormoon?', a: ['epo', 'erytropo', 'erythropo'], e: 'ARA-290 is afgeleid van EPO (erytropoëtine).' },
    { q: 'Tirzepatide werkt op GLP-1 en op welke andere receptor?', a: ['gip'], e: 'Tirzepatide is een dubbele agonist: GLP-1 en GIP.' },
    { q: 'Waar staat BPC voor in BPC-157?', a: ['body protection compound'], e: 'BPC staat voor Body Protection Compound.' },
    { q: 'In welk land zit het bekende onafhankelijke peptidelab Janoshik?', a: ['tsjechi', 'czech', 'praag', 'prague'], e: 'Janoshik Analytical zit in Praag, Tsjechië.' },
    { q: 'Welk stofje zorgt ervoor dat BAC-water bacteriostatisch is?', a: ['benzylalcohol', 'benzyl alcohol', 'benzylalkohol'], e: 'BAC-water bevat 0,9% benzylalcohol.' },
    { q: 'Hoe heet gevriesdroogd poeder in het Engels? (begint met een L)', a: ['lyophilized', 'lyophilised', 'lyofilized', 'lyofilised'], e: 'Lyophilized betekent gevriesdroogd.' },
    { q: 'Ipamorelin bootst welk "hongerhormoon" na?', a: ['ghreline', 'ghrelin'], e: 'Ipamorelin werkt via de ghreline-receptor.' },
    { q: 'Tesamorelin is een analoog van welk hormoon? (afkorting van 4 letters)', a: ['ghrh'], e: 'Tesamorelin lijkt op GHRH (growth hormone-releasing hormone).' },
    { q: 'Welk farmaceutisch bedrijf ontwikkelt retatrutide?', a: ['lilly', 'eli lilly'], e: 'Retatrutide wordt ontwikkeld door Eli Lilly.' },
    { q: 'Aan welke Amerikaanse universiteit werd Melanotan ontwikkeld?', a: ['arizona'], e: 'Melanotan werd ontwikkeld aan de University of Arizona.' },
    { q: 'Waar staat NAD voor in NAD+? (de eerste twee woorden zijn genoeg)', a: ['nicotinamide adenine', 'nicotinamide-adenine', 'nicotinamide adenine dinucleotide'], e: 'NAD staat voor nicotinamide-adenine-dinucleotide.' },
    { q: 'Hoeveel aminozuren heeft GHK (zonder koper)?', a: ['3', 'drie'], e: 'GHK is een tripeptide: glycine, histidine en lysine.' },
    { q: 'Kerstvraag 🎄 Bij welke webshop horen de prijzen van deze bot?', a: ['nlpeptideshop', 'nl peptideshop', 'nl peptides'], e: 'Alle prijzen in de bot komen van nlpeptideshop.nl. Fijne feestdagen!' },
  ];
  // Per deurtje een andere prijs (ze wisselen elkaar af): deurtje 6 = 1e, 7 = 2e, 8 = 3e, 9 = weer de 1e …
  const ADVENT_PRIZES = ['gratis BAC-water (10 ml) bij je volgende bestelling', 'gratis 10 naalden bij je volgende bestelling', 'gratis alcoholdoekjes bij je volgende bestelling'];
  function adventPrize(n) {
    const list = ((st().advent || {}).prizes || []).map(x => String(x).trim()).filter(Boolean);
    const all = list.length ? list : ADVENT_PRIZES;
    return all[n % all.length];
  }
  // Kort voor op het plaatje: "BAC-water (10 ml)" → "BAC-water"
  const prizeShort = t => String(t).replace(/^gratis\s+/i, '').replace(/\s+bij je.*$/i, '').replace(/\s*\(.*?\)\s*/g, ' ').trim().replace(/^./, c => c.toUpperCase()).slice(0, 18);
  const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9+β ]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Korte antwoorden (zoals "3", "cu", "gip") moeten een heel woord zijn; langere mogen het begin van een woord zijn ("mitochondriën").
  const isAnswer = (text, answers) => { const t = ` ${fold(text)} `; return answers.some(a => { const f = fold(a); return f.length <= 3 ? t.includes(` ${f} `) : t.includes(` ${f}`); }); };
  async function postAdvent(day) {
    const n = +day.slice(8);
    const q = ADVENT[(n - 1) % ADVENT.length];
    const ad = st().advent || {};
    const winners = new Set((D.prizes || []).filter(p => p.reason.startsWith('Adventskalender')).map(p => p.user));
    const html = `🎄 <b>Adventskalender · deurtje ${n}</b>\n\n❓ ${esc(q.q)}\n\n🎁 Wie als eerste het goede antwoord <b>hier in de groep</b> zet, wint <b>${esc(adventPrize(n))}</b> (${prizeDays()} dagen geldig)!\n<i>Iedereen kan één keer winnen${winners.size ? ` (${winners.size} winnaar${winners.size > 1 ? 's' : ''} tot nu toe)` : ''}. Morgen weer een deurtje.</i>`;
    const img = await png({ card: { kind: 'invite', data: { title: `Deurtje ${n}`, subtitle: 'Adventskalender', from: 'Win', price: prizeShort(adventPrize(n)), footer: groupLink() || '' } } });
    D.advent ||= {};
    for (const c of getSettings().telegram.chats || []) {
      try {
        const m = img ? await sendPhoto(c, img, html) : await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML' });
        D.advent.open = { day, n, chat: String(c), msg: m.message_id, t: Date.now(), won: false, tries: 0 };
      } catch (e) { status.error = e.message; }
    }
    D.advent.last = day; save();
    if (ad.pin !== false && D.advent.open) tg('pinChatMessage', { chat_id: D.advent.open.chat, message_id: D.advent.open.msg, disable_notification: true }).catch(() => {});
  }
  async function adventAnswer(m) {
    const o = D.advent && D.advent.open;
    if (!o || o.won || String(m.chat.id) !== o.chat || !m.text || !m.from || m.from.is_bot) return false;
    if (o.day !== nl().day) return false;
    const q = ADVENT[(o.n - 1) % ADVENT.length];
    if (!isAnswer(m.text, q.a)) { o.tries = (o.tries || 0) + 1; return false; }
    const already = (D.prizes || []).some(p => p.user === m.from.id && p.reason.startsWith('Adventskalender'));
    if (already) {
      await tg('sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', reply_to_message_id: m.message_id, allow_sending_without_reply: true, text: `✅ Goed, ${mention(m.from)}! Maar jij hebt al eens gewonnen, dus deze gunnen we een ander. 🙂` }).catch(() => {});
      return true;
    }
    o.won = true; o.winner = m.from.id; save();
    const p = newPrize(m.from, `Adventskalender deurtje ${o.n}`, adventPrize(o.n));
    await tg('sendMessage', { chat_id: m.chat.id, parse_mode: 'HTML', reply_to_message_id: m.message_id, allow_sending_without_reply: true, disable_web_page_preview: true,
      text: `🎉 <b>Goed!</b> ${mention(m.from)} wint deurtje ${o.n}: <b>${esc(p.what)}</b>!\n\n💡 ${esc(q.e)}\n\n${claimLink(p) ? 'Tik op de knop om je prijs op te halen 👇' : 'Stuur de bot even een privébericht om je prijs op te halen.'}`,
      ...(claimButton(p) ? { reply_markup: claimButton(p) } : {}) }).catch(() => {});
    await tellAdminPrize(p);
    tg('unpinChatMessage', { chat_id: o.chat, message_id: o.msg }).catch(() => {});
    stat('advent');
    return true;
  }
  async function closeAdvent() {
    const o = D.advent && D.advent.open;
    if (!o || o.won || o.closed) return;
    o.closed = true; save();
    const q = ADVENT[(o.n - 1) % ADVENT.length];
    await tg('sendMessage', { chat_id: o.chat, parse_mode: 'HTML', reply_to_message_id: o.msg, allow_sending_without_reply: true,
      text: `🔒 Deurtje ${o.n} is dicht: niemand had het goede antwoord.\n\n✅ Het antwoord was: <b>${esc(q.a[0])}</b>\n💡 ${esc(q.e)}\n\nMorgen een nieuwe kans!` }).catch(() => {});
    tg('unpinChatMessage', { chat_id: o.chat, message_id: o.msg }).catch(() => {});
  }

  // ---------- 🎉 Mijlpalen (500, 750, 1000 … leden) ----------
  // Het lid dat de mijlpaal haalt, wint een prijs. Oude mijlpalen (van vóór deze functie) worden overgeslagen.
  const MILESTONES = [500, 750, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000];
  async function checkMilestone(chatId, joiners) {
    const ms = st().milestone || {};
    if (ms.enabled === false) return;
    const c = chatId || (getSettings().telegram.chats || [])[0];
    if (!c) return;
    let n = 0;
    try { n = await tg('getChatMemberCount', { chat_id: c }); } catch { return; }
    D.milestones ||= null;
    if (D.milestones === null) { D.milestones = MILESTONES.filter(x => x <= n); save(); return; } // eerste keer: alleen nieuwe mijlpalen vieren
    const hit = MILESTONES.filter(x => x <= n && !D.milestones.includes(x)).pop();
    if (!hit) return;
    D.milestones = [...new Set([...D.milestones, ...MILESTONES.filter(x => x <= n)])]; save();
    const lucky = (joiners || []).filter(x => !x.is_bot).pop();
    const p = lucky ? newPrize(lucky, `${hit} leden`) : null;
    const html = `🎉🎉 <b>We zijn met ${hit} leden!</b> 🎉🎉\n\nBedankt allemaal voor het meepraten, de vragen en het delen. Zonder jullie geen ${esc((await groupName()) || 'groep')}! 💙` +
      (p ? `\n\n🎁 ${mention(lucky)} is ons <b>${hit}e lid</b> en wint <b>${esc(p.what)}</b>!` : '') +
      `\n\n🎟️ Nodig ook je vrienden uit met /uitnodigen: elke maand winnen de beste uitnodigers een prijs.`;
    const item = { text: forX(`🎉 We zijn met ${hit} leden in onze Telegram-groep! Bedankt allemaal 💙`, ''), card: { kind: 'invite', data: { title: `${hit} leden!`, subtitle: 'Bedankt allemaal', from: 'Mijlpaal', price: String(hit), footer: groupLink() || '' } } };
    const img = await png(item);
    try {
      if (img) await sendPhoto(c, img, html, p ? claimButton(p) : null);
      else await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML', ...(p && claimButton(p) ? { reply_markup: claimButton(p) } : {}) });
    } catch (e) { status.error = e.message; }
    if (p) await tellAdminPrize(p);
    if ((st().xdrafts || {}).enabled) await sendXDraft('promo', item).catch(() => {});
  }

  // ---------- 🎁 Welkomstcadeau ----------
  // Telegram laat een bot geen privébericht sturen aan iemand die de bot nooit gestart heeft. Daarom: een knop in het
  // welkomstbericht ("🎁 Welkomstcadeau"), die opent de bot privé en geeft een persoonlijke code (één per persoon).
  const welcomeGiftOn = () => (st().welcomeGift || {}).enabled !== false;
  const welcomeGiftText = () => (st().welcomeGift?.text || 'gratis BAC-water (10 ml) bij je eerste bestelling').trim();
  function cmdWelcomeGift(from) {
    if (!welcomeGiftOn()) return '🎁 Er is op dit moment geen welkomstcadeau.';
    const had = (D.prizes || []).find(p => p.user === from.id && p.reason === 'Welkomstcadeau');
    if (had) return `🎁 Je hebt je welkomstcadeau al: <code>${esc(had.code)}</code> (${esc(had.what)})${had.used ? ' en het is al gebruikt. ✅' : expired(had) ? `, maar het was geldig t/m ${esc(untilTxt(had))} en is verlopen. ⌛` : `.\n⏳ Geldig t/m ${esc(untilTxt(had))}. Zet de code in het opmerkingenveld bij je bestelling.`}`;
    const p = newPrize(from, 'Welkomstcadeau', welcomeGiftText());
    p.claimed = true; save();
    tellAdminPrize(p);
    return `🎁 <b>Welkom, ${esc(p.name)}!</b>\n\nJouw welkomstcadeau: <b>${esc(p.what)}</b>\n\n🏷️ Jouw code: <code>${esc(p.code)}</code>\n⏳ Geldig t/m <b>${esc(untilTxt(p))}</b>\n\n👉 Bestel op ${esc(st().shop)} en zet de code in het <b>opmerkingenveld</b> bij je bestelling.\n\n<i>De code is persoonlijk en werkt één keer. Alles wat ik kan: /help</i>`;
  }
  const welcomeMarkup = () => welcomeGiftOn() && botStartLink('welkom') ? { inline_keyboard: [[{ text: '🎁 Haal je welkomstcadeau op', url: botStartLink('welkom') }]] } : null;

  // ---------- ⚡ Flash deal ----------
  // /flash bpc 20% 3u [CODE] → bericht met plaatje in de groep, vastgepind; na afloop weggehaald.
  async function cmdFlash(arg) {
    const m = /^(.+?)\s+(\d{1,2})\s*%(?:\s+(\d{1,2})\s*(?:u|uur|h)?)?(?:\s+([A-Za-z0-9_-]{3,20}))?\s*$/i.exec(arg || '');
    if (!m) return '⚡ Gebruik: <code>/flash bpc 20% 3u</code>\nOf met een kortingscode: <code>/flash bpc 20% 3u FLASH20</code>\n\n<i>Let op: de bot plaatst alleen het bericht. Zet de korting zelf ook op je website (of maak de code aan).</i>';
    const [, q, pctS, hS, code] = m;
    const pct = Math.min(70, +pctS), hours = Math.min(48, Math.max(1, +(hS || 3)));
    const { shop, list } = shopOffers();
    if (!shop) return 'De prijzen van je shop zijn nog niet bekend.';
    const hits = match(list.filter(o => o.inStock !== false), q.trim());
    if (!hits.length) return `🤔 Ik vind "${esc(q)}" niet in je shop.`;
    const o = hits.slice().sort((a, b) => a.price - b.price)[0];
    const until = Date.now() + hours * 3600e3;
    const endTxt = new Date(until).toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
    const now = money((o.priceBase ?? o.price) * (1 - pct / 100), cur());
    const html = `⚡ <b>FLASH DEAL · ${pct}% korting</b>\n\n🧪 <b>${esc(labelOf(o))}${o.dose ? ' ' + esc(o.dose) : ''}</b>: nu <b>${esc(now)}</b>\n⏰ Alleen vandaag tot <b>${esc(endTxt)}</b> (${hours} uur)` +
      (code ? `\n🏷️ Code: <code>${esc(code.toUpperCase())}</code>` : '') + `\n\n👉 <a href="${esc(o.url)}">Naar ${esc(host(shop.url))}</a>`;
    const item = { text: forX(`⚡ FLASH DEAL: ${pct}% korting op ${labelOf(o)}${o.dose ? ' ' + o.dose : ''}, nu ${now}. Alleen vandaag tot ${endTxt}!${code ? ' Code: ' + code.toUpperCase() : ''}\n\n👉 ${o.url}`, o.peptide), card: { kind: 'promo', offer: o, data: { title: labelOf(o), subtitle: [o.dose, `nog ${hours} uur`].filter(Boolean).join(' · '), from: 'Flash deal', price: now, badge: `−${pct}%`, footer: host(shop.url) } } };
    const img = await png(item);
    D.flash = [];
    for (const c of getSettings().telegram.chats || []) {
      try {
        const msg = img && html.length <= 1024 ? await sendPhoto(c, img, html) : await tg('sendMessage', { chat_id: c, text: html, parse_mode: 'HTML', disable_web_page_preview: true });
        D.flash.push({ chat: String(c), msg: msg.message_id, until, name: labelOf(o), reminded: hours < 2 });
        tg('pinChatMessage', { chat_id: c, message_id: msg.message_id, disable_notification: false }).catch(() => {});
      } catch (e) { status.error = e.message; }
    }
    save();
    if ((st().xdrafts || {}).enabled) sendXDraft('promo', item).catch(() => {});
    return D.flash.length ? `✅ Flash deal geplaatst en vastgepind (${hours} uur, tot ${esc(endTxt)}). Na afloop haal ik hem weg.\n\n⚠️ <b>Zet de korting ook op je website</b>${code ? ` (maak code ${esc(code.toUpperCase())} aan)` : ''}, anders betalen klanten de gewone prijs.` : '⚠️ Plaatsen lukte niet. Is de bot beheerder in de groep?';
  }
  async function checkFlash() {
    for (const f of D.flash || []) {
      if (!f.reminded && f.until - Date.now() < 3600e3 && f.until > Date.now()) {
        f.reminded = true; save();
        await tg('sendMessage', { chat_id: f.chat, parse_mode: 'HTML', reply_to_message_id: f.msg, allow_sending_without_reply: true, text: `⏰ <b>Nog 1 uur!</b> De flash deal op ${esc(f.name)} stopt bijna.` }).catch(() => {});
      }
      if (f.until <= Date.now() && !f.done) {
        f.done = true; save();
        await tg('unpinChatMessage', { chat_id: f.chat, message_id: f.msg }).catch(() => {});
        await tg('deleteMessage', { chat_id: f.chat, message_id: f.msg }).catch(() => {});
        await tg('sendMessage', { chat_id: f.chat, text: `⏰ De flash deal op ${esc(f.name)} is voorbij. Volgende keer sneller zijn! Alle prijzen: /deals`, parse_mode: 'HTML' }).catch(() => {});
      }
    }
    if ((D.flash || []).length && D.flash.every(f => f.done)) { D.flash = []; save(); }
  }

  // ---------- 📣 Nieuwe lage prijzen (bijvoorbeeld op 1 januari) ----------
  // Verlaag je in één keer 4 of meer producten, dan komt er één bericht "Nieuwe lage prijzen" in plaats van losse prijsdalingen.
  // Zonder "was/nu"-prijzen (EU-regels voor kortingen): alleen de nieuwe prijzen.
  function bulkDrops() {
    const { shop, list } = shopOffers();
    if (!shop) return null;
    const { changes } = pwData(st().region || 'nl');
    const day = Date.now() - 24 * 3600e3;
    const drops = (changes || []).filter(c => c.shopId === shop.id && c.t > day && c.old && c.new < c.old * 0.97);
    const byKey = new Map();
    for (const c of drops) if (!byKey.has(c.key || c.url + c.variant)) byKey.set(c.key || c.url + c.variant, c);
    const rows = [...byKey.values()].map(c => ({ c, o: list.find(x => x.key === c.key) || list.find(x => x.url === c.url) })).filter(r => r.o);
    return { shop, rows };
  }
  async function postLaunch(rows, shop) {
    const items = rows.sort((a, b) => (b.c.old - b.c.new) / b.c.old - (a.c.old - a.c.new) / a.c.old);
    const lines = items.slice(0, 12).map(({ o }) => `• ${esc(labelOf(o))}${o.dose ? ' ' + esc(o.dose) : ''}: <b>${esc(price(o))}</b>`).join('\n');
    const html = `🎉 <b>Nieuwe lage prijzen bij ${esc(host(shop.url))}!</b>\n\nWe hebben onze prijzen verlaagd. Dit zijn de nieuwe vaste prijzen:\n\n${lines}${items.length > 12 ? `\n…en nog ${items.length - 12} meer` : ''}\n\n💰 Alle prijzen: /deals\n👉 <a href="${esc(shop.url)}">Naar ${esc(host(shop.url))}</a>`;
    const plain = `🎉 Nieuwe lage prijzen bij ${host(shop.url)}!\n\n${items.slice(0, 6).map(({ o }) => `• ${labelOf(o)}${o.dose ? ' ' + o.dose : ''}: ${price(o)}`).join('\n')}\n\n👉 ${shop.url}`;
    const top = items[0].o;
    await announce('promo', html, plain, { title: 'Nieuwe lage prijzen', subtitle: `${labelOf(top)}${top.dose ? ' ' + top.dose : ''} nu`, from: 'Vanaf vandaag', price: price(top), footer: host(shop.url) }, top);
    D.launchAt = Date.now(); save();
    const s = st();
    if (s.adminId) await refreshLive();
    if (s.adminId) await tg('sendMessage', { chat_id: s.adminId, parse_mode: 'HTML', text: `📣 Je nieuwe prijzen zijn opgemerkt (${items.length} producten goedkoper). Ik heb "Nieuwe lage prijzen" in de groep gezet en berichten voor X en WhatsApp klaargezet (📤 Delen).\n\n${competeText(false)}`, disable_web_page_preview: true }).catch(() => {});
  }

  // ---------- 🗓️ Weekstart voor jou (maandag): top-3-check + planning van de week ----------
  function rankText() {
    const s = st();
    const { shop, list } = shopOffers();
    if (!shop) return '';
    const { shops, offers } = pwData(s.region || 'nl');
    const ignore = new Set((s.compete?.ignore || []).map(h => host(h)));
    const ignored = id => ignore.has(host((shops.find(x => x.id === id) || {}).url || ''));
    const vial = o => o.peptide && o.perMg && o.price > 0 && o.inStock !== false && (!o.peptides || o.peptides.length === 1)
      && (o.count || 1) === 1 && vialMg(o) > 0 && !NOT_VIAL.test(`${o.name || ''} ${o.variant || ''} ${o.dose || ''}`);
    const ours = new Map();
    for (const o of list.filter(vial)) { const k = o.peptide + '|' + vialMg(o); if (!ours.has(k) || o.price < ours.get(k).price) ours.set(k, o); }
    const good = [], bad = [];
    for (const me of ours.values()) {
      const mg = vialMg(me);
      const per = new Map();
      for (const o of offers) if (o.shopId !== shop.id && !ignored(o.shopId) && o.peptide === me.peptide && vial(o) && Math.abs(vialMg(o) - mg) <= mg * 0.15) per.set(o.shopId, Math.min(per.get(o.shopId) || 1e9, o.price * mg / vialMg(o)));
      const others = [...per.values()].sort((a, b) => a - b);
      if (others.length < 2) continue;
      const median = others[Math.floor(others.length / 2)];
      const fair = others.filter(x => x >= median * 0.5);
      const rank = 1 + fair.filter(x => x < me.price - 0.005).length;
      const label = `${labelOf(me)} ${me.dose && !/[x×]/.test(me.dose) ? me.dose : mg + ' mg'}`;
      if (rank <= 3) good.push(`${label} (#${rank})`);
      else { const third = fair[2]; bad.push(`• <b>${esc(label)}</b>: #${rank} van ${fair.length + 1} · jij ${esc(price(me))} · voor de top 3: <b>${esc(money(Math.floor(third + 0.05) - 0.05, cur()))}</b> of lager`); }
    }
    return `🏁 <b>Sta je in de top 3?</b> <i>(gewone prijzen, zelfde vial)</i>\n` + (good.length ? `✅ ${esc(good.join(', '))}\n` : '') + (bad.length ? `\n⚠️ <b>Niet in de top 3:</b>\n${bad.join('\n')}` : '\n🎉 Alles staat in de top 3!');
  }
  function planText() {
    const s = st();
    const days = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
    const daily = [];
    if (getSettings().auto?.news?.enabled) daily.push(`${getSettings().auto.news.time || '09:00'} nieuws`);
    if (s.stock?.enabled) daily.push(`${(s.stock.times || ['11:00']).join(' en ')} voorraad`);
    const xd = s.xdrafts || {};
    if (xd.enabled && xd.group) { if (xd.tip) daily.push(`${xd.tip} weetje`); if (xd.deal) daily.push(`${xd.deal} deal`); }
    const t = nl();
    if ((s.advent || {}).enabled !== false && t.day.slice(5, 7) === '12' && +t.day.slice(8) <= 24) daily.push(`${s.advent?.time || '12:00'} adventsdeurtje`);
    const weekly = [];
    if (s.spotlight?.enabled) weekly.push(`${days[s.spotlight.day ?? 1]} ${s.spotlight.time || '12:00'}: peptide van de week`);
    if (s.poll?.enabled) weekly.push(`${days[s.poll.day ?? 4]} ${s.poll.time || '19:30'}: peiling`);
    if (s.quiz?.enabled) weekly.push(`${(s.quiz.days || []).map(d => days[d]).join(' en ')} ${s.quiz.time || '20:00'}: quiz`);
    if ((s.weekly || {}).enabled !== false) weekly.push(`${days[s.weekly?.day ?? 0]} ${s.weekly?.time || '10:00'}: AI-weekoverzicht`);
    if ((s.invite || {}).enabled !== false) weekly.push(`zondag ${s.invite?.time || '18:00'}: tussenstand uitnodigingswedstrijd`);
    daily.sort((a, b) => a.padStart(5, '0').localeCompare(b.padStart(5, '0'))); // op tijd
    return `🗓️ <b>Planning van deze week</b>\n📅 Elke dag: ${esc(daily.join(' · ') || '–')}\n` + weekly.map(w => `• ${esc(w)}`).join('\n') + `\n\n<i>Aanpassen: Poster → 🔗 Koppelen → 🤖 Bot. Een flash deal plaatsen: /flash bpc 20% 3u</i>`;
  }
  const weekText = () => `☀️ <b>Goedemorgen! Je week bij ${esc(st().shop)}</b>\n\n${rankText()}\n\n${planText()}` + ((D.prizes || []).some(p => !p.used) ? `\n\n🎁 ${(D.prizes || []).filter(p => !p.used).length} prijs/prijzen nog niet gebruikt: /winnaars` : '');

  // Alles wat elke 30 seconden gecontroleerd moet worden
  async function extrasTick(t) {
    const s = st();
    // Adventskalender: 1 t/m 24 december
    const ad = s.advent || {};
    if (ad.enabled !== false && t.day.slice(5, 7) === '12' && +t.day.slice(8) <= 24 && (D.advent || {}).last !== t.day && past(t, ad.time || '12:00') && t.h < 21) await postAdvent(t.day);
    if (D.advent && D.advent.open && !D.advent.open.won && !D.advent.open.closed && (D.advent.open.day !== t.day || t.h >= 22)) await closeAdvent();
    // Mijlpalen ook los van nieuwe leden controleren (één keer per uur)
    if (Date.now() - (D.msCheck || 0) > 3600e3) { D.msCheck = Date.now(); save(); await checkMilestone(); }
    await checkFlash();
    // Herinnering: een dag voordat een (opgehaalde, nog niet gebruikte) prijs verloopt
    for (const p of D.prizes || []) {
      if (p.used || p.reminded || !p.claimed || !p.until || p.until < Date.now() || p.until - Date.now() > 24 * 3600e3) continue;
      p.reminded = true; save();
      await tg('sendMessage', { chat_id: p.user, parse_mode: 'HTML', disable_web_page_preview: true,
        text: `⏰ <b>Niet vergeten, ${esc(p.name)}!</b>\n\nJe ${esc(p.what)} verloopt <b>${esc(untilTxt(p))}</b>.\n\n🏷️ Jouw code: <code>${esc(p.code)}</code>\n👉 Bestel op ${esc(st().shop)} en zet de code in het opmerkingenveld.` }).catch(() => {});
    }
    // Nieuwe lage prijzen
    // launch.from: niet vóór deze datum (bijv. pas op 1 januari, niet als je vandaag alleen de pagina's gelijktrekt)
    if ((s.launch || {}).enabled !== false && !(s.launch?.from && t.day < s.launch.from) && Date.now() - (D.launchCheck || 0) > 10 * 60e3) {
      D.launchCheck = Date.now();
      const b = bulkDrops();
      if (b && b.rows.length >= 4 && Date.now() - (D.launchAt || 0) > 7 * 864e5) await postLaunch(b.rows, b.shop);
    }
    // Weekstart (maandag)
    const wk = s.weekstart || {};
    if (wk.enabled !== false && s.adminId && t.wd === Number(wk.day ?? 1) && D.lastWeekstart !== t.day && past(t, wk.time || '09:15')) {
      D.lastWeekstart = t.day; save();
      await tg('sendMessage', { chat_id: s.adminId, text: weekText(), parse_mode: 'HTML', disable_web_page_preview: true }).catch(() => {});
    }
  }

  // ---------- Berichten verwerken ----------
  const lastReply = new Map();
  async function handle(u) {
    if (u.callback_query) return onCallback(u.callback_query);
    if (u.poll) return onPoll(u.poll);
    if (u.poll_answer) return onPollAnswer(u.poll_answer);
    if (u.chat_member) return onChatMember(u.chat_member);
    const m = u.message;
    if (!m || !m.chat) return;
    const chat = m.chat, s = st();
    if (!status.chats.some(c => c.id === String(chat.id))) {
      status.chats.unshift({ id: String(chat.id), title: chat.title || chat.username || [chat.first_name, chat.last_name].filter(Boolean).join(' '), type: chat.type });
      status.chats = status.chats.slice(0, 20);
    }
    if (Date.now() / 1000 - (m.date || 0) > 300) return; // oude berichten (bijv. na een herstart) overslaan

    if (m.new_chat_members) {
      if (s.cleanService) tg('deleteMessage', { chat_id: chat.id, message_id: m.message_id }).catch(() => {});
      return onJoin(m);
    }
    if (m.left_chat_member) {
      if (s.cleanService) tg('deleteMessage', { chat_id: chat.id, message_id: m.message_id }).catch(() => {});
      delete D.pending[`${chat.id}:${m.left_chat_member.id}`];
      return;
    }
    if (await flood(m)) return;
    if (await antispam(m)) return;

    // Weekplanning aanpassen: de beheerder antwoordt privé op een geplande post met een nieuwe tekst.
    if (chat.type === 'private' && s.adminId && m.from && m.from.id === s.adminId && m.reply_to_message && m.text && !m.text.startsWith('/')) {
      const it = ((D.plan || {}).items || []).find(x => x.msg && x.msg === m.reply_to_message.message_id);
      if (it && it.status !== 'posted') {
        it.text = m.text.trim().slice(0, 1500); it.status = 'approved'; save();
        await tg('editMessageText', { chat_id: chat.id, message_id: it.msg, parse_mode: 'HTML', text: planItemText(it), reply_markup: { inline_keyboard: planButtons(it) } }).catch(() => {});
        await tg('sendMessage', { chat_id: chat.id, text: '✏️ Aangepast en goedgekeurd.', reply_to_message_id: it.msg }).catch(() => {});
        return;
      }
    }

    const t = String(m.text || '').trim();
    const c = /^\/([a-z_]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/i.exec(t);
    if (!c) {
      if (await adventAnswer(m).catch(() => false)) return;
      const q = aiTarget(m);
      if (q !== null) return aiChat(m, q);
      await faq(m); return;
    }
    const [, cmdRaw, to, arg = ''] = c;
    if (to && status.username && to.toLowerCase() !== status.username.toLowerCase()) return; // voor een andere bot
    const cmd = cmdRaw.toLowerCase();
    const from = m.from || {};
    const priv = chat.type === 'private';
    if (priv) { D.users[from.id] = { ...(D.users[from.id] || {}), name: from.first_name || from.username || '', private: true }; save(); }

    let reply = '';
    const cmds = s.commands !== false;
    switch (cmd) {
      case 'start':
        reply = priv && /^prijs_/.test(arg.trim()) ? claimText(from, arg.trim().slice(6).toUpperCase()) : priv && /^welkom/.test(arg.trim()) ? cmdWelcomeGift(from)
          : priv && /uitnodig/.test(arg) ? await cmdInvite(from, true) : priv && /alarm/.test(arg) ? '✅ Top, nu kan ik je een bericht sturen als je alarm afgaat.\n\n' + cmdMyAlarms(from) : help();
        // Nog niemand gekoppeld voor het overzicht? Een beheerder van de groep die de bot privé start, wordt automatisch gekoppeld.
        if (priv && !s.adminId && await isGroupAdmin(from.id)) {
          s.adminId = from.id; s.adminName = from.first_name || from.username || ''; saveSettings();
          reply += `\n\n✅ <b>Je bent gekoppeld als beheerder.</b> Je krijgt elke dag om ${esc(s.summary?.time || '21:00')} een overzicht. Typ /stats voor het overzicht van vandaag.`;
        }
        break;
      case 'help': case 'hulp': reply = help(); break;
      case 'deals': case 'prijzen': if (cmds) reply = cmdDeals(); break;
      case 'prijs': case 'price': if (cmds) reply = cmdPrice(arg); break;
      case 'peptides': case 'lijst': if (cmds) reply = cmdList(); break;
      case 'info': if (cmds) reply = cmdInfo(arg); break;
      case 'reken': case 'calc': if (cmds) reply = cmdCalc(arg); break;
      case 'coa': if (cmds) reply = cmdCoa(arg); break;
      case 'korting': case 'kortingscode': reply = cmdDiscount(); break;
      case 'regels': case 'rules': reply = cmdRules(); break;
      case 'alarm': reply = cmdAlarm(from, arg, 'price'); break;
      case 'voorraad': case 'stock': reply = cmdAlarm(from, arg, 'stock'); break;
      case 'mijnalarmen': case 'alarmen': reply = cmdMyAlarms(from); break;
      case 'alarmuit': case 'stopalarm': reply = cmdAlarmOff(from); break;
      case 'koppel':
        if (priv && arg.trim() && arg.trim() === String(s.adminCode)) {
          s.adminId = from.id; s.adminName = from.first_name || from.username || ''; saveSettings();
          reply = `✅ Gekoppeld! Je krijgt elke dag om ${esc(s.summary?.time || '21:00')} een overzicht. Typ /stats voor het overzicht van vandaag.`;
        } else if (priv) reply = 'Die code klopt niet. Je vindt de code in Ghost Poster bij 🔗 Koppelen → 🤖 Bot.';
        break;
      case 'ban': case 'unban': case 'kick': case 'mute': case 'unmute': case 'warn': case 'unwarn': case 'del': case 'adminhelp':
        reply = await adminCmd(m, cmd, arg.trim());
        break;
      case 'stats':
        if (priv && s.adminId && from.id === s.adminId) reply = statsText();
        break;
      case 'top': case 'ranglijst': reply = cmdTop(); break;
      case 'uitnodigen': case 'invite': case 'uitnodiging': reply = await cmdInvite(from, priv); break;
      case 'vraag': case 'ask':
        if ((s.ai || {}).enabled && (s.ai || {}).key) return aiChat(m, arg.trim());
        reply = 'De AI-chat staat nog niet aan.'; break;
      case 'welkom': case 'welkomstcadeau':
        reply = priv ? cmdWelcomeGift(from) : (welcomeMarkup() ? '🎁 Tik op de knop in het welkomstbericht, of stuur me privé /welkom.' : ''); break;
      case 'automatisch': case 'auto': {
        if (!priv) break;
        if (!s.adminId || from.id !== s.adminId) { reply = '🔒 Dit commando is alleen voor de beheerder.'; break; }
        const a = arg.trim().toLowerCase();
        if (/^(aan|on)$/.test(a)) { s.autoGroup = true; saveSettings(); }
        else if (/^(uit|off)$/.test(a)) { s.autoGroup = false; saveSettings(); }
        reply = s.autoGroup === true
          ? '📣 <b>Automatische groepsberichten staan AAN.</b>\nDeals, acties, quiz, nieuws en geplande posts gaan vanzelf naar de groep.\n\n/automatisch uit – uitzetten'
          : '🤫 <b>Automatische groepsberichten staan UIT.</b>\nDe bot post niets meer uit zichzelf in groepen of kanalen. Hij antwoordt nog wel als een lid hem iets vraagt, en wat jij zelf plaatst gaat gewoon door. Concepten en meldingen krijg je privé.\n\n/automatisch aan – weer aanzetten';
        break;
      }
      case 'verkopers': case 'verkoper': {
        if (!priv) break;
        if (!s.adminId || from.id !== s.adminId) { reply = '🔒 Dit commando is alleen voor de beheerder.'; break; }
        const a = arg.trim().toLowerCase();
        s.sellers ||= { enabled: true, names: true, notice: true };
        if (/^(aan|on)$/.test(a)) s.sellers.enabled = true;
        else if (/^(uit|off)$/.test(a)) s.sellers.enabled = false;
        if (a) saveSettings();
        const list = (D.sellerBans || []).slice(0, 10);
        reply = `🚫 <b>Verkopers weren</b> staat <b>${s.sellers.enabled !== false ? 'aan' : 'uit'}</b>.\n\nWie in de groep peptides aanbiedt (bijv. "ik verkoop BPC", "BPC €25, DM me", of een naam als "Peptide Shop"), wordt meteen verbannen. Vragen als "waar kan ik BPC kopen?" mogen gewoon. Bij elke ban krijg je hier een bericht met een knop om hem terug te draaien.\n\n` +
          (list.length ? `<b>Laatst verbannen</b>\n${list.map(b => `• ${esc(b.name)}${b.username ? ' (@' + esc(b.username) + ')' : ''}: ${esc(b.reason)}`).join('\n')}\n\n` : '') +
          `${s.sellers.enabled !== false ? '/verkopers uit – uitzetten' : '/verkopers aan – aanzetten'}`;
        break;
      }
      case 'reclame': case 'reclamerem': {
        if (!priv) break;
        if (!s.adminId || from.id !== s.adminId) { reply = '🔒 Dit commando is alleen voor de beheerder.'; break; }
        const a = arg.trim().toLowerCase();
        s.ads ||= { enabled: true, perDay: 2, gapHours: 4 };
        let m2;
        if (/^(uit|off|geen limiet)$/.test(a)) s.ads.enabled = false;
        else if (/^(aan|on)$/.test(a)) s.ads.enabled = true;
        else if ((m2 = a.match(/^(\d{1,2})(?:\s+(\d{1,2})\s*u?)?$/))) { s.ads.enabled = true; s.ads.perDay = Math.min(10, +m2[1]); if (m2[2]) s.ads.gapHours = Math.min(24, +m2[2]); }
        if (a) saveSettings();
        const c = adCfg(), now = adState();
        reply = `📣 <b>Reclame-rem</b>\n\n` + (c.on && !c.perDay ? 'Er komt <b>geen</b> reclame meer in de groep. Je krijgt die berichten alleen nog hier, om zelf te delen.' : c.on
          ? `Hooguit <b>${c.perDay}</b> reclamebericht${c.perDay === 1 ? '' : 'en'} per dag in de groep, met minstens <b>${c.gapHours} uur</b> ertussen.\nVandaag geplaatst: ${now.n} · tegengehouden: ${now.skipped || 0}`
          : 'Staat <b>uit</b>: alle reclameberichten gaan de groep in.') +
          `\n\n<i>Telt mee: voorraad, deals, prijsdalingen, nieuw/weer op voorraad, acties, peptide van de week en shop-posts uit de planning. Weetjes, nieuws, quiz en peilingen tellen niet mee. Wat tegengehouden wordt, krijg je nog wel hier om zelf te delen.</i>\n\n` +
          `Aanpassen:\n/reclame 1 – 1 per dag\n/reclame 0 – geen reclame meer in de groep\n/reclame 2 6 – 2 per dag, 6 uur ertussen\n/reclame uit – geen limiet`;
        break;
      }
      case 'planning': case 'autopost':
        if (!priv) break;
        if (!s.adminId || from.id !== s.adminId) { reply = '🔒 Dit commando is alleen voor de beheerder.'; break; }
        if (cmd === 'autopost') {
          const a = arg.trim().toLowerCase();
          s.autopost ||= { enabled: false, targets: ['x', 'facebook', 'instagram'] };
          if (/^(aan|on|ja)$/.test(a)) s.autopost.enabled = true;
          else if (/^(uit|off|nee)$/.test(a)) s.autopost.enabled = false;
          saveSettings();
          const av = pub ? pub.available() : {};
          const on = (s.autopost.targets || []).filter(t => av[t]);
          reply = s.autopost.enabled
            ? `🤖 Automatisch plaatsen staat <b>aan</b>. Kant-en-klare berichten gaan meteen naar: ${esc(on.map(t => PUB_NAME[t]).join(', ') || 'nog niets (koppel X, Facebook of Instagram in de Poster)')}.\nUitzetten: /autopost uit`
            : '✋ Automatisch plaatsen staat <b>uit</b>. Je krijgt de berichten met knoppen om ze zelf te plaatsen.\nAanzetten: /autopost aan';
          break;
        }
        if (/^(nieuw|new|maak)$/i.test(arg.trim())) {
          await tg('sendMessage', { chat_id: chat.id, text: '✍️ Ik schrijf de posts voor de komende week… (even geduld)' }).catch(() => {});
          try { await makePlan(); reply = ''; } catch (e) { reply = '⚠️ ' + esc(e.message); }
          break;
        }
        reply = planOverview();
        break;
      case 'flash': case 'winnaars': case 'gebruikt': case 'week':
        if (!priv) break;
        if (!s.adminId || from.id !== s.adminId) { reply = '🔒 Dit commando is alleen voor de beheerder.'; break; }
        if (cmd === 'flash') reply = await cmdFlash(arg.trim());
        else if (cmd === 'winnaars') reply = winnersText();
        else if (cmd === 'week') reply = weekText();
        else {
          const p = (D.prizes || []).find(x => x.code === arg.trim().toUpperCase());
          if (!p) reply = '🤔 Die code ken ik niet. Alle codes: /winnaars';
          else { p.used = !p.used; save(); reply = p.used ? `✅ <code>${esc(p.code)}</code> van ${esc(p.name)} staat op gebruikt.` : `↩️ <code>${esc(p.code)}</code> staat weer op niet gebruikt.`; }
        }
        break;
      case 'concurrentie': case 'mijnkorting': case 'negeer':
        // Alleen voor de beheerder, privé. Anders uitleggen waarom er niets gebeurt (in plaats van stil blijven).
        if (!priv) break;
        if (!s.adminId || from.id !== s.adminId) { reply = '🔒 Dit commando is alleen voor de beheerder. Koppel jezelf eerst: stuur <code>/koppel CODE</code> (de code staat in Ghost Poster bij 🔗 Koppelen → 🤖 Bot).'; break; }
        if (cmd === 'concurrentie') { await refreshLive(); reply = competeText(true); break; }
        if (cmd === 'negeer') {
          // /negeer shop.nl (uitsluiten) · /negeer -shop.nl (weer meetellen) · /negeer (lijst)
          const list = new Set(s.compete?.ignore || []);
          const a = arg.trim().toLowerCase(), undo = a.startsWith('-'), h = host(a.replace(/^-/, ''));
          if (!h) { reply = list.size ? `🙈 Genegeerd in het concurrentie-alarm: ${esc([...list].join(', '))}\n\nWeer meetellen: <code>/negeer -shopnaam.nl</code>` : '🙈 Je negeert nog geen shops. Gebruik: <code>/negeer shopnaam.nl</code>'; break; }
          if (undo) list.delete(h); else list.add(h);
          s.compete = { ...(s.compete || {}), ignore: [...list] }; saveSettings();
          reply = (undo ? `✅ ${esc(h)} telt weer mee.` : `✅ ${esc(h)} telt niet meer mee in het concurrentie-alarm. Terugdraaien: <code>/negeer -${esc(h)}</code>`) + '\n\n' + competeText(true);
          break;
        }
        {
          // /mijnkorting 15 · /mijnkorting 15 31-12 (t/m 31 december) · /mijnkorting 0 (uit)
          const mm = /^\s*(\d{1,2})\s*%?\s*(?:t\/m\s*)?(?:(\d{1,2})[-\/.](\d{1,2})(?:[-\/.](\d{2,4}))?)?\s*$/.exec(arg || '');
          if (!mm) { reply = '🏷️ Gebruik: <code>/mijnkorting 15</code> (15% op alles), <code>/mijnkorting 15 31-12</code> (t/m 31 december) of <code>/mijnkorting 0</code> (uit).'; break; }
          const pct = Math.min(80, +mm[1]);
          let until = '';
          if (mm[2]) { const y = mm[4] ? (mm[4].length === 2 ? '20' + mm[4] : mm[4]) : nl().day.slice(0, 4); until = `${y}-${mm[3].padStart(2, '0')}-${mm[2].padStart(2, '0')}`; if (until < nl().day) until = `${+y + 1}${until.slice(4)}`; }
          s.compete = { ...(s.compete || {}), discount: pct, until };
          saveSettings();
          reply = (pct ? `✅ Genoteerd: <b>${pct}% korting op alles</b>${until ? ` t/m ${esc(until.split('-').reverse().join('-'))}` : ' (tot je /mijnkorting 0 stuurt)'}. Het concurrentie-alarm rekent nu met je prijzen ná korting.` : '✅ Korting uitgezet. Het concurrentie-alarm rekent weer met de gewone prijzen.') + '\n\n' + competeText(true);
        }
        break;
      case 'wensen':
        if (priv && s.adminId && from.id === s.adminId) reply = wishesText();
        break;
      default: return;
    }
    if (!reply) return;
    // Niet spammen: hetzelfde commando van dezelfde persoon binnen 5 seconden negeren.
    const k = `${chat.id}:${from.id}:${t.toLowerCase()}`;
    if (Date.now() - (lastReply.get(k) || 0) < 5000) return;
    lastReply.set(k, Date.now());
    if (lastReply.size > 2000) lastReply.clear();
    if (!['start', 'help', 'hulp', 'koppel', 'stats', ...ADMIN_CMDS].includes(cmd)) stat('questions');
    await tg('sendMessage', { chat_id: chat.id, text: reply, parse_mode: 'HTML', disable_web_page_preview: true, reply_to_message_id: m.message_id, allow_sending_without_reply: true });
    status.answered++;
  }

  // ---------- Vaste taken (elke 30 seconden) ----------
  let lastAlarmCheck = 0;
  async function tasks() {
    if (!status.running) return;
    const s = st(), t = nl();
    try {
      await checkPending();
      await extrasTick(t).catch(e => { status.error = 'Extra\'s: ' + e.message; });
      if (Date.now() - lastAlarmCheck > 10 * 60e3) { lastAlarmCheck = Date.now(); await checkAlarms(); }
      await planTick(t).catch(e => { status.error = 'Planning: ' + e.message; });
      const sp = s.spotlight || {};
      if (sp.enabled && D.lastSpot !== t.day && t.wd === Number(sp.day ?? 1) && past(t, sp.time || '12:00')) {
        D.lastSpot = t.day; save();
        await postSpotlight();
      }
      const xd = s.xdrafts || {};
      if (xd.enabled && (s.adminId || xd.group)) {
        D.xLast ||= {};
        for (const kind of ['news', 'tip', 'deal']) {
          if (!xd[kind] || D.xLast[kind] === t.day || !past(t, xd[kind])) continue;
          D.xLast[kind] = t.day; save();
          await makeX(kind).catch(e => { status.error = e.message; });
        }
        if (xd.drops && Date.now() - (D.xDropCheck || 0) > 10 * 60e3) {
          D.xDropCheck = Date.now();
          for (const item of xDrops()) { if (adOk('drop')) await toGroup(item); await sendXDraft('drop', item).catch(() => {}); }
        }
      }
      // Voorraadoverzicht (een paar keer per dag)
      const sk = s.stock || {};
      if (sk.enabled) {
        D.stockLast ||= {};
        for (const time of (sk.times || []).filter(Boolean)) {
          if (D.stockLast[time] === t.day || !past(t, time)) continue;
          // Alleen het laatste tijdstip dat al voorbij is plaatsen (niet drie tegelijk na een herstart)
          const later = (sk.times || []).filter(x => x && x > time && past(t, x));
          D.stockLast[time] = t.day; save();
          if (!later.length) await postStock();
        }
      }
      // Nieuwe producten en weer op voorraad (elke 10 minuten kijken)
      if ((s.announce || {}).enabled !== false && Date.now() - (D.annCheck || 0) > 10 * 60e3) { D.annCheck = Date.now(); await checkAnnouncements().catch(e => { status.error = e.message; }); }
      // Acties op de website (elke 3 uur kijken, tussen 08:00 en 21:00)
      if ((s.promo || {}).enabled !== false && t.h >= 8 && t.h < 21 && Date.now() - (D.promoCheck || 0) > 3 * 3600e3) { D.promoCheck = Date.now(); save(); await checkPromo().catch(e => { status.error = e.message; }); }
      // Waakhond (elk uur)
      if ((s.watchdog || {}).enabled !== false && Date.now() - (D.watchCheck || 0) > 3600e3) { D.watchCheck = Date.now(); await watchdog().catch(() => {}); }
      // Back-up (elke nacht)
      const bk = s.backup || {};
      if (bk.enabled !== false && s.adminId && D.lastBackup !== t.day && past(t, bk.time || '03:30')) { D.lastBackup = t.day; save(); await sendBackup().catch(e => { status.error = 'Back-up: ' + e.message; }); }
      // Uitnodigingswedstrijd: eenmalige aankondiging, tussenstand op zondag, winnaar op de 1e van de maand
      const iv = s.invite || {};
      if (iv.enabled !== false) {
        if (!D.inviteAnnounced && t.h >= 9 && t.h < 22) { D.inviteAnnounced = Date.now(); save(); await postInviteAnnouncement().catch(e => { status.error = e.message; }); }
        if (iv.weekly !== false && t.wd === 0 && D.lastStandings !== t.day && past(t, iv.time || '18:00') && counts(contestMonth()).length) { D.lastStandings = t.day; save(); await postStandings(); }
        if (t.day.endsWith('-01') && D.lastWinner !== t.day && past(t, '12:00')) { D.lastWinner = t.day; save(); await announceWinner(); }
      }
      // Weekoverzicht (AI) op zondagochtend
      const wk = s.weekly || {};
      if (wk.enabled !== false && D.lastWeekly !== t.day && t.wd === Number(wk.day ?? 0) && past(t, wk.time || '10:00')) { D.lastWeekly = t.day; save(); await postWeekly().catch(e => { status.error = e.message; }); }
      // Peiling (wekelijks)
      const po = s.poll || {};
      if (po.enabled && D.lastPoll !== t.day && t.wd === Number(po.day ?? 4) && past(t, po.time || '19:30')) { D.lastPoll = t.day; save(); await postPoll(); }
      // Quiz (op de gekozen dagen)
      const qz = s.quiz || {};
      if (qz.enabled && D.lastQuiz !== t.day && (qz.days || [3, 0]).map(Number).includes(t.wd) && past(t, qz.time || '20:00')) { D.lastQuiz = t.day; save(); await postQuiz(); }
      // Concurrentie (dagelijks, alleen als er iets veranderd is)
      const co = s.compete || {};
      if (co.enabled && s.adminId && D.lastCompete !== t.day && past(t, co.time || '10:00')) {
        D.lastCompete = t.day; save();
        await refreshLive();
        const { rows } = competition();
        const sig = rows.map(r => r.pep + ':' + Math.round(r.best.perMg * 100)).join('|');
        if (rows.length && sig !== D.competeSig) await tg('sendMessage', { chat_id: s.adminId, text: competeText(false), parse_mode: 'HTML', disable_web_page_preview: true }).catch(() => {});
        D.competeSig = sig; save();
      }
      // Wat leden willen (wekelijks)
      const wi = s.wishes || {};
      if (wi.enabled && s.adminId && D.lastWishes !== t.day && t.wd === Number(wi.day ?? 1) && past(t, wi.time || '10:00')) {
        D.lastWishes = t.day; save();
        await tg('sendMessage', { chat_id: s.adminId, text: wishesText(), parse_mode: 'HTML' }).catch(() => {});
      }
      // Aantal leden van de groep, één keer per dag (voor het dashboard)
      if (D.lastMembers !== t.day && (getSettings().telegram.chats || [])[0]) {
        D.lastMembers = t.day; save();
        const n = await tg('getChatMemberCount', { chat_id: getSettings().telegram.chats[0] }).catch(() => null);
        if (n) statSet('members', n);
      }
      const su = s.summary || {};
      if (su.enabled && s.adminId && D.lastSummary !== t.day && past(t, su.time || '21:00')) {
        D.lastSummary = t.day; save();
        await tg('sendMessage', { chat_id: s.adminId, text: statsText(t.day), parse_mode: 'HTML' }).catch(() => {});
      }
    } catch (e) { status.error = e.message; }
  }
  setInterval(() => quiet.auto(tasks), 30e3);

  // ---------- Luisteren (long polling) ----------
  const status = { running: false, error: '', lastUpdate: 0, answered: 0, chats: [], username: '' };
  let stopFlag = false, loopId = 0;
  async function loop(id) {
    status.running = true; status.error = '';
    try {
      const me = await tg('getMe');
      status.username = me.username;
      await tg('setMyCommands', { commands: [
        { command: 'deals', description: 'Prijzen per peptide' },
        { command: 'prijs', description: 'Prijs van één peptide, bijv. /prijs bpc' },
        { command: 'info', description: 'Uitleg over een peptide, bijv. /info bpc' },
        { command: 'reken', description: 'Rekenhulp, bijv. /reken 10mg 2ml 250mcg' },
        { command: 'coa', description: 'Labrapport (COA), bijv. /coa bpc' },
        { command: 'alarm', description: 'Bericht als de prijs zakt, bijv. /alarm bpc 8' },
        { command: 'voorraad', description: 'Bericht als het weer op voorraad is' },
        { command: 'mijnalarmen', description: 'Je alarmen' },
        { command: 'peptides', description: 'Alle peptides' },
        { command: 'welkom', description: 'Je welkomstcadeau (privé)' },
        { command: 'korting', description: 'Kortingscode' },
        { command: 'regels', description: 'Groepsregels' },
        { command: 'top', description: 'Ranglijst van de quiz' },
        { command: 'uitnodigen', description: 'Jouw link: nodig vrienden uit en win' },
        { command: 'vraag', description: 'Stel een vraag in gewone taal' },
        { command: 'help', description: 'Wat kan deze bot?' },
      ] }).catch(() => {});
      // Beschrijving in het profiel van de bot (zie je als je op de bot tikt of hem voor het eerst opent).
      const shop = st().shop;
      await tg('setMyShortDescription', { short_description: `Prijzen van ${shop}, uitleg over peptides, rekenhulp en prijsalarmen.`.slice(0, 120) }).catch(() => {});
      await tg('setMyDescription', { description: (`👋 Ik ben de bot van de groep.\n\n💰 /deals en /prijs bpc – prijzen van ${shop}\n📚 /info bpc – uitleg over een peptide\n🧮 /reken – rekenhulp\n🔬 /coa bpc – labrapport\n🔔 /alarm bpc 8 – bericht als de prijs zakt\n📦 /voorraad – bericht als iets weer leverbaar is\n\nTik op Start om te beginnen.`).slice(0, 512) }).catch(() => {});
    } catch (e) { status.error = e.message; }
    // Eenmalig: het helpbericht vastpinnen in de groep, zodat iedereen de commando's ziet.
    if (!D.helpPinnedOnce && (getSettings().telegram.chats || []).length) {
      D.helpPinnedOnce = true; save();
      pinHelp().catch(e => { status.error = 'Kan berichten niet vastpinnen: ' + e.message; });
    }
    while (!stopFlag && id === loopId) {
      try {
        const s = getSettings();
        const ups = await tg('getUpdates', { offset: (s.bot.offset || 0) + 1, timeout: 25, allowed_updates: ['message', 'callback_query', 'poll', 'poll_answer', 'chat_member'] }, 35000);
        if (id !== loopId) break;
        if (!/^Kan /.test(status.error)) status.error = ''; // waarschuwingen over rechten blijven staan tot een herstart
        status.lastUpdate = Date.now();
        for (const u of ups) {
          s.bot.offset = Math.max(s.bot.offset || 0, u.update_id);
          try { await handle(u); } catch (e) { status.error = e.message; }
        }
        if (ups.length) saveSettings();
      } catch (e) {
        status.error = /409|conflict/i.test(e.message) ? 'Deze bot draait al ergens anders (bijv. op een tweede telefoon of server). Zet hem daar uit.' : e.message;
        await new Promise(r => setTimeout(r, 10000));
      }
    }
    if (id === loopId) status.running = false;
  }

  // Start of stop, afhankelijk van de instellingen. Veilig om vaak aan te roepen.
  function sync() {
    const s = getSettings();
    const want = !!(s.telegram.botToken && s.bot && s.bot.enabled);
    if (want && !status.running) { stopFlag = false; loop(++loopId); }
    if (!want && status.running) { stopFlag = true; loopId++; status.running = false; }
  }
  function restart() { stopFlag = true; loopId++; status.running = false; setTimeout(sync, 100); }

  function info() {
    const { shop, list, want } = shopOffers();
    return { ...status, shopFound: !!shop, shopHost: want, offers: list.length, peptides: new Set(list.map(o => o.peptide).filter(Boolean)).size,
      shopScanned: shop ? shop.lastScan || 0 : 0, alarms: D.alarms.length, pending: Object.keys(D.pending).length, today: D.stats[nl().day] || null };
  }

  return {
    _t: { handle: u => handle(u), extrasTick, data: () => D, status, refreshLive, competeText }, // alleen voor tests
    // Per nieuwsbericht één zin uitleg (AI). Geeft een lijst met zinnen in dezelfde volgorde, of [] als het niet lukt.
    explainNews: async items => {
      const a = st().ai || {};
      if (a.enabled === false || !a.key || !items.length) return [];
      const sys = 'Je helpt een Nederlandstalige Telegram-groep over peptides. Geef voor elk nieuwsbericht precies één korte zin (hooguit 20 woorden) in gewoon Nederlands: wat betekent dit nieuws of waarom is het interessant. Alleen op basis van de kop, niets verzinnen. Geen medisch advies, geen doseringen, geen shops of producten. Antwoord ALLEEN met JSON: een lijst met per bericht het nummer en de zin, bijvoorbeeld [{"n":1,"uitleg":"…"},{"n":2,"uitleg":"…"}].';
      try {
        const out = await ai.ask(sys, [{ role: 'user', text: items.map((x, i) => `${i + 1}. ${x.titleNl || x.title} (${x.source})`).join('\n') }]);
        const m = /\[[\s\S]*\]/.exec(out || '');
        const arr = m ? JSON.parse(m[0]) : [];
        if (!Array.isArray(arr)) return [];
        // Op nummer koppelen (zo komt een uitleg nooit bij het verkeerde bericht); losse zinnen op volgorde.
        const res = [];
        arr.forEach((x, i) => {
          const n = x && typeof x === 'object' ? +x.n : i + 1;
          const t = x && typeof x === 'object' ? x.uitleg || x.text || '' : x;
          if (n >= 1 && n <= items.length) res[n - 1] = String(t || '').replace(/\s+/g, ' ').trim().slice(0, 200);
        });
        return res;
      } catch (e) { status.error = 'AI: ' + e.message; return []; }
    },
    aiTest: async q => { await groupName(); return ai.ask(aiSystem(), [{ role: 'user', text: q }]); }, aiSystem,
    drafts: () => (D.xDrafts || []).slice(0, 40), makeVideo: id => makeVideo(id), videoReady: () => video.available(),
    publishDraft: async (id, targets) => { const d = (D.xDrafts || []).find(x => x.id === id); if (!d) throw new Error('Bericht niet gevonden'); return publishDraftNow(d, targets); },
    plan: () => D.plan || { items: [] }, makePlan,
    sync, restart, info, chats: () => status.chats, postSpotlight, pinHelp, setNews, postPoll, postQuiz, postStock, sendBackup, checkPromo, checkAnnouncements, postStandings, announceWinner, postInviteAnnouncement, postWeekly,
    members: async () => { const c = (getSettings().telegram.chats || [])[0]; return c ? tg('getChatMemberCount', { chat_id: c }) : 0; },
    dashboard: () => ({ stats: D.stats, scores: Object.values(D.scores || {}).sort((a, b) => b.pts - a.pts).slice(0, 10), alarms: D.alarms.length,
      polls: (D.polls || []).slice(0, 5), quizzes: (D.quizzes || []).length, compete: competition().rows.length }),
    // "Nu sturen" in de Poster: alleen naar jou, niet ook in de groep.
    sendXNow: async () => { let n = 0; for (const k of ['news', 'tip', 'deal']) if (await makeXDraftOnly(k).catch(() => false)) n++; return n; },
    preview: { deals: cmdDeals, price: cmdPrice, list: cmdList, info: cmdInfo, calc: cmdCalc, coa: cmdCoa, spotlight: () => { const i = D.spotIdx; const t = spotlightText(); D.spotIdx = i; save(); return t; }, stats: statsText, help, stock: () => stockText(), invite: () => `🏆 Tussenstand ${monthName(contestMonth())}\n\n${standings(contestMonth(), 10)}${prizeText()}`, pinhelp: pinHelpText, adminhelp: adminHelp, compete: () => competeText(true), wishes: wishesText, top: cmdTop,
      deal: async () => { const it = xDeal(); return it ? { text: it.text, png: await png(it) } : null; } },
  };
};
