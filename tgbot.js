// Ghost Poster: de Telegram-bot in je groep.
// - beantwoordt /deals, /prijs <peptide> en /peptides met prijzen van ÉÉN shop (bijv. nlpeptideshop.nl)
// - heet nieuwe leden welkom
// - kan het dagelijkse nieuws vastpinnen (dat doet social.js na het plaatsen)
// Werkt met "long polling" (getUpdates): geen webhook of open poort nodig, dus ook op een telefoon.

module.exports = function createBot({ getSettings, saveSettings, tg, pwData, money }) {
  const st = () => getSettings().bot;
  const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const host = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };

  const status = { running: false, error: '', lastUpdate: 0, answered: 0, chats: [] };
  let stopFlag = false, loopId = 0;

  // ---------- Prijzen van de gekozen shop ----------
  function shopOffers() {
    const s = st();
    const want = String(s.shop || '').replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').toLowerCase();
    const { shops, offers } = pwData(s.region || 'nl');
    const shop = shops.find(x => host(x.url).toLowerCase() === want);
    if (!shop) return { shop: null, list: [], want };
    const list = offers.filter(o => o.shopId === shop.id && o.price > 0);
    return { shop, list, want };
  }
  const cur = () => (st().region === 'us' ? 'USD' : 'EUR');
  const line = o => {
    const dose = o.dose || o.variant || '';
    const per = o.perMg ? ` · ${money(o.perMg, cur())}/mg` : '';
    const stock = o.inStock === false ? ' · <i>uitverkocht</i>' : '';
    return `• <a href="${esc(o.url)}">${esc(o.peptide || o.name)}${dose ? ' ' + esc(dose) : ''}</a>: <b>${esc(money(o.priceBase ?? o.price, cur()))}</b>${per}${stock}`;
  };
  const shopLink = shop => `\n\n🛒 <a href="${esc(shop.url)}">${esc(host(shop.url))}</a>`;
  const notFound = want => `De prijzen van ${esc(want)} zijn nu even niet beschikbaar. Probeer het later nog eens.`;

  function cmdDeals() {
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return notFound(want);
    // Per peptide de goedkoopste prijs per mg (op voorraad).
    const best = new Map();
    // Op voorraad gaat voor; is alles van een peptide uitverkocht, dan tonen we die als "uitverkocht".
    const better = (o, b) => !b || ((o.inStock !== false) !== (b.inStock !== false) ? o.inStock !== false : o.perMg < b.perMg);
    for (const o of list) {
      if (!o.peptide || !o.perMg || (o.peptides && o.peptides.length !== 1)) continue;
      if (better(o, best.get(o.peptide))) best.set(o.peptide, o);
    }
    const rows = [...best.values()].sort((a, b) => a.peptide.localeCompare(b.peptide)).slice(0, 25);
    if (!rows.length) return notFound(want);
    return `🔥 <b>Prijzen bij ${esc(host(shop.url))}</b>\n<i>Per peptide de voordeligste verpakking</i>\n\n${rows.map(line).join('\n')}\n\nZoek een peptide met /prijs, bijvoorbeeld <code>/prijs bpc</code>${shopLink(shop)}`;
  }

  function cmdPrice(q) {
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return notFound(want);
    const nq = norm(q);
    if (!nq) return 'Typ achter /prijs welke peptide je zoekt, bijvoorbeeld:\n<code>/prijs bpc</code>\n<code>/prijs retatrutide</code>\n\nAlle peptides: /peptides';
    const hits = list.filter(o => norm(o.peptide).includes(nq) || norm(o.name).includes(nq))
      .sort((a, b) => (a.inStock === false) - (b.inStock === false) || (a.totalMg || 0) - (b.totalMg || 0) || a.priceBase - b.priceBase).slice(0, 20);
    if (!hits.length) return `"${esc(q)}" heb ik niet gevonden bij ${esc(host(shop.url))}.\n\nBekijk alle peptides met /peptides`;
    const peps = [...new Set(hits.map(o => o.peptide).filter(Boolean))];
    return `💰 <b>${esc(peps.length === 1 ? peps[0] : q)} bij ${esc(host(shop.url))}</b>\n\n${hits.map(line).join('\n')}${shopLink(shop)}`;
  }

  function cmdList() {
    const { shop, list, want } = shopOffers();
    if (!shop || !list.length) return notFound(want);
    const peps = [...new Set(list.filter(o => o.peptide).map(o => o.peptide))].sort((a, b) => a.localeCompare(b));
    return `🧪 <b>Peptides bij ${esc(host(shop.url))}</b> (${peps.length})\n\n${peps.map(p => esc(p)).join(' · ')}\n\nPrijs opvragen: <code>/prijs naam</code>${shopLink(shop)}`;
  }

  const help = () => `👋 <b>Hallo! Dit kan ik:</b>\n\n/deals – de prijzen per peptide\n/prijs bpc – de prijs van één peptide\n/peptides – alle peptides\n\nPrijzen van ${esc(st().shop)}.`;

  // ---------- Berichten verwerken ----------
  const lastReply = new Map();
  async function handle(u) {
    const m = u.message || u.channel_post;
    if (!m || !m.chat) return;
    const chat = m.chat;
    if (!status.chats.some(c => c.id === String(chat.id))) {
      status.chats.unshift({ id: String(chat.id), title: chat.title || chat.username || [chat.first_name, chat.last_name].filter(Boolean).join(' '), type: chat.type });
      status.chats = status.chats.slice(0, 20);
    }
    if (Date.now() / 1000 - (m.date || 0) > 300) return; // oude berichten (bijv. na een herstart) niet meer beantwoorden
    const s = st();

    // Welkom voor nieuwe leden
    if (m.new_chat_members && s.welcome && s.welcome.enabled) {
      const names = m.new_chat_members.filter(x => !x.is_bot).map(x => x.first_name || x.username || 'daar');
      if (names.length) {
        const text = esc(String(s.welcome.text || 'Welkom {naam}!')).replace(/\{naam\}/g, names.join(', ')).replace(/\{shop\}/g, esc(s.shop));
        await tg('sendMessage', { chat_id: chat.id, text, parse_mode: 'HTML', disable_web_page_preview: true });
      }
      return;
    }

    const t = String(m.text || '').trim();
    const c = /^\/([a-z_]+)(?:@(\w+))?(?:\s+([\s\S]*))?$/i.exec(t);
    if (!c || !s.commands) return;
    const [, cmd, to, arg] = c;
    if (to && status.username && to.toLowerCase() !== status.username.toLowerCase()) return; // commando voor een andere bot
    let reply = '';
    switch (cmd.toLowerCase()) {
      case 'deals': case 'prijzen': reply = cmdDeals(); break;
      case 'prijs': case 'price': reply = cmdPrice(arg || ''); break;
      case 'peptides': case 'lijst': reply = cmdList(); break;
      case 'start': case 'help': reply = help(); break;
      default: return;
    }
    // Niet spammen: per chat hooguit één antwoord per 3 seconden.
    const k = String(chat.id);
    if (Date.now() - (lastReply.get(k) || 0) < 3000) return;
    lastReply.set(k, Date.now());
    await tg('sendMessage', { chat_id: chat.id, text: reply, parse_mode: 'HTML', disable_web_page_preview: true, reply_to_message_id: m.message_id, allow_sending_without_reply: true });
    status.answered++;
  }

  // ---------- Luisteren (long polling) ----------
  async function loop(id) {
    status.running = true; status.error = '';
    try {
      const me = await tg('getMe');
      status.username = me.username;
      await tg('setMyCommands', { commands: [
        { command: 'deals', description: 'Prijzen per peptide' },
        { command: 'prijs', description: 'Prijs van één peptide, bijv. /prijs bpc' },
        { command: 'peptides', description: 'Alle peptides' },
        { command: 'help', description: 'Wat kan deze bot?' },
      ] }).catch(() => {});
    } catch (e) { status.error = e.message; }
    while (!stopFlag && id === loopId) {
      try {
        const s = getSettings();
        const ups = await tg('getUpdates', { offset: (s.bot.offset || 0) + 1, timeout: 25, allowed_updates: ['message', 'channel_post'] }, 35000);
        status.error = ''; status.lastUpdate = Date.now();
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
    return { ...status, shopFound: !!shop, shopHost: want, offers: list.length, peptides: new Set(list.map(o => o.peptide).filter(Boolean)).size, shopScanned: shop ? shop.lastScan || 0 : 0 };
  }

  return { sync, restart, info, chats: () => status.chats, preview: { deals: cmdDeals, price: cmdPrice, list: cmdList } };
};
