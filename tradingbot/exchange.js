// Koersdata (Bitvavo of Binance) en live orders (alleen Bitvavo).
'use strict';
const crypto = require('crypto');

const BITVAVO = 'https://api.bitvavo.com/v2';
const BINANCE = 'https://api.binance.com/api/v3';

const INTERVAL_MS = { '1m': 6e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '2h': 72e5, '4h': 144e5, '1d': 864e5 };

async function getJson(url, opts = {}) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  if (!res.ok || (body && body.errorCode)) {
    const msg = body && (body.error || body.msg) ? (body.error || body.msg) : text.slice(0, 200);
    throw new Error(`${res.status} ${msg}`);
  }
  return body;
}

const binanceSymbol = (market) => market.replace('-', '');

// Candles, oudste eerst: { t (start, ms), open, high, low, close, volume }.
async function getCandles(cfg, limit = 300, end) {
  if (cfg.exchange === 'binance') {
    let url = `${BINANCE}/klines?symbol=${binanceSymbol(cfg.market)}&interval=${cfg.interval}&limit=${Math.min(limit, 1000)}`;
    if (end) url += `&endTime=${end}`;
    const rows = await getJson(url);
    return rows.map((r) => ({ t: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] }));
  }
  let url = `${BITVAVO}/${cfg.market}/candles?interval=${cfg.interval}&limit=${Math.min(limit, 1440)}`;
  if (end) url += `&end=${end}`;
  const rows = await getJson(url);
  return rows
    .map((r) => ({ t: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] }))
    .sort((a, b) => a.t - b.t);
}

// Lange historie voor de backtest, in stukken opgehaald.
async function getHistory(cfg, total) {
  let all = [];
  let end;
  while (all.length < total) {
    const chunk = await getCandles(cfg, Math.min(1000, total - all.length), end);
    if (!chunk.length) break;
    all = chunk.concat(all.filter((c) => c.t > chunk[chunk.length - 1].t));
    const oldest = chunk[0].t;
    if (end !== undefined && oldest >= end) break;
    end = oldest - 1;
    if (chunk.length < 10) break;
  }
  return all.slice(-total);
}

// Alleen candles die al gesloten zijn (de laatste candle loopt meestal nog).
function closedOnly(candles, interval, now = Date.now()) {
  const ms = INTERVAL_MS[interval];
  return candles.filter((c) => c.t + ms <= now);
}

async function getPrice(cfg) {
  if (cfg.exchange === 'binance') {
    const r = await getJson(`${BINANCE}/ticker/price?symbol=${binanceSymbol(cfg.market)}`);
    return +r.price;
  }
  const r = await getJson(`${BITVAVO}/ticker/price?market=${cfg.market}`);
  return +r.price;
}

// ---- Bitvavo met API-sleutel (alleen voor live handelen) ----
async function bitvavoPrivate(cfg, method, pathAndQuery, body) {
  const ts = Date.now().toString();
  const payload = body ? JSON.stringify(body) : '';
  const sig = crypto.createHmac('sha256', cfg.apiSecret).update(ts + method + '/v2' + pathAndQuery + payload).digest('hex');
  return getJson(BITVAVO + pathAndQuery, {
    method,
    headers: {
      'Bitvavo-Access-Key': cfg.apiKey,
      'Bitvavo-Access-Signature': sig,
      'Bitvavo-Access-Timestamp': ts,
      'Bitvavo-Access-Window': '10000',
      'Content-Type': 'application/json',
    },
    body: payload || undefined,
  });
}

async function getBalance(cfg, symbol) {
  const rows = await bitvavoPrivate(cfg, 'GET', `/balance?symbol=${symbol}`);
  const r = rows[0];
  return r ? +r.available : 0;
}

// Marktorder. Koop: bedrag in EUR (amountQuote). Verkoop: hoeveelheid munten (amount).
async function marketOrder(cfg, side, { amountQuote, amount }) {
  const body = { market: cfg.market, side, orderType: 'market', operatorId: cfg.operatorId };
  if (amountQuote !== undefined) body.amountQuote = amountQuote.toFixed(2);
  if (amount !== undefined) body.amount = String(amount);
  const r = await bitvavoPrivate(cfg, 'POST', '/order', body);
  return {
    coin: +r.filledAmount || 0,
    eur: +r.filledAmountQuote || 0,
    fee: +r.feePaid || 0,
    orderId: r.orderId,
  };
}

module.exports = { getCandles, getHistory, closedOnly, getPrice, getBalance, marketOrder, INTERVAL_MS };
