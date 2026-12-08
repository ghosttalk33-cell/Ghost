// Ghost Poster: plaatsen op Facebook (pagina) en Instagram (zakelijk of creator-account) via de Graph API van Meta.
// - Facebook: foto met tekst, alleen tekst, of video
// - Instagram: foto in de feed, story en reel
// Koppelen met een app-ID, app-geheim en een (korte) gebruikerstoken uit de Graph API Explorer.
// Ghost ruilt die om voor een paginatoken dat niet verloopt. Sleutels blijven op de server.
'use strict';

const V = 'v21.0';
const GRAPH = `https://graph.facebook.com/${V}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Begrijpelijke foutmeldingen voor de bekendste fouten van Meta.
function metaError(j, status) {
  const e = (j && j.error) || {};
  let msg = e.error_user_msg || e.message || `HTTP ${status}`;
  if (e.code === 190) msg = 'De koppeling met Meta is verlopen of ingetrokken. Koppel Facebook/Instagram opnieuw in de Poster.';
  else if (e.code === 10 || e.code === 200 || /permission/i.test(e.message || '')) msg = 'Meta geeft geen toestemming: ' + (e.message || '') + ' (vink bij het koppelen alle gevraagde rechten aan).';
  else if (e.code === 9004 || /media.*(download|fetch)/i.test(e.message || '')) msg = 'Instagram kon het plaatje niet ophalen. Probeer het nog eens.';
  else if (e.code === 36003 || /aspect ratio/i.test(e.message || '')) msg = 'Instagram accepteert de verhouding van dit plaatje niet.';
  else if (e.code === 4 || e.code === 17 || e.code === 32 || e.code === 613) msg = 'Te veel berichten in korte tijd (limiet van Meta). Probeer het later opnieuw.';
  const err = new Error('Meta: ' + msg);
  err.code = e.code;
  return err;
}

async function call(method, url, { params, form, headers, body, timeout = 60000 } = {}) {
  let u = url.startsWith('http') ? url : GRAPH + url;
  if (params) u += (u.includes('?') ? '&' : '?') + new URLSearchParams(params);
  const r = await fetch(u, { method, headers, body: form || body, signal: AbortSignal.timeout(timeout) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw metaError(j, r.status);
  return j;
}

module.exports = function createMeta({ getSettings, saveSettings }) {
  const m = () => getSettings().meta;
  const ready = () => !!(m().pageId && m().pageToken);
  const igReady = () => ready() && !!m().igId;
  const tok = () => m().pageToken;

  // Koppelen: korte gebruikerstoken → token van 60 dagen → paginatoken (verloopt niet) + Instagram-account.
  async function link({ appId, appSecret, userToken, pageId }) {
    if (!userToken) throw new Error('Vul de toegangstoken in.');
    let longToken = userToken;
    if (appId && appSecret) {
      const j = await call('GET', '/oauth/access_token', { params: { grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: userToken } });
      longToken = j.access_token;
    }
    const j = await call('GET', '/me/accounts', { params: { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: 100, access_token: longToken } });
    const pages = j.data || [];
    if (!pages.length) throw new Error('Meta: geen Facebook-pagina gevonden. Kies bij het maken van de token je pagina (en geef het recht pages_show_list).');
    const page = pages.find(p => p.id === String(pageId || '')) || pages.find(p => p.instagram_business_account) || pages[0];
    const ig = page.instagram_business_account || null;
    Object.assign(m(), {
      appId: appId || '', pageId: page.id, pageName: page.name, pageToken: page.access_token,
      igId: ig ? ig.id : '', igUser: ig ? ig.username || '' : '', longLived: !!(appId && appSecret),
      pages: pages.map(p => ({ id: p.id, name: p.name, ig: p.instagram_business_account ? p.instagram_business_account.username || 'ja' : '' })),
      linkedAt: Date.now(),
    });
    saveSettings();
    return { page: page.name, ig: m().igUser, pages: m().pages };
  }
  function unlink() {
    Object.assign(m(), { pageId: '', pageName: '', pageToken: '', igId: '', igUser: '', pages: [], linkedAt: 0 });
    saveSettings();
  }

  // ---------- Facebook ----------
  async function fbPhoto(buf, message, { published = true } = {}) {
    const fd = new FormData();
    fd.append('source', new Blob([buf], { type: 'image/png' }), 'ghost.png');
    if (message) fd.append('message', message);
    fd.append('published', String(published));
    if (!published) fd.append('temporary', 'true');
    fd.append('access_token', tok());
    return call('POST', `/${m().pageId}/photos`, { form: fd, timeout: 120000 });
  }
  async function fbPost(buf, message) {
    if (!ready()) throw new Error('Facebook is nog niet gekoppeld');
    if (buf) {
      const r = await fbPhoto(buf, message);
      return { id: r.post_id || r.id, url: `https://www.facebook.com/${r.post_id || r.id}` };
    }
    const r = await call('POST', `/${m().pageId}/feed`, { params: { message, access_token: tok() } });
    return { id: r.id, url: `https://www.facebook.com/${r.id}` };
  }
  async function fbVideo(mp4, description) {
    if (!ready()) throw new Error('Facebook is nog niet gekoppeld');
    const fd = new FormData();
    fd.append('source', new Blob([mp4], { type: 'video/mp4' }), 'reel.mp4');
    if (description) fd.append('description', description);
    fd.append('access_token', tok());
    const r = await call('POST', `https://graph-video.facebook.com/${V}/${m().pageId}/videos`, { form: fd, timeout: 300000 });
    return { id: r.id, url: `https://www.facebook.com/${m().pageId}/videos/${r.id}` };
  }

  // Instagram haalt foto's op via een openbare link. Ghost draait vaak op een telefoon zonder openbaar adres,
  // dus zetten we de foto eerst als verborgen (niet geplaatste) foto op de Facebook-pagina en gebruiken we die link.
  async function publicImageUrl(buf) {
    const r = await fbPhoto(buf, '', { published: false });
    const p = await call('GET', `/${r.id}`, { params: { fields: 'images', access_token: tok() } });
    const img = (p.images || []).sort((a, b) => b.width - a.width)[0];
    if (!img) throw new Error('Meta: geen link voor het plaatje gekregen');
    return img.source;
  }

  // ---------- Instagram ----------
  async function waitReady(id, maxMs = 300000) {
    const end = Date.now() + maxMs;
    for (;;) {
      const s = await call('GET', `/${id}`, { params: { fields: 'status_code,status', access_token: tok() } });
      if (s.status_code === 'FINISHED') return;
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('Instagram kon de media niet verwerken' + (s.status ? `: ${s.status}` : ''));
      if (Date.now() > end) throw new Error('Instagram is te lang bezig met verwerken. Probeer het later opnieuw.');
      await sleep(4000);
    }
  }
  async function igPublish(containerId) {
    await waitReady(containerId);
    const r = await call('POST', `/${m().igId}/media_publish`, { params: { creation_id: containerId, access_token: tok() } });
    let url = '';
    try { url = (await call('GET', `/${r.id}`, { params: { fields: 'permalink', access_token: tok() } })).permalink || ''; } catch {}
    return { id: r.id, url: url || (m().igUser ? `https://www.instagram.com/${m().igUser}/` : '') };
  }
  async function igPhoto(buf, caption) {
    if (!igReady()) throw new Error('Instagram is nog niet gekoppeld');
    if (!buf) throw new Error('Instagram heeft een plaatje nodig');
    const image_url = await publicImageUrl(buf);
    const c = await call('POST', `/${m().igId}/media`, { params: { image_url, caption: (caption || '').slice(0, 2200), access_token: tok() } });
    return igPublish(c.id);
  }
  async function igStory(buf) {
    if (!igReady()) throw new Error('Instagram is nog niet gekoppeld');
    if (!buf) throw new Error('Geen story-plaatje');
    const image_url = await publicImageUrl(buf);
    const c = await call('POST', `/${m().igId}/media`, { params: { media_type: 'STORIES', image_url, access_token: tok() } });
    return igPublish(c.id);
  }
  // Reel: de video gaat rechtstreeks naar Instagram (hervatbare upload), dus geen openbare link nodig.
  async function igReel(mp4, caption) {
    if (!igReady()) throw new Error('Instagram is nog niet gekoppeld');
    if (!mp4) throw new Error('Geen video voor de reel');
    const c = await call('POST', `/${m().igId}/media`, { params: { media_type: 'REELS', upload_type: 'resumable', share_to_feed: 'true', caption: (caption || '').slice(0, 2200), access_token: tok() } });
    const up = await fetch(`https://rupload.facebook.com/ig-api-upload/${V}/${c.id}`, {
      method: 'POST', body: mp4, signal: AbortSignal.timeout(300000),
      headers: { Authorization: `OAuth ${tok()}`, offset: '0', file_size: String(mp4.length) },
    });
    const uj = await up.json().catch(() => ({}));
    if (!up.ok || uj.success === false || uj.error) throw metaError(uj, up.status);
    return igPublish(c.id);
  }

  async function test() {
    if (!ready()) throw new Error('Nog niet gekoppeld');
    const p = await call('GET', `/${m().pageId}`, { params: { fields: 'name,instagram_business_account{username}', access_token: tok() } });
    const ig = p.instagram_business_account;
    if (ig && !m().igId) { m().igId = ig.id; m().igUser = ig.username || ''; saveSettings(); }
    return `Facebook-pagina: ${p.name}` + (ig ? ` · Instagram: @${ig.username}` : ' · ⚠ geen Instagram-account aan deze pagina gekoppeld');
  }

  return { ready, igReady, link, unlink, test, fbPost, fbVideo, igPhoto, igStory, igReel };
};
