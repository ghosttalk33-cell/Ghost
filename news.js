// Ghost Poster: dagelijks peptide-nieuws.
// Haalt nieuws op via Google News RSS (Engels en Nederlands) en, als reserve, Bing News RSS.
// Geen API-sleutels nodig. Koppen kunnen naar het Nederlands vertaald worden.
// Berichten die al geplaatst zijn, worden onthouden en komen niet nog een keer.

const fs = require('fs');
const path = require('path');

const QUERIES_EN = [
  'retatrutide', 'tirzepatide', 'semaglutide', 'orforglipron', 'cagrilintide OR CagriSema', 'survodutide OR mazdutide',
  'GLP-1 drug', 'peptide drug FDA', 'peptide therapy study', 'BPC-157', 'peptide clinical trial', 'obesity drug trial', 'research peptides',
];
const QUERIES_NL = ['peptiden', 'GLP-1', 'Wegovy OR Mounjaro OR Ozempic', 'afslankmiddel'];

// Woorden die een bericht relevant maken (hoe meer, hoe beter).
const STRONG = /retatrutide|tirzepatide|semaglutide|orforglipron|cagrilintide|cagrisema|survodutide|mazdutide|amycretin|bpc-?157|tb-?500|thymosin|ipamorelin|tesamorelin|cjc-?1295|ghk-?cu|epitalon|mots-?c|glp-?1|gip|glucagon|wegovy|ozempic|mounjaro|zepbound|peptide|peptiden/gi;
const BONUS = /fda|ema|approv|goedkeur|trial|studie|study|phase|fase|results|resultaten|launch|research|onderzoek|new|nieuw/gi;
// Reclame, cosmetica en verkooppraatjes overslaan.
const SKIP = /serum|skincare|skin care|huidverzorging|collagen|collageen|moisturi|cream|crème|shampoo|hair growth|haargroei|coupon|discount|promo code|kortingscode|horoscope|recipe|recept|per month|per maand|a month|free trial|proefperiode|reviews? (and|&) complaints|complaints|klachten|scam or legit|legit or scam|is it worth|buy now|order now|best place to buy|where to buy|for sale|kopen bij|price list|\$\d+ ?(\/|per) ?mo|sponsored|advertorial|telehealth|weight loss program|afslankprogramma|stock|shares|aandeel|aandelen|price target|koersdoel/i;
// Persberichten-diensten (vaak betaalde reclame) en sites zonder nieuwswaarde.
const BAD_SOURCES = /newswire|presswire|press release|prnewswire|pr newswire|globe ?newswire|business ?wire|accesswire|einpresswire|openpr|newsfile|benzinga|marketbeat|zacks|seeking alpha|motley fool|yahoo finance|investing\.com|nasdaq|stocktitan|vinetur|tipranks|simply wall|insidermonkey|whatech|digital journal|einnews|medium|substack|blogspot|wordpress|tiktok|instagram|facebook|reddit|youtube/i;
// Betrouwbare bronnen krijgen voorrang.
const GOOD_SOURCES = /reuters|associated press|\bap\b|bloomberg|stat ?news|\bstat\b|fierce|endpoints|biopharma dive|medpage|medscape|nature|science|lancet|nejm|new england journal|bmj|jama|cnbc|financial times|wall street journal|new york times|washington post|guardian|bbc|nos|nu\.nl|rtl|volkskrant|nrc|trouw|telegraaf|ad\.nl|fd\.nl|skipr|zorgvisie|nederlands tijdschrift|pharmaceutisch weekblad|fda|ema|who|nih|eli lilly|lilly|novo nordisk|the scientist|healio|pharmaphorum|pharmaceutical technology|labiotech|drug discovery|biospace|axios|time|forbes/i;

const decode = s => String(s || '')
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const tag = (xml, t) => { const m = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i').exec(xml); return m ? decode(m[1]) : ''; };

function parseRss(xml, lang) {
  const items = [];
  for (const m of String(xml).matchAll(/<item\b[\s\S]*?<\/item>/gi)) {
    const it = m[0];
    let title = tag(it, 'title');
    let source = tag(it, 'source');
    let url = tag(it, 'link') || (/<link[^>]*href="([^"]+)"/i.exec(it) || [])[1] || '';
    // Bing stuurt een doorverwijzing met de echte link in "url=".
    try { const u = new URL(url); if (/bing\.com$/.test(u.hostname) && u.searchParams.get('url')) url = u.searchParams.get('url'); } catch {}
    // Google zet de bron achter de kop: "Kop - Bron".
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    else if (!source) { const s = / - ([^-]{2,40})$/.exec(title); if (s) { source = s[1]; title = title.slice(0, s.index); } }
    if (!source) { try { source = new URL(url).hostname.replace(/^www\./, ''); } catch {} }
    const date = Date.parse(tag(it, 'pubDate') || tag(it, 'dc:date')) || 0;
    if (title && url) items.push({ title, url, source, date, lang });
  }
  return items;
}

const norm = t => t.toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2);
function similar(a, b) {
  const A = new Set(norm(a)), B = new Set(norm(b));
  if (!A.size || !B.size) return false;
  let same = 0; for (const w of A) if (B.has(w)) same++;
  return same / Math.min(A.size, B.size) >= 0.6;
}

module.exports = function createNews({ dir }) {
  const SEEN = path.join(dir, 'data', 'social', 'news-seen.json');
  const loadSeen = () => { try { return JSON.parse(fs.readFileSync(SEEN, 'utf8')); } catch { return []; } };
  const saveSeen = s => { fs.mkdirSync(path.dirname(SEEN), { recursive: true }); fs.writeFileSync(SEEN, JSON.stringify(s.slice(0, 2000))); };

  async function fetchText(url) {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36', 'Accept-Language': 'nl,en;q=0.8' }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.text();
  }

  async function gather() {
    const feeds = [
      ...QUERIES_EN.map(q => ({ lang: 'en', url: `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:2d')}&hl=en-US&gl=US&ceid=US:en` })),
      ...QUERIES_NL.map(q => ({ lang: 'nl', url: `https://news.google.com/rss/search?q=${encodeURIComponent(q + ' when:2d')}&hl=nl&gl=NL&ceid=NL:nl` })),
    ];
    const all = [], errors = [];
    const run = async list => {
      for (let i = 0; i < list.length; i += 4) {
        await Promise.all(list.slice(i, i + 4).map(async f => {
          try { all.push(...parseRss(await fetchText(f.url), f.lang)); } catch (e) { errors.push(e.message); }
        }));
      }
    };
    await run(feeds);
    // Reserve: Bing News, als Google niets gaf.
    if (!all.length) await run(['peptide', 'retatrutide', 'tirzepatide', 'GLP-1', 'peptiden'].map(q => ({ lang: /peptiden/.test(q) ? 'nl' : 'en', url: `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss` })));
    if (!all.length && errors.length) throw new Error('Nieuws ophalen mislukt (' + [...new Set(errors)].slice(0, 2).join(', ') + '). Is er internet?');
    return all;
  }

  function rank(items, seen) {
    const seenUrls = new Set(seen.map(s => s.url)), seenTitles = seen.map(s => s.title);
    const now = Date.now();
    const scored = [];
    for (const it of items) {
      if (SKIP.test(it.title) || BAD_SOURCES.test(it.source || '') || BAD_SOURCES.test(it.url)) continue;
      if (it.date && now - it.date > 3 * 864e5) continue;
      const strong = (it.title.match(STRONG) || []).length;
      if (!strong) continue;
      if (seenUrls.has(it.url) || seenTitles.some(t => similar(t, it.title))) continue;
      const bonus = (it.title.match(BONUS) || []).length;
      const ageH = it.date ? (now - it.date) / 36e5 : 48;
      it.score = strong * 3 + bonus + (it.lang === 'nl' ? 2 : 0) + (GOOD_SOURCES.test(it.source || '') ? 6 : 0) - ageH / 12;
      scored.push(it);
    }
    scored.sort((a, b) => b.score - a.score);
    // Hetzelfde verhaal bij meerdere sites: alleen de beste houden.
    const out = [];
    for (const it of scored) if (!out.some(o => similar(o.title, it.title))) out.push(it);
    return out;
  }

  // Gratis vertaling (zonder sleutel). Lukt het niet, dan blijft de Engelse kop staan.
  async function translate(items) {
    const todo = items.filter(i => i.lang !== 'nl');
    if (!todo.length) return;
    try {
      const q = todo.map(i => i.title).join('\n');
      const r = await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=nl&dt=t&q=' + encodeURIComponent(q), { signal: AbortSignal.timeout(15000) });
      const j = await r.json();
      const lines = j[0].map(x => x[0]).join('').split('\n');
      if (lines.length === todo.length) todo.forEach((it, i) => { if (lines[i] && lines[i].trim()) it.titleNl = lines[i].trim(); });
    } catch {}
  }

  async function collect({ count = 5, translate: tr = true } = {}) {
    const items = rank(await gather(), loadSeen()).slice(0, count);
    if (tr) await translate(items);
    return items;
  }

  function markSeen(items) {
    const seen = loadSeen();
    const cutoff = Date.now() - 60 * 864e5;
    saveSeen([...items.map(i => ({ url: i.url, title: i.title, t: Date.now() })), ...seen.filter(s => s.t > cutoff)]);
  }

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const day = () => new Date().toLocaleDateString('nl-NL', { timeZone: 'Europe/Amsterdam', weekday: 'long', day: 'numeric', month: 'long' });

  // Platte tekst (X, weergave) en HTML (Telegram: koppen als nette links).
  function format(items) {
    const head = `🧬 Peptide-nieuws · ${day()}`;
    // i.explain: korte uitleg van de AI (als die aan staat)
    const text = `${head}\n\n` + items.map(i => `• ${i.titleNl || i.title} (${i.source})${i.explain ? `\n💡 ${i.explain}` : ''}\n${i.url}`).join('\n\n');
    const html = `<b>${esc(head)}</b>\n\n` + items.map(i => `🔹 <a href="${esc(i.url)}">${esc(i.titleNl || i.title)}</a>${i.explain ? `\n💡 ${esc(i.explain)}` : ''}\n<i>${esc(i.source)}</i>`).join('\n\n');
    return { text, html };
  }
  // Korte versie voor X zonder Premium: zoveel koppen als in 280 tekens passen.
  function formatShort(items, fits) {
    for (let n = items.length; n >= 1; n--) {
      const t = `🧬 Peptide-nieuws\n\n` + items.slice(0, n).map(i => `• ${i.titleNl || i.title}\n${i.url}`).join('\n\n');
      if (fits(t)) return t;
    }
    return '';
  }

  return { collect, markSeen, format, formatShort, _parseRss: parseRss, _rank: rank };
};
