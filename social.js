// Ghost Poster: berichten plaatsen op X (Twitter), Telegram, Facebook en Instagram.
// - direct plaatsen of inplannen, met foto
// - kant-en-klare berichten van de bot met één tik (of automatisch) op X, Facebook, Instagram (feed, reel, story)
// - aparte tekst voor X (280 tekens) mogelijk; met X Premium lange berichten tot 25.000 tekens
// - deal-berichten maken uit de prijsvolger (beste prijs per mg, prijsdalingen)
// - automatisch: dagelijkse top-deals en grote prijsdalingen
//
// Sleutels staan alleen op de server in data/social/settings.json en gaan nooit terug naar de browser.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const quiet = require('./quiet');

module.exports = function createSocial({ dir }) {
  const DATA = path.join(dir, 'data', 'social');
  const MEDIA = path.join(DATA, 'media');
  const file = n => path.join(DATA, n);
  const load = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
  const save = (n, v) => { fs.mkdirSync(DATA, { recursive: true }); fs.writeFileSync(file(n), JSON.stringify(v, null, 1), { mode: 0o600 }); };

  const DEFAULTS = {
    x: { apiKey: '', apiSecret: '', accessToken: '', accessSecret: '' },
    telegram: { botToken: '', chats: [] },
    meta: { appId: '', pageId: '', pageName: '', pageToken: '', igId: '', igUser: '', pages: [], longLived: false, linkedAt: 0 },
    auto: {
      daily: { enabled: false, time: '19:00', region: 'nl', count: 5, targets: ['x', 'telegram'], last: '' },
      drops: { enabled: false, region: 'nl', minPct: 15, targets: ['telegram'], lastSeen: 0 },
      news: { enabled: false, time: '09:00', count: 5, translate: true, explain: true, targets: ['telegram'], last: '' },
    },
    footer: '',
    // Onder elk bericht: wisselende link (elke keer de volgende) en hashtags.
    promos: ['🛒 nlpeptideshop.nl', '💬 peptidepraat.nl', '🔬 itidelabs.com'], promoIdx: 0,
    hashtags: '#peptides #peptiden', autoTags: true,
    // De bot in je Telegram-groep: commando's (/deals, /prijs) met prijzen van één shop, welkom, nieuws vastpinnen.
    bot: {
      enabled: true, commands: true, shop: 'nlpeptideshop.nl', region: 'nl', pinNews: true, cleanService: true, offset: 0,
      welcome: { enabled: true, text: '👋 Welkom {naam}!\n\n💰 /deals – de actuele prijzen van {shop}\n📚 /info bpc – uitleg over een peptide\n🧮 /reken – rekenhulp\n🔔 /alarm bpc 8 – bericht als de prijs zakt\n\nLees ook even de /regels. Alles wat ik kan: /help' },
      captcha: { enabled: false, minutes: 5 },
      flood: { enabled: true, messages: 6, seconds: 10, muteMinutes: 10 },
      antispam: { enabled: true, maxWarn: 3, muteHours: 24, words: '', whitelist: 'peptidepraat.nl itidelabs.com nlpeptideshop.nl pubmed.ncbi.nlm.nih.gov ncbi.nlm.nih.gov nih.gov clinicaltrials.gov wikipedia.org janoshik.com fda.gov ema.europa.eu' },
      rules: { text: '📜 Groepsregels\n\n1. Wees respectvol tegen elkaar.\n2. Geen reclame en geen links naar andere shops of groepen.\n3. Geen spam, scams of crypto-aanbiedingen.\n4. Alles hier is informatie, geen medisch advies.\n\nWie de regels breekt, krijgt een waarschuwing. Na 3 waarschuwingen mag je 24 uur niets sturen.' },
      discount: { text: '' },
      alarms: { enabled: true },
      spotlight: { enabled: true, day: 1, time: '12:00' },
      summary: { enabled: true, time: '21:00' },
      xdrafts: { enabled: true, group: true, news: '09:30', tip: '14:00', deal: '19:00', drops: true, video: true },
      images: true,
      stock: { enabled: true, times: ['11:00'] },
      invite: { enabled: true, weekly: true, time: '18:00', prize: '', prizes: ['Gratis vial naar keuze (t.w.v. max. €55) bij je volgende bestelling', '15% korting op je volgende bestelling', '10% korting op je volgende bestelling'], min: 3 },
      announce: { enabled: true }, weekly: { enabled: true, day: 0, time: '10:00' }, xGroupLink: true, promo: { enabled: true }, watchdog: { enabled: true }, backup: { enabled: true, time: '03:30' },
      ai: { enabled: true, key: '', model: '', daily: 400, perUser: 30 },
      poll: { enabled: true, day: 4, time: '19:30' },
      quiz: { enabled: true, days: [3, 0], time: '20:00' },
      compete: { enabled: true, time: '10:00', minPct: 5, discount: 0, until: '', ignore: [] },
      wishes: { enabled: true, day: 1, time: '10:00' },
      // Prijzen, adventskalender, mijlpalen (500 leden …), welkomstcadeau, "Nieuwe lage prijzen", weekstart voor jou
      prize: { text: 'gratis BAC-water (10 ml) bij je volgende bestelling', days: 3 },
      advent: { enabled: true, time: '12:00', prizes: ['gratis BAC-water (10 ml) bij je volgende bestelling', 'gratis 10 naalden bij je volgende bestelling', 'gratis alcoholdoekjes bij je volgende bestelling'] }, milestone: { enabled: true },
      welcomeGift: { enabled: true, text: 'gratis BAC-water (10 ml) bij je eerste bestelling' },
      launch: { enabled: true, from: '2027-01-01' }, weekstart: { enabled: true, day: 1, time: '09:15' },
      // Kant-en-klare berichten van de bot meteen zelf plaatsen (zonder op een knop te tikken). Standaard uit.
      autopost: { enabled: false, targets: ['x', 'facebook', 'instagram'] },
      // Reclame-rem: hooguit zoveel verkoopberichten per dag in de groep, met minstens zoveel uur ertussen.
      ads: { enabled: true, perDay: 2, gapHours: 4 },
      // Wie in de groep peptides probeert te verkopen, wordt meteen verbannen (jij krijgt een bericht met een knop om het terug te draaien).
      sellers: { enabled: true, names: true, notice: true },
      // AI-weekplanning: elke week schrijft de AI posts voor de komende week; jij keurt ze goed in Telegram.
      plan: { enabled: true, day: 0, time: '17:00', count: 7, postTime: '12:00', targets: ['telegram', 'x', 'facebook', 'instagram'] },
      faq: { enabled: true, items: [
        { keys: 'betalen, betaal, ideal, betaling, bunq', answer: 'Betalen gaat met iDEAL via een bunq-betaallink. Je ziet de betaalknop meteen na je bestelling en krijgt de link ook per mail.' },
        { keys: 'verzendkosten, verzending kost, wat kost verzend, gratis verzend, verzenden naar', answer: 'Verzending: Nederland €7,50, België €9,95, Duitsland en andere EU-landen vanaf €10,50. Binnen de EU gratis vanaf €175. Je ziet de verzendkosten altijd voordat je bestelt.' },
        { keys: 'levertijd, hoe snel, wanneer binnen, verzonden, bezorgd, wanneer komt', answer: 'Zodra je betaling binnen is, wordt je bestelling verstuurd. In Nederland heb je je pakket meestal binnen 1–2 werkdagen. Naar België en andere landen kan het iets langer duren.' },
        { keys: 'discreet, verpakking, neutraal', answer: 'Ja, alles gaat in een neutrale verpakking, zonder productnamen aan de buitenkant.' },
        { keys: 'coa, labtest, lab test, certificaat, zuiverheid', answer: 'Bij elke bestelling krijg je de labtest (COA) van jouw batch, gedaan door een extern lab. De link staat in je bevestigingsmail en op je bestelpagina. Typ ook /coa bpc in de groep.' },
        { keys: 'bestelnummer kwijt, bestelling kwijt, bevestigingsmail', answer: 'Je bestelnummer staat in de bevestigingsmail (kijk ook even in je spam). Niet gevonden? Mail naar info@nlpeptideshop.nl.' },
        { keys: 'dosering, doseren, hoeveel moet ik, hoeveel spuit', answer: 'We geven geen gebruiks- of doseringsadvies: alle producten zijn alleen voor onderzoek (research use only). Voor het omrekenen van mg naar ml en units kun je /reken gebruiken.' },
      ] },
      adminId: 0, adminName: '', adminCode: '',
    },
  };
  const merge = (a, b) => {
    const out = { ...a };
    for (const k of Object.keys(b || {})) out[k] = a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? merge(a[k], b[k]) : b[k];
    return out;
  };
  const news = require('./news')({ dir });
  let settings = merge(DEFAULTS, load('settings.json', {}));
  // Eenmalig: het dagelijkse peptide-nieuws aanzetten (09:00, Telegram). Wie het daarna zelf uitzet, houdt het uit.
  // Eenmalig: X Premium aan (lange berichten tot 25.000 tekens), want het account heeft Premium.
  if (!settings.autoOn2) { if (settings.x.premium == null) settings.x.premium = true; settings.autoOn2 = true; save('settings.json', settings); }
  // Eenmalig: prijzen voor de uitnodigingswedstrijd (top 3, minimaal 3 nieuwe leden).
  if (!settings.autoOn4) {
    const v = settings.bot.invite;
    if (!v.prize && !(v.prizes || []).some(Boolean)) v.prizes = ['Gratis vial naar keuze (t.w.v. max. €55) bij je volgende bestelling', '15% korting op je volgende bestelling', '10% korting op je volgende bestelling'];
    if (!v.min) v.min = 3;
    settings.autoOn4 = true; save('settings.json', settings);
  }
  // Eenmalig: prijzen duidelijker (vial t.w.v. max. €55 bij de volgende bestelling).
  if (!settings.autoOn5) {
    const v = settings.bot.invite;
    if (String(v.prizes) === 'Gratis vial naar keuze,15% korting,10% korting') v.prizes = ['Gratis vial naar keuze (t.w.v. max. €55) bij je volgende bestelling', '15% korting op je volgende bestelling', '10% korting op je volgende bestelling'];
    settings.autoOn5 = true; save('settings.json', settings);
  }
  // Eenmalig: de groep heeft een nieuwe openbare link (t.me/peptidetilburg → t.me/peptidepraat).
  // Overal in de instellingen de oude naam vervangen (koppeling, links onder berichten, teksten).
  if (!settings.autoOn6) {
    const fix = v => typeof v === 'string' ? v.replace(/peptidetilburg/gi, 'peptidepraat')
      : Array.isArray(v) ? v.map(fix) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)])) : v;
    const before = JSON.stringify(settings);
    settings = fix(settings);
    settings.autoOn6 = true; save('settings.json', settings);
    if (before !== JSON.stringify(settings).replace(',"autoOn6":true', '')) console.log('  ✅ Groepslink bijgewerkt naar t.me/peptidepraat');
  }
  // Eenmalig: de knop "ik ben geen bot" uit (nieuwe leden worden niet meer verwijderd).
  if (!settings.autoOn7) { settings.bot.captcha.enabled = false; settings.autoOn7 = true; save('settings.json', settings); }
  // Eenmalig: voorraadoverzicht van 3× naar 1× per dag (11:00).
  if (!settings.autoOn3) {
    if (String(settings.bot.stock.times) === '11:00,16:00,20:30') settings.bot.stock.times = ['11:00'];
    settings.autoOn3 = true; save('settings.json', settings);
  }
  if (!settings.autoOn1) {
    Object.assign(settings.auto.news, { enabled: true, targets: settings.auto.news.targets.length ? settings.auto.news.targets : ['telegram'] });
    settings.autoOn1 = true;
    save('settings.json', settings);
  }
  let posts = load('posts.json', []);
  const saveSettings = () => save('settings.json', settings);
  const savePosts = () => save('posts.json', posts.slice(0, 1000));

  const hasX = () => !!(settings.x.apiKey && settings.x.apiSecret && settings.x.accessToken && settings.x.accessSecret);
  // Premium: zelf ingesteld, anders wat X zelf meldt (subscription_type).
  const xPremium = () => settings.x.premium != null ? !!settings.x.premium : /premium/i.test(settings.x.premiumAuto || '');
  const xLimit = () => xPremium() ? 25000 : 280;
  const hasTg = () => !!(settings.telegram.botToken && settings.telegram.chats.length);
  const meta = require('./meta')({ getSettings: () => settings, saveSettings });
  const TARGETS = ['x', 'telegram', 'facebook', 'instagram'];
  const mask = s => s ? '••••' + String(s).slice(-4) : '';
  const publicSettings = () => ({
    x: { apiKey: mask(settings.x.apiKey), apiSecret: mask(settings.x.apiSecret), accessToken: mask(settings.x.accessToken), accessSecret: mask(settings.x.accessSecret), ready: hasX(), user: settings.x.user || '', premium: xPremium(), premiumAuto: settings.x.premiumAuto || '', premiumSet: settings.x.premium ?? null, limit: xLimit() },
    telegram: { botToken: mask(settings.telegram.botToken), chats: settings.telegram.chats, ready: hasTg(), bot: settings.telegram.bot || '' },
    meta: { ready: meta.ready(), igReady: meta.igReady(), pageName: settings.meta.pageName, igUser: settings.meta.igUser, pages: settings.meta.pages || [], longLived: !!settings.meta.longLived, appId: settings.meta.appId || '', linkedAt: settings.meta.linkedAt || 0 },
    bot: { ...settings.bot, offset: undefined, ai: { ...settings.bot.ai, key: mask(settings.bot.ai.key), hasKey: !!settings.bot.ai.key } },
    auto: settings.auto, footer: settings.footer, promos: settings.promos, promoIdx: settings.promoIdx, hashtags: settings.hashtags, autoTags: settings.autoTags,
  });

  // ---------- X (Twitter) ----------
  // OAuth 1.0a (gebruikerscontext): de 4 sleutels uit de X Developer Portal.
  const pct = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  function oauthHeader(method, url, query = {}) {
    const o = {
      oauth_consumer_key: settings.x.apiKey, oauth_nonce: crypto.randomBytes(16).toString('hex'),
      oauth_signature_method: 'HMAC-SHA1', oauth_timestamp: String(Math.floor(Date.now() / 1000)),
      oauth_token: settings.x.accessToken, oauth_version: '1.0',
    };
    const all = { ...query, ...o };
    const params = Object.keys(all).sort().map(k => `${pct(k)}=${pct(all[k])}`).join('&');
    const base = [method.toUpperCase(), pct(url), pct(params)].join('&');
    const key = `${pct(settings.x.apiSecret)}&${pct(settings.x.accessSecret)}`;
    o.oauth_signature = crypto.createHmac('sha1', key).update(base).digest('base64');
    return 'OAuth ' + Object.keys(o).sort().map(k => `${pct(k)}="${pct(o[k])}"`).join(', ');
  }
  async function xErr(r) {
    let t = ''; try { t = await r.text(); } catch {}
    let msg = t;
    try { const j = JSON.parse(t); msg = j.detail || j.title || (j.errors && j.errors.map(e => e.message || e.detail).join('; ')) || t; } catch {}
    if (r.status === 401) msg = 'Sleutels kloppen niet (401). ' + msg;
    if (r.status === 403) msg = 'Geen toestemming (403). Staat je app op "Read and write" en heb je daarna nieuwe access tokens gemaakt? ' + msg;
    if (r.status === 429) msg = 'Limiet bereikt (429), probeer het later opnieuw. ' + msg;
    return new Error(`X: ${String(msg).slice(0, 300)}`);
  }
  async function xMe() {
    // subscription_type: None | Basic | Premium | PremiumPlus
    const url = 'https://api.x.com/2/users/me', q = { 'user.fields': 'subscription_type' };
    const r = await fetch(url + '?user.fields=subscription_type', { headers: { Authorization: oauthHeader('GET', url, q) } });
    if (!r.ok) throw await xErr(r);
    return (await r.json()).data;
  }
  async function xUpload(media) {
    const buf = fs.readFileSync(path.join(MEDIA, media.file));
    // Nieuwe v2-upload, met de oude v1.1 als reserve.
    for (const url of ['https://api.x.com/2/media/upload', 'https://upload.twitter.com/1.1/media/upload.json']) {
      const fd = new FormData();
      fd.append('media', new Blob([buf], { type: media.type }), media.file);
      if (url.includes('/2/')) fd.append('media_category', 'tweet_image');
      const r = await fetch(url, { method: 'POST', headers: { Authorization: oauthHeader('POST', url) }, body: fd });
      if (r.ok) { const j = await r.json(); const id = j.media_id_string || (j.data && j.data.id); if (id) return id; }
      else if (url.includes('1.1')) throw await xErr(r);
    }
    throw new Error('X: foto uploaden mislukt');
  }
  async function xPost(text, media) {
    const body = { text };
    if (media) body.media = { media_ids: [await xUpload(media)] };
    const url = 'https://api.x.com/2/tweets';
    const r = await fetch(url, { method: 'POST', headers: { Authorization: oauthHeader('POST', url), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw await xErr(r);
    const id = (await r.json()).data.id;
    return { id, url: `https://x.com/${settings.x.user || 'i'}/status/${id}` };
  }

  // ---------- Telegram ----------
  async function tg(method, payload, ms = 60000) {
    // Stille modus: geplande/automatische berichten niet naar groepen of kanalen (privéberichten aan jou wel)
    if (quiet.isAuto() && (settings.bot || {}).autoGroup !== true && /^(send|forward|copy|pin)/.test(method)) {
      const chat = String((payload instanceof FormData ? payload.get('chat_id') : (payload || {}).chat_id) || '');
      if (chat.startsWith('-') || chat.startsWith('@') || (settings.telegram.chats || []).map(String).includes(chat)) {
        console.log(`🤫 Stille modus: automatisch ${method} naar ${chat} overgeslagen`);
        return { message_id: 0, chat: { id: chat }, skipped: true };
      }
    }
    const url = `https://api.telegram.org/bot${settings.telegram.botToken}/${method}`;
    const signal = AbortSignal.timeout(ms);
    const r = payload instanceof FormData ? await fetch(url, { method: 'POST', body: payload, signal })
      : await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload || {}), signal });
    const j = await r.json().catch(() => ({}));
    if (!j.ok) {
      let msg = j.description || `HTTP ${r.status}`;
      if (/chat not found/i.test(msg)) msg += ' (klopt de chat-naam en is de bot lid van het kanaal of de groep?)';
      if (/not enough rights|administrator/i.test(msg)) msg += ' (maak de bot beheerder van het kanaal met recht om berichten te plaatsen)';
      if (r.status === 401) msg = 'Bot-token klopt niet';
      throw new Error('Telegram: ' + msg);
    }
    return j.result;
  }
  const tgLink = (chat, m) => {
    if (m.chat && m.chat.username) return `https://t.me/${m.chat.username}/${m.message_id}`;
    const id = String(m.chat ? m.chat.id : chat);
    return id.startsWith('-100') ? `https://t.me/c/${id.slice(4)}/${m.message_id}` : '';
  };
  async function tgPost(chat, text, media, html) {
    let m;
    const mode = html ? { parse_mode: 'HTML' } : {};
    if (html) text = html;
    if (media && text.length <= 1024) {
      const fd = new FormData();
      fd.append('chat_id', chat); fd.append('caption', text);
      if (html) fd.append('parse_mode', 'HTML');
      fd.append('photo', new Blob([fs.readFileSync(path.join(MEDIA, media.file))], { type: media.type }), media.file);
      m = await tg('sendPhoto', fd);
    } else {
      if (media) {
        const fd = new FormData();
        fd.append('chat_id', chat);
        fd.append('photo', new Blob([fs.readFileSync(path.join(MEDIA, media.file))], { type: media.type }), media.file);
        await tg('sendPhoto', fd);
      }
      m = await tg('sendMessage', { chat_id: chat, text, ...mode, disable_web_page_preview: !!html });
    }
    return { id: m.message_id, url: tgLink(chat, m) };
  }

  // ---------- Tekens tellen zoals X ----------
  // X telt elke link als 23 tekens en de meeste emoji en CJK-tekens als 2.
  function xLength(text) {
    const urlRe = /https?:\/\/\S+/g;
    let n = 0;
    const rest = text.replace(urlRe, () => { n += 23; return ''; });
    for (const ch of rest) {
      const c = ch.codePointAt(0);
      n += (c <= 0x10FF || (c >= 0x2000 && c <= 0x200D) || (c >= 0x2010 && c <= 0x201F) || (c >= 0x2032 && c <= 0x2037)) ? 1 : 2;
    }
    return n;
  }

  // ---------- Plaatsen ----------
  // ---------- Afsluiter: vaste tekst, wisselende link en hashtags ----------
  const TAGS = [[/retatrutide/i, '#retatrutide'], [/tirzepatide|mounjaro|zepbound/i, '#tirzepatide'], [/semaglutide|ozempic|wegovy/i, '#semaglutide'],
    [/glp-?1/i, '#GLP1'], [/bpc-?157/i, '#BPC157'], [/tb-?500/i, '#TB500'], [/ghk-?cu/i, '#GHKCu'], [/ipamorelin/i, '#ipamorelin'], [/cjc-?1295/i, '#CJC1295'],
    [/mots-?c/i, '#MOTSc'], [/epitalon/i, '#epitalon'], [/orforglipron/i, '#orforglipron'], [/cagrilintide|cagrisema/i, '#cagrilintide'], [/\bNAD\+/, '#NAD'],
    [/tesamorelin/i, '#tesamorelin'], [/\bFDA\b/, '#FDA']];
  function tagsFor(text) {
    const fixed = String(settings.hashtags || '').split(/[\s,]+/).filter(Boolean).map(t => t.startsWith('#') ? t : '#' + t);
    const auto = settings.autoTags !== false ? TAGS.filter(([re]) => re.test(text)).map(([, t]) => t) : [];
    const inText = new Set((text.match(/#[\p{L}\p{N}_]+/gu) || []).map(t => t.toLowerCase()));
    const out = [];
    for (const t of [...auto, ...fixed]) if (!inText.has(t.toLowerCase()) && !out.some(o => o.toLowerCase() === t.toLowerCase())) out.push(t);
    return out.slice(0, 6);
  }
  // peek = alleen kijken (de wisselende link schuift dan niet door).
  function makeFooter(text, peek) {
    const parts = [];
    if ((settings.footer || '').trim()) parts.push(settings.footer.trim());
    const promos = settings.promos || [];
    if (promos.length) {
      const i = (settings.promoIdx || 0) % promos.length;
      if (!text.includes(promos[i])) parts.push(promos[i]);
      if (!peek) { settings.promoIdx = (i + 1) % promos.length; saveSettings(); }
    }
    const tags = tagsFor(text);
    if (tags.length) parts.push(tags.join(' '));
    return parts.join('\n\n');
  }
  const footerOf = post => post.footer != null ? post.footer : (settings.footer || '').trim();
  const withFooter = (t, f = (settings.footer || '').trim()) => f && !t.includes(f) ? `${t}\n\n${f}` : t;
  const escHtml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const withFooterHtml = (h, f) => f ? `${h}\n\n${escHtml(f)}` : h;
  async function publish(post) {
    post.status = 'sending'; savePosts();
    post.results = post.results || {};
    const foot = footerOf(post);
    const text = withFooter(post.text, foot);
    const jobs = [];
    if (post.targets.includes('x') && !(post.results.x && post.results.x.ok)) {
      jobs.push((async () => {
        try {
          if (!hasX()) throw new Error('X is nog niet gekoppeld');
          const t = post.textX ? withFooter(post.textX, foot) : text;
          if (xLength(t) > xLimit()) throw new Error(`Tekst is te lang voor X (${xLength(t)}/${xLimit()})` + (xPremium() ? '' : '. Heb je X Premium? Zet het aan bij Koppelen.'));
          post.results.x = { ok: true, ...(await xPost(t, post.media)), t: Date.now() };
        } catch (e) { post.results.x = { ok: false, error: e.message, t: Date.now() }; }
      })());
    }
    if (post.targets.includes('telegram')) {
      const chats = post.chats && post.chats.length ? post.chats : settings.telegram.chats;
      if (!settings.telegram.botToken || !chats.length) post.results.telegram = { ok: false, error: 'Telegram is nog niet gekoppeld', t: Date.now() };
      else jobs.push((async () => {
        const per = (post.results.telegram && post.results.telegram.chats) || {};
        for (const c of chats) {
          if (per[c] && per[c].ok) continue;
          try { per[c] = { ok: true, ...(await tgPost(c, text, post.media, post.html ? withFooterHtml(post.html, foot) : '')) }; } catch (e) { per[c] = { ok: false, error: e.message }; }
        }
        const vals = Object.values(per);
        const bad = vals.filter(v => !v.ok);
        post.results.telegram = { ok: !bad.length, chats: per, url: (vals.find(v => v.url) || {}).url || '', error: bad.map(v => v.error).join(' · '), t: Date.now() };
      })());
    }
    // Facebook en Instagram (Instagram alleen met foto)
    const buf = post.media ? fs.readFileSync(path.join(MEDIA, post.media.file)) : null;
    for (const t of ['facebook', 'instagram']) {
      if (!post.targets.includes(t) || (post.results[t] && post.results[t].ok)) continue;
      jobs.push((async () => {
        try {
          const cap = captionFor(text);
          post.results[t] = { ok: true, ...(t === 'facebook' ? await meta.fbPost(buf, cap) : await meta.igPhoto(buf, cap)), t: Date.now() };
        } catch (e) { post.results[t] = { ok: false, error: e.message, t: Date.now() }; }
      })());
    }
    await Promise.all(jobs);
    const res = post.targets.map(t => post.results[t]).filter(Boolean);
    post.status = res.every(r => r.ok) ? 'sent' : res.some(r => r.ok) ? 'partial' : 'failed';
    post.sentAt = Date.now();
    savePosts();
    return post;
  }

  // Facebook en Instagram: dezelfde tekst, met hashtags (op Instagram vinden mensen je daarmee).
  function captionFor(text) {
    const tags = tagsFor(text);
    return tags.length ? `${text}\n\n${tags.join(' ')}` : text;
  }

  // ---------- Kant-en-klare berichten van de bot plaatsen ----------
  // d = bericht uit "📤 Delen" ({ id, text, img, story, video, kind, label }).
  // targets: x, facebook, instagram (foto in de feed), reel (video op Instagram), story (Instagram-story).
  const DRAFT_TARGETS = ['x', 'facebook', 'instagram', 'reel', 'story'];
  // Facebook en Instagram (net als TikTok en YouTube) staan geen reclame of verkoop van peptides toe.
  // Daar gaan alleen informatieve berichten heen (d.safe): geen prijzen, deals, productfoto's of shoplinks.
  // X en Telegram krijgen alles.
  const STRICT = ['facebook', 'instagram', 'reel', 'story'];
  const infoCaption = text => captionFor(String(text).split('\n')
    .filter(l => !/https?:\/\/|\bt\.me\/|www\.|\b[a-z0-9-]+\.(nl|com|be|de|eu|shop|net|org|io|co)\b|[€$]\s?\d|\d\s?[€$]|\b(korting|kopen|bestel|deal|actie|aanbieding)\b/i.test(l))
    .join('\n').replace(/\n{3,}/g, '\n\n').trim());
  const pubAvailable = (d) => {
    const ok = !d || d.safe;
    return { x: hasX(), facebook: ok && meta.ready(), instagram: ok && meta.igReady(), reel: ok && meta.igReady(), story: ok && meta.igReady() };
  };
  async function publishDraft(d, targets, { makeVideo } = {}) {
    const read = f => f && fs.existsSync(path.join(MEDIA, f)) ? fs.readFileSync(path.join(MEDIA, f)) : null;
    const img = read(d.img), cap = infoCaption(d.text);
    d.published = d.published || {};
    const res = {};
    for (const t of targets.filter(x => DRAFT_TARGETS.includes(x))) {
      if (d.published[t] && d.published[t].ok) { res[t] = d.published[t]; continue; }
      try {
        let r;
        if (STRICT.includes(t) && !d.safe) throw new Error('Dit bericht gaat over prijzen of producten. Dat is op Facebook en Instagram niet toegestaan, dus alleen op X en Telegram.');
        if (t === 'x') {
          if (!hasX()) throw new Error('X is nog niet gekoppeld');
          if (xLength(d.text) > xLimit()) throw new Error(`Tekst is te lang voor X (${xLength(d.text)}/${xLimit()})`);
          r = await xPost(d.text, img ? { file: d.img, type: 'image/png' } : null);
        } else if (t === 'facebook') r = await meta.fbPost(img, cap);
        else if (t === 'instagram') r = await meta.igPhoto(img, cap);
        else if (t === 'story') r = await meta.igStory(read(d.story));
        else if (t === 'reel') {
          const v = d.video || (makeVideo ? await makeVideo(d.id) : null);
          if (!v) throw new Error('Er is geen video (ffmpeg ontbreekt of het bericht heeft geen plaatje)');
          r = await meta.igReel(read(v), cap);
        }
        res[t] = { ok: true, ...r, t: Date.now() };
      } catch (e) { res[t] = { ok: false, error: e.message, t: Date.now() }; }
      d.published[t] = res[t];
    }
    // Ook in de geschiedenis van de Poster (📜 Geplaatst) zetten.
    const vals = Object.values(res);
    if (vals.length) {
      const hist = { x: 'x', facebook: 'facebook', instagram: 'instagram', reel: 'instagram', story: 'instagram' };
      const results = {};
      for (const [t, r] of Object.entries(res)) if (!results[hist[t]] || r.ok) results[hist[t]] = r;
      posts.unshift({ id: crypto.randomBytes(6).toString('hex'), created: Date.now(), sentAt: Date.now(), text: d.text, textX: '', targets: Object.keys(results), chats: [],
        scheduleAt: 0, footer: '', media: d.img ? { file: d.img, type: 'image/png' } : null, html: '', source: 'bot: ' + (d.label || d.kind || 'bericht').replace(/^\S+\s/, ''),
        status: vals.every(r => r.ok) ? 'sent' : vals.some(r => r.ok) ? 'partial' : 'failed', results });
      savePosts();
    }
    return res;
  }

  function saveMedia(dataUrl) {
    const m = /^data:(image\/(png|jpe?g|gif|webp));base64,(.+)$/s.exec(dataUrl || '');
    if (!m) throw new Error('Alleen PNG, JPG, GIF of WEBP');
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > 5e6) throw new Error('Foto is groter dan 5 MB');
    fs.mkdirSync(MEDIA, { recursive: true });
    const name = crypto.randomBytes(8).toString('hex') + '.' + m[2].replace('jpeg', 'jpg');
    fs.writeFileSync(path.join(MEDIA, name), buf);
    return { file: name, type: m[1] };
  }

  function newPost({ text, textX, html, targets, chats, scheduleAt, media, source, footer }) {
    text = String(text || '').trim();
    if (!text) throw new Error('Tekst is leeg');
    targets = [].concat(targets || []).filter(t => TARGETS.includes(t));
    if (!targets.length) throw new Error('Kies minstens één platform');
    if (targets.includes('instagram') && !media) throw new Error('Instagram heeft een foto nodig. Voeg een foto toe of vink Instagram uit.');
    const post = {
      id: crypto.randomBytes(6).toString('hex'), created: Date.now(), text, textX: String(textX || '').trim(), targets,
      chats: [].concat(chats || []).filter(Boolean), scheduleAt: scheduleAt ? Number(scheduleAt) : 0,
      footer: footer != null ? footer : makeFooter(text + '\n' + (textX || '')),
      media: media || null, html: html || '', source: source || 'handmatig', status: 'scheduled', results: {},
    };
    posts.unshift(post); savePosts();
    return post;
  }

  // ---------- Deals uit de prijsvolger ----------
  const SYM = { EUR: '€', USD: '$' };
  const money = (v, cur) => {
    const n = v < 1000 ? v.toFixed(2) : v.toFixed(0); // exacte prijs (€215,96), alleen boven €1000 afgerond
    return (SYM[cur] || cur + ' ') + (cur === 'EUR' ? n.replace('.', ',') : n);
  };
  function pwData(region) {
    const d = path.join(dir, 'data', region);
    const read = (n, def) => { try { return JSON.parse(fs.readFileSync(path.join(d, n), 'utf8')); } catch { return def; } };
    const shops = read('shops.json', []);
    const offers = shops.flatMap(s => read(`offers-${s.id}.json`, []));
    return { shops, offers, changes: read('changes.json', []), cur: region === 'us' ? 'USD' : 'EUR' };
  }
  function bestDeals(region, count = 5) {
    const { offers, cur } = pwData(region);
    const best = new Map();
    for (const o of offers) {
      if (!o.perMg || !o.peptide || o.peptides?.length !== 1 || o.inStock === false) continue;
      const b = best.get(o.peptide);
      if (!b || o.perMg < b.perMg) best.set(o.peptide, o);
    }
    // Meest gevraagde peptides eerst: degene die bij de meeste shops te koop zijn.
    const pop = new Map();
    for (const o of offers) if (o.peptide) pop.set(o.peptide, (pop.get(o.peptide) || 0) + 1);
    const list = [...best.values()].sort((a, b) => (pop.get(b.peptide) || 0) - (pop.get(a.peptide) || 0)).slice(0, count);
    return { list, cur };
  }
  const L = (region, nl, en) => region === 'us' ? en : nl;
  function dealsText(region, count) {
    const { list, cur } = bestDeals(region, count);
    if (!list.length) return '';
    const head = L(region, '🔥 Beste peptide-deals van vandaag (prijs per mg)', '🔥 Best peptide deals today (price per mg)');
    const lines = list.map(o => `• ${o.peptide} ${o.dose || ''}: ${money(o.perMg, cur)}/mg (${money(o.priceBase, cur)}) @ ${o.shop}`.replace(/\s+:/, ':'));
    return `${head}\n\n${lines.join('\n')}`;
  }
  function dropText(region, c) {
    const cur = c.currency || (region === 'us' ? 'USD' : 'EUR');
    const p = Math.round((1 - c.new / c.old) * 100);
    return L(region,
      `📉 Prijsdaling -${p}%\n\n${c.name}${c.variant ? ' (' + c.variant + ')' : ''}\n${money(c.old, cur)} ➜ ${money(c.new, cur)} bij ${c.shop}\n\n${c.url}`,
      `📉 Price drop -${p}%\n\n${c.name}${c.variant ? ' (' + c.variant + ')' : ''}\n${money(c.old, cur)} ➜ ${money(c.new, cur)} at ${c.shop}\n\n${c.url}`);
  }
  function suggestions(region) {
    const out = [];
    const daily = dealsText(region, 5);
    if (daily) out.push({ kind: 'Top 5 deals', text: daily, textX: xPremium() ? '' : dealsText(region, 3) });
    const { list, cur } = bestDeals(region, 8);
    for (const o of list.slice(0, 4)) {
      out.push({ kind: 'Deal ' + o.peptide, text: L(region,
        `💰 Goedkoopste ${o.peptide} nu: ${money(o.perMg, cur)}/mg\n\n${o.name}${o.variant ? ' (' + o.variant + ')' : ''} voor ${money(o.priceBase, cur)} bij ${o.shop}\n\n${o.url}`,
        `💰 Cheapest ${o.peptide} right now: ${money(o.perMg, cur)}/mg\n\n${o.name}${o.variant ? ' (' + o.variant + ')' : ''} for ${money(o.priceBase, cur)} at ${o.shop}\n\n${o.url}`) });
    }
    const { changes } = pwData(region);
    const weekAgo = Date.now() - 7 * 864e5;
    const drops = changes.filter(c => c.old && c.new < c.old && c.t > weekAgo).sort((a, b) => (b.old - b.new) / b.old - (a.old - a.new) / a.old).slice(0, 4);
    for (const c of drops) out.push({ kind: 'Prijsdaling', text: dropText(region, c) });
    return out;
  }

  // ---------- Planner ----------
  // Geeft de datum van vandaag terug als het tijdstip voorbij is en er vandaag nog niets geplaatst is.
  // Tijd volgens de klok in Nederland (of de VS-oostkust), ook als de server in UTC draait.
  function due(a, timeZone) {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone,
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    const today = `${parts.year}-${parts.month}-${parts.day}`;
    const [h, m] = String(a.time || '09:00').split(':').map(Number);
    const hh = +parts.hour, mm = +parts.minute;
    return a.last !== today && (hh > h || (hh === h && mm >= m)) ? today : '';
  }
  async function postNews(targets, source, count, tr) {
    const items = await news.collect({ count, translate: tr });
    if (!items.length) return null;
    // Korte uitleg per bericht door de AI (als die aan staat)
    if (settings.auto.news.explain !== false) {
      const ex = await bot.explainNews(items).catch(() => []);
      items.forEach((it, i) => { if (ex[i]) it.explain = ex[i]; });
    }
    const { text, html } = news.format(items);
    const footer = makeFooter(text);
    const textX = xPremium() ? '' : news.formatShort(items, t => xLength(withFooter(t, footer)) <= 280);
    const post = await publish(newPost({ text, textX, html, targets, source, footer }));
    if (post.status !== 'failed') news.markSeen(items);
    bot.setNews(items);
    // Nieuws bovenaan de groep vastpinnen (de bot moet daarvoor beheerder zijn met recht om te pinnen).
    if (settings.bot.pinNews && post.results.telegram && post.results.telegram.chats) {
      for (const [chat, r] of Object.entries(post.results.telegram.chats)) {
        if (r.ok && r.id) await tg('pinChatMessage', { chat_id: chat, message_id: r.id, disable_notification: true }).catch(e => console.error('Vastpinnen:', e.message));
      }
    }
    return post;
  }
  let busy = false;
  async function tick() {
    if (busy) return; busy = true;
    try {
      const now = Date.now();
      for (const p of posts.filter(p => p.status === 'scheduled' && (!p.scheduleAt || p.scheduleAt <= now)).reverse()) await publish(p);

      const d = settings.auto.daily;
      if (d.enabled) {
        const today = due(d, d.region === 'us' ? 'America/New_York' : 'Europe/Amsterdam');
        if (today) {
          d.last = today; saveSettings();
          const text = dealsText(d.region, d.count || 5);
          if (text) await publish(newPost({ text, textX: xPremium() ? '' : dealsText(d.region, 3), targets: d.targets, source: 'auto: dagelijkse deals' }));
        }
      }
      const n = settings.auto.news;
      if (n.enabled && n.targets.length && !(n.retryAt > Date.now())) {
        const today = due(n, 'Europe/Amsterdam');
        if (today) {
          n.last = today; saveSettings();
          try { await postNews(n.targets, 'auto: peptide-nieuws', n.count || 5, n.translate !== false); }
          catch (e) { console.error('Ghost Poster nieuws:', e.message); n.last = ''; n.retryAt = Date.now() + 15 * 60e3; saveSettings(); }
        }
      }
      const dr = settings.auto.drops;
      if (dr.enabled) {
        const { changes } = pwData(dr.region);
        if (!dr.lastSeen) { dr.lastSeen = changes[0] ? changes[0].t : now; saveSettings(); }
        const fresh = changes.filter(c => c.t > dr.lastSeen && c.old && c.new < c.old && (1 - c.new / c.old) * 100 >= (dr.minPct || 15));
        if (changes[0] && changes[0].t > dr.lastSeen) { dr.lastSeen = changes[0].t; saveSettings(); }
        for (const c of fresh.slice(0, 3)) await publish(newPost({ text: dropText(dr.region, c), targets: dr.targets, source: 'auto: prijsdaling' }));
      }
    } catch (e) { console.error('Ghost Poster:', e.message); }
    busy = false;
  }
  setInterval(() => quiet.auto(tick), 30e3);
  setTimeout(() => quiet.auto(tick), 5000);

  // ---------- API ----------
  const json = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
  async function body(req, max = 8e6) { let b = ''; for await (const c of req) { b += c; if (b.length > max) throw new Error('Te groot'); } return JSON.parse(b || '{}'); }

  // ---------- Bot in de groep ----------
  if (!settings.bot.adminCode) { settings.bot.adminCode = String(crypto.randomInt(100000, 999999)); saveSettings(); }
  const bot = require('./tgbot')({ dir, getSettings: () => settings, saveSettings, tg, pwData, money, footer: t => makeFooter(t),
    pub: { available: pubAvailable, draft: publishDraft },
    xLimit, xLength, fetchNews: () => news.collect({ count: 5, translate: settings.auto.news.translate !== false }),
    // Zelfde inhoud als "Back-up downloaden" (zonder inloggegevens)
    makeBackup: () => {
      const DATA = path.join(dir, 'data'), files = {};
      const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, f.name), rel = path.relative(DATA, full);
        if (f.isDirectory()) { if (!/img-cache|media/.test(rel)) walk(full); }
        // Prijzen per shop (offers-…) en gevonden shops haalt Ghost zelf opnieuw op: niet nodig in de nachtelijke back-up.
        else if (!['users.json', 'secret.key'].includes(rel) && !/(^|\/)(offers-[^/]+|discovered)\.json$/.test(rel)) files[rel] = fs.readFileSync(full).toString('base64');
      } };
      try { walk(DATA); } catch {}
      return Buffer.from(JSON.stringify({ ghostBackup: 1, created: new Date().toISOString(), files }));
    } });
  setTimeout(() => bot.sync(), 2000);

  return async function handle(req, res, p) {
    try {
      if (p === '/state') return json(res, 200, { settings: publicSettings(), posts: posts.slice(0, 200) });

      if (p === '/settings' && req.method === 'POST') {
        const b = await body(req);
        if (b.x && 'premium' in b.x) settings.x.premium = b.x.premium === null ? null : !!b.x.premium;
        if (b.x) for (const k of ['apiKey', 'apiSecret', 'accessToken', 'accessSecret']) {
          const v = String(b.x[k] || '').trim();
          if (v && !v.startsWith('••••')) settings.x[k] = v;
          if (b.x.clear) settings.x[k] = '';
          if (b.x.clear) settings.x.premiumAuto = '';
        }
        if (b.x) { settings.x.user = ''; if (hasX()) { try { const me = await xMe(); settings.x.user = me.username; settings.x.premiumAuto = me.subscription_type || ''; } catch (e) { saveSettings(); return json(res, 400, { error: e.message, settings: publicSettings() }); } } }
        if (b.telegram) {
          const v = String(b.telegram.botToken || '').trim();
          if (v && !v.startsWith('••••')) settings.telegram.botToken = v;
          if (b.telegram.clear) settings.telegram.botToken = '';
          if (Array.isArray(b.telegram.chats)) settings.telegram.chats = [...new Set(b.telegram.chats.map(c => String(c).trim()).filter(Boolean).map(c => /^-?\d+$/.test(c) || c.startsWith('@') ? c : '@' + c.replace(/^https?:\/\/t\.me\//, '')))];
          settings.telegram.bot = '';
          if (settings.telegram.botToken) { try { settings.telegram.bot = (await tg('getMe')).username; } catch (e) { saveSettings(); return json(res, 400, { error: e.message, settings: publicSettings() }); } }
        }
        if (b.meta) {
          if (b.meta.clear) meta.unlink();
          else if (b.meta.userToken) {
            try { await meta.link({ appId: String(b.meta.appId || settings.meta.appId || '').trim(), appSecret: String(b.meta.appSecret || '').trim(), userToken: String(b.meta.userToken).trim(), pageId: b.meta.pageId }); }
            catch (e) { return json(res, 400, { error: e.message, settings: publicSettings() }); }
          }
        }
        if (b.auto) {
          for (const k of ['daily', 'drops']) if (b.auto[k]) {
            const a = b.auto[k];
            const wasOn = settings.auto[k].enabled;
            Object.assign(settings.auto[k], {
              enabled: !!a.enabled, region: a.region === 'us' ? 'us' : 'nl',
              targets: [].concat(a.targets || []).filter(t => ['x', 'telegram'].includes(t)),
            });
            if (k === 'daily') Object.assign(settings.auto.daily, { time: /^\d{1,2}:\d{2}$/.test(a.time) ? a.time : '19:00', count: Math.min(10, Math.max(1, +a.count || 5)) });
            if (k === 'drops') { settings.auto.drops.minPct = Math.min(90, Math.max(1, +a.minPct || 15)); if (a.enabled && !wasOn) settings.auto.drops.lastSeen = 0; }
          }
        }
        if (b.auto && b.auto.news) {
          const a = b.auto.news;
          Object.assign(settings.auto.news, {
            enabled: !!a.enabled, time: /^\d{1,2}:\d{2}$/.test(a.time) ? a.time : '09:00', count: Math.min(10, Math.max(1, +a.count || 5)),
            translate: a.translate !== false, explain: a.explain !== false, targets: [].concat(a.targets || []).filter(t => ['x', 'telegram'].includes(t)), retryAt: 0,
          });
        }
        if (b.bot) {
          const a = b.bot, o = settings.bot;
          if ('enabled' in a) o.enabled = !!a.enabled;
          if ('commands' in a) o.commands = !!a.commands;
          if ('pinNews' in a) o.pinNews = !!a.pinNews;
          if (typeof a.shop === 'string') o.shop = a.shop.trim().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '').toLowerCase() || o.shop;
          if (a.region) o.region = a.region === 'us' ? 'us' : 'nl';
          if (a.welcome) { o.welcome.enabled = !!a.welcome.enabled; if (typeof a.welcome.text === 'string' && a.welcome.text.trim()) o.welcome.text = a.welcome.text.slice(0, 1000); }
          if ('cleanService' in a) o.cleanService = !!a.cleanService;
          if (a.captcha) { o.captcha.enabled = !!a.captcha.enabled; o.captcha.minutes = Math.min(60, Math.max(1, +a.captcha.minutes || 5)); }
          if (a.antispam) {
            o.antispam.enabled = !!a.antispam.enabled;
            if (typeof a.antispam.whitelist === 'string') o.antispam.whitelist = a.antispam.whitelist.slice(0, 2000);
            if (typeof a.antispam.words === 'string') o.antispam.words = a.antispam.words.slice(0, 3000);
            o.antispam.maxWarn = Math.min(10, Math.max(1, +a.antispam.maxWarn || 3)); o.antispam.muteHours = Math.min(720, Math.max(1, +a.antispam.muteHours || 24));
          }
          if (a.rules && typeof a.rules.text === 'string' && a.rules.text.trim()) o.rules.text = a.rules.text.slice(0, 3000);
          if (a.discount && typeof a.discount.text === 'string') o.discount.text = a.discount.text.slice(0, 500);
          if (a.alarms) o.alarms.enabled = !!a.alarms.enabled;
          if (a.flood) { o.flood.enabled = !!a.flood.enabled; o.flood.messages = Math.min(50, Math.max(2, +a.flood.messages || 6)); o.flood.seconds = Math.min(120, Math.max(2, +a.flood.seconds || 10)); o.flood.muteMinutes = Math.min(10080, Math.max(1, +a.flood.muteMinutes || 10)); }
          if (a.spotlight) { o.spotlight.enabled = !!a.spotlight.enabled; o.spotlight.day = Math.min(6, Math.max(0, +a.spotlight.day || 0)); if (/^\d{1,2}:\d{2}$/.test(a.spotlight.time)) o.spotlight.time = a.spotlight.time; }
          if (a.xdrafts) {
            const x = o.xdrafts; x.enabled = !!a.xdrafts.enabled; x.drops = !!a.xdrafts.drops; if ('group' in a.xdrafts) x.group = !!a.xdrafts.group; if ('video' in a.xdrafts) x.video = !!a.xdrafts.video;
            for (const k of ['news', 'tip', 'deal']) if (k in a.xdrafts) x[k] = /^\d{1,2}:\d{2}$/.test(a.xdrafts[k]) ? a.xdrafts[k] : '';
          }
          if (a.summary) { o.summary.enabled = !!a.summary.enabled; if (/^\d{1,2}:\d{2}$/.test(a.summary.time)) o.summary.time = a.summary.time; }
          if (a.unlinkAdmin) { o.adminId = 0; o.adminName = ''; }
          if ('images' in a) o.images = !!a.images;
          for (const k of ['announce', 'promo', 'watchdog']) if (a[k]) o[k].enabled = !!a[k].enabled;
          if ('xGroupLink' in a) o.xGroupLink = !!a.xGroupLink;
          if (a.weekly) { o.weekly.enabled = !!a.weekly.enabled; if ('day' in a.weekly) o.weekly.day = Math.min(6, Math.max(0, +a.weekly.day || 0)); if (/^\d{1,2}:\d{2}$/.test(a.weekly.time || '')) o.weekly.time = a.weekly.time; }
          if (a.invite) { const v = o.invite; if ('enabled' in a.invite) v.enabled = !!a.invite.enabled; if ('weekly' in a.invite) v.weekly = !!a.invite.weekly; if (typeof a.invite.prize === 'string') v.prize = a.invite.prize.slice(0, 200); if (Array.isArray(a.invite.prizes)) v.prizes = a.invite.prizes.slice(0, 3).map(x => String(x || '').slice(0, 120)); if ('min' in a.invite) v.min = Math.min(100, Math.max(1, +a.invite.min || 1)); if (/^\d{1,2}:\d{2}$/.test(a.invite.time || '')) v.time = a.invite.time; }
          if (a.backup) { o.backup.enabled = !!a.backup.enabled; if (/^\d{1,2}:\d{2}$/.test(a.backup.time)) o.backup.time = a.backup.time; }
          if (a.stock) { o.stock.enabled = !!a.stock.enabled; if (Array.isArray(a.stock.times)) o.stock.times = a.stock.times.map(String).filter(x => /^\d{1,2}:\d{2}$/.test(x)).map(x => x.padStart(5, '0')).slice(0, 6); }
          if (a.ai) {
            if ('enabled' in a.ai) o.ai.enabled = !!a.ai.enabled;
            const k = String(a.ai.key || '').trim();
            if (k && !k.startsWith('••••')) o.ai.key = k;
            if (a.ai.clear) o.ai.key = '';
            if ('daily' in a.ai) o.ai.daily = Math.min(5000, Math.max(10, +a.ai.daily || 400));
            if ('perUser' in a.ai) o.ai.perUser = Math.min(500, Math.max(1, +a.ai.perUser || 30));
          }
          const tm = v => /^\d{1,2}:\d{2}$/.test(v);
          const wd = v => Math.min(6, Math.max(0, +v || 0));
          if (a.poll) { o.poll.enabled = !!a.poll.enabled; if ('day' in a.poll) o.poll.day = wd(a.poll.day); if (tm(a.poll.time)) o.poll.time = a.poll.time; }
          if (a.quiz) { o.quiz.enabled = !!a.quiz.enabled; if (Array.isArray(a.quiz.days)) o.quiz.days = [...new Set(a.quiz.days.map(wd))]; if (tm(a.quiz.time)) o.quiz.time = a.quiz.time; }
          if (a.compete) { o.compete.enabled = !!a.compete.enabled; if (tm(a.compete.time)) o.compete.time = a.compete.time; if ('minPct' in a.compete) o.compete.minPct = Math.min(50, Math.max(0, +a.compete.minPct || 0)); if ('discount' in a.compete) o.compete.discount = Math.min(80, Math.max(0, Math.round(+a.compete.discount) || 0)); if ('until' in a.compete) o.compete.until = /^\d{4}-\d{2}-\d{2}$/.test(a.compete.until) ? a.compete.until : ''; }
          if (a.prize && typeof a.prize.text === 'string' && a.prize.text.trim()) o.prize.text = a.prize.text.trim().slice(0, 200);
          if (a.prize && 'days' in a.prize) o.prize.days = Math.min(60, Math.max(1, Math.round(+a.prize.days) || 3));
          if (a.advent) { o.advent.enabled = !!a.advent.enabled; if (tm(a.advent.time)) o.advent.time = a.advent.time; if (Array.isArray(a.advent.prizes)) { const l = a.advent.prizes.map(x => String(x).trim().slice(0, 200)).filter(Boolean).slice(0, 10); if (l.length) o.advent.prizes = l; } }
          if (a.milestone) o.milestone.enabled = !!a.milestone.enabled;
          if (a.welcomeGift) { o.welcomeGift.enabled = !!a.welcomeGift.enabled; if (typeof a.welcomeGift.text === 'string' && a.welcomeGift.text.trim()) o.welcomeGift.text = a.welcomeGift.text.trim().slice(0, 200); }
          if (a.launch) o.launch.enabled = !!a.launch.enabled;
          const dt = v => [].concat(v || []).filter(x => DRAFT_TARGETS.includes(x) || x === 'telegram');
          if (a.autopost) { if ('enabled' in a.autopost) o.autopost.enabled = !!a.autopost.enabled; if (a.autopost.targets) o.autopost.targets = dt(a.autopost.targets).filter(x => x !== 'telegram'); }
          if (a.plan) {
            const pl = o.plan;
            if ('enabled' in a.plan) pl.enabled = !!a.plan.enabled;
            if ('day' in a.plan) pl.day = wd(a.plan.day);
            if (tm(a.plan.time)) pl.time = a.plan.time;
            if (tm(a.plan.postTime)) pl.postTime = a.plan.postTime;
            if ('count' in a.plan) pl.count = Math.min(14, Math.max(1, Math.round(+a.plan.count) || 7));
            if (a.plan.targets) pl.targets = dt(a.plan.targets);
          }
          if (a.weekstart) { o.weekstart.enabled = !!a.weekstart.enabled; if ('day' in a.weekstart) o.weekstart.day = wd(a.weekstart.day); if (tm(a.weekstart.time)) o.weekstart.time = a.weekstart.time; }
          if (a.wishes) { o.wishes.enabled = !!a.wishes.enabled; if ('day' in a.wishes) o.wishes.day = wd(a.wishes.day); if (tm(a.wishes.time)) o.wishes.time = a.wishes.time; }
          if (a.faq) {
            o.faq.enabled = !!a.faq.enabled;
            if (Array.isArray(a.faq.items)) o.faq.items = a.faq.items.map(x => ({ keys: String(x.keys || '').slice(0, 300), answer: String(x.answer || '').slice(0, 1500) })).filter(x => x.keys.trim() && x.answer.trim()).slice(0, 50);
          }
        }
        if (typeof b.footer === 'string') settings.footer = b.footer.slice(0, 200);
        if (Array.isArray(b.promos)) { settings.promos = b.promos.map(x => String(x).trim()).filter(Boolean).slice(0, 30).map(x => x.slice(0, 200)); settings.promoIdx = (settings.promoIdx || 0) % Math.max(1, settings.promos.length); }
        if (typeof b.hashtags === 'string') settings.hashtags = b.hashtags.slice(0, 200);
        if ('autoTags' in b) settings.autoTags = !!b.autoTags;
        saveSettings();
        if (b.telegram) bot.restart(); else bot.sync();
        return json(res, 200, { settings: publicSettings() });
      }

      if (p === '/test' && req.method === 'POST') {
        const b = await body(req);
        if (b.target === 'x') { const me = await xMe(); return json(res, 200, { ok: true, msg: `Gekoppeld als @${me.username}` + (me.subscription_type ? ` (${me.subscription_type})` : '') }); }
        if (b.target === 'meta') return json(res, 200, { ok: true, msg: await meta.test() });
        if (b.target === 'telegram') {
          const me = await tg('getMe');
          const ok = [], bad = [];
          for (const c of settings.telegram.chats) { try { const ch = await tg('getChat', { chat_id: c }); ok.push(ch.title || ch.username || c); } catch (e) { bad.push(`${c}: ${e.message.replace('Telegram: ', '')}`); } }
          return json(res, 200, { ok: !bad.length, msg: `Bot @${me.username}` + (ok.length ? ` · kanalen: ${ok.join(', ')}` : '') + (bad.length ? ` · ⚠ ${bad.join(' · ')}` : ''), });
        }
        if (b.target === 'telegram-updates') {
          // Toont de chats waar de bot recent een bericht kreeg, zodat je het chat-ID kunt vinden.
          // Luistert de bot al mee, dan weet hij die chats zelf (getUpdates mag maar op één plek tegelijk).
          if (bot.info().running) return json(res, 200, { ok: true, chats: bot.chats() });
          const ups = await tg('getUpdates', { limit: 50 });
          const seen = new Map();
          for (const u of ups) { const c = (u.message || u.channel_post || u.my_chat_member || {}).chat; if (c) seen.set(String(c.id), { id: String(c.id), title: c.title || c.username || [c.first_name, c.last_name].filter(Boolean).join(' '), type: c.type }); }
          return json(res, 200, { ok: true, chats: [...seen.values()] });
        }
        return json(res, 400, { error: 'Onbekend' });
      }

      if (p === '/posts' && req.method === 'POST') {
        const b = await body(req);
        const media = b.image ? saveMedia(b.image) : null;
        const post = newPost({ ...b, media });
        if (!post.scheduleAt || post.scheduleAt <= Date.now()) await publish(post);
        return json(res, 200, { post });
      }

      const pm = p.match(/^\/posts\/([a-f0-9]+)(\/retry)?$/);
      if (pm) {
        const post = posts.find(x => x.id === pm[1]);
        if (!post) return json(res, 404, { error: 'Bericht niet gevonden' });
        if (pm[2] && req.method === 'POST') { await publish(post); return json(res, 200, { post }); }
        if (req.method === 'DELETE') {
          posts = posts.filter(x => x !== post); savePosts();
          if (post.media) try { fs.unlinkSync(path.join(MEDIA, post.media.file)); } catch {}
          return json(res, 200, { ok: true });
        }
        if (req.method === 'PATCH' && post.status === 'scheduled') {
          const b = await body(req);
          if (b.text) post.text = String(b.text).trim();
          if (b.textX != null) post.textX = String(b.textX).trim();
          if (b.scheduleAt) post.scheduleAt = Number(b.scheduleAt);
          savePosts();
          return json(res, 200, { post });
        }
      }

      const mm = p.match(/^\/media\/([a-f0-9]+\.(png|jpg|gif|webp|mp4))$/);
      if (mm) return fs.readFile(path.join(MEDIA, mm[1]), (err, data) => {
        if (err) return json(res, 404, { error: 'Niet gevonden' });
        res.writeHead(200, { 'Content-Type': (mm[2] === 'mp4' ? 'video/' : 'image/') + mm[2].replace('jpg', 'jpeg'), 'Cache-Control': 'max-age=86400' }); res.end(data);
      });

      if (p === '/news' && req.method === 'GET') {
        const n = settings.auto.news;
        const items = await news.collect({ count: n.count || 5, translate: n.translate !== false });
        return json(res, 200, { items, ...(items.length ? news.format(items) : { text: '', html: '' }) });
      }
      if (p === '/news/post' && req.method === 'POST') {
        const b = await body(req);
        const n = settings.auto.news;
        const targets = [].concat(b.targets || n.targets).filter(t => ['x', 'telegram'].includes(t));
        if (!targets.length) throw new Error('Kies minstens één platform');
        const post = await postNews(targets, 'peptide-nieuws', n.count || 5, n.translate !== false);
        if (!post) throw new Error('Geen nieuwe berichten gevonden. Alles van de laatste dagen is al geplaatst.');
        return json(res, 200, { post });
      }

      if (p === '/bot') {
        const q = new URL(req.url, 'http://x').searchParams.get('q');
        const what = new URL(req.url, 'http://x').searchParams.get('what') || 'deals';
        const pv = { deals: () => bot.preview.deals(), price: () => bot.preview.price(q || 'bpc'), info: () => bot.preview.info(q || 'bpc'), calc: () => bot.preview.calc(q || '10mg 2ml 250mcg'),
          coa: () => bot.preview.coa(q || 'bpc'), stock: () => bot.preview.stock(), invite: () => bot.preview.invite(), pinhelp: () => bot.preview.pinhelp(), adminhelp: () => bot.preview.adminhelp(),
          compete: () => bot.preview.compete(), wishes: () => bot.preview.wishes(), top: () => bot.preview.top(), spotlight: () => bot.preview.spotlight() || 'Nog geen prijzen van de shop.', stats: () => bot.preview.stats(), help: () => bot.preview.help() }[what] || (() => '');
        return json(res, 200, { info: bot.info(), preview: pv() });
      }
      if (p === '/bot/xnow' && req.method === 'POST') {
        const n = await bot.sendXNow();
        if (!n) throw new Error('Nog niets om te sturen (nog geen nieuws of prijzen).');
        return json(res, 200, { ok: true, n });
      }
      if (p === '/bot/aitest' && req.method === 'POST') {
        const b = await body(req);
        const out = await bot.aiTest(String(b.q || 'Wat is BPC-157 en wat kost het?').slice(0, 500));
        return json(res, 200, { ok: true, answer: out });
      }
      if (p === '/drafts') return json(res, 200, { drafts: bot.drafts(), video: await bot.videoReady() });
      const vm = p.match(/^\/drafts\/([a-f0-9]+)\/video$/);
      if (vm && req.method === 'POST') {
        const file = await bot.makeVideo(vm[1]);
        if (!file) throw new Error(await bot.videoReady() ? 'Video maken lukte niet. Probeer het later nog eens.' : 'De video-maker (ffmpeg) is er nog niet. Typ in Termux: pkg install ffmpeg (en daarna ghost-update).');
        return json(res, 200, { video: file });
      }
      if (p === '/bot/weekly' && req.method === 'POST') { await bot.postWeekly(); return json(res, 200, { ok: true }); }
      if (p === '/bot/members') { let n = 0; try { n = await bot.members(); } catch {} return json(res, 200, { members: n || 0, group: (settings.telegram.chats || [])[0] || '' }); }
      if (p === '/bot/inviteannounce' && req.method === 'POST') { await bot.postInviteAnnouncement(); return json(res, 200, { ok: true }); }
      if (p === '/bot/standings' && req.method === 'POST') { await bot.postStandings(); return json(res, 200, { ok: true }); }
      if (p === '/bot/backup' && req.method === 'POST') { if (!settings.bot.adminId) throw new Error('Koppel eerst jezelf: stuur je bot privé /start.'); await bot.sendBackup(); return json(res, 200, { ok: true }); }
      if (p === '/bot/stock' && req.method === 'POST') { if (!(await bot.postStock())) throw new Error('Nog geen prijzen of geen groep gekoppeld.'); return json(res, 200, { ok: true }); }
      if (p === '/bot/poll' && req.method === 'POST') { if (!(await bot.postPoll())) throw new Error('Er is nog geen groep gekoppeld.'); return json(res, 200, { ok: true }); }
      if (p === '/bot/quiz' && req.method === 'POST') { if (!(await bot.postQuiz())) throw new Error('Er is nog geen groep gekoppeld.'); return json(res, 200, { ok: true }); }
      // Voorbeeld-plaatje (deal) voor de Poster
      if (p === '/bot/card') {
        const d = await bot.preview.deal();
        if (!d || !d.png) return json(res, 404, { error: d ? 'De plaatjesmaker wordt nog geïnstalleerd. Probeer het over een minuut opnieuw.' : 'Nog geen prijzen van je shop.' });
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' }); return res.end(d.png);
      }
      // Gegevens voor het dashboard
      if (p === '/dashboard') {
        const byDay = {};
        for (const x of posts) { if (x.status !== 'sent' && x.status !== 'partial') continue; const d = new Date(x.sentAt || x.created).toISOString().slice(0, 10); byDay[d] = (byDay[d] || 0) + 1; }
        return json(res, 200, { ...bot.dashboard(), posts: byDay, bot: bot.info() });
      }
      if (p === '/bot/pinhelp' && req.method === 'POST') { await bot.pinHelp(); return json(res, 200, { ok: true }); }
      if (p === '/bot/spotlight' && req.method === 'POST') {
        if (!(await bot.postSpotlight())) throw new Error('Nog geen prijzen van de shop.');
        return json(res, 200, { ok: true });
      }

      if (p === '/suggest') {
        const region = new URL(req.url, 'http://x').searchParams.get('region') === 'us' ? 'us' : 'nl';
        return json(res, 200, { suggestions: suggestions(region) });
      }

      if (p === '/footer' && req.method === 'POST') { const b = await body(req); return json(res, 200, { footer: makeFooter(String(b.text || ''), !b.advance) }); }

      return json(res, 404, { error: 'Niet gevonden' });
    } catch (e) { return json(res, 400, { error: e.message }); }
  };
};
