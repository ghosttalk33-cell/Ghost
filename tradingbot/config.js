// Instellingen: uit tradingbot/.env (zie .env.example) of uit omgevingsvariabelen.
'use strict';
const fs = require('fs');
const path = require('path');

const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/\s+#.*$/, '').replace(/^["']|["']$/g, '');
    }
  }
}

const e = process.env;
const num = (k, d) => (e[k] !== undefined && e[k] !== '' ? Number(e[k]) : d);
const bool = (k, d) => (e[k] !== undefined && e[k] !== '' ? /^(1|true|ja|yes)$/i.test(e[k]) : d);

const LIVE_CONFIRM_TEXT = 'IK BEGRIJP HET RISICO';

const config = {
  exchange: (e.EXCHANGE || 'bitvavo').toLowerCase(), // bitvavo | binance (binance alleen voor koersdata)
  market: e.MARKET || 'BTC-EUR',                     // Bitvavo-notatie; voor Binance wordt dit BTCEUR
  interval: e.INTERVAL || '1h',                      // 1m 5m 15m 30m 1h 2h 4h 1d
  // Strategie: EMA-crossover
  fast: num('FAST', 12),
  slow: num('SLOW', 26),
  trendFilter: num('TREND_FILTER', 0),               // bijv. 200: alleen kopen als koers boven SMA200 ligt (0 = uit)
  // Risico
  stopLossPct: num('STOP_LOSS_PCT', 3),              // verkoop als koers X% onder instapprijs komt (0 = uit)
  takeProfitPct: num('TAKE_PROFIT_PCT', 0),          // verkoop als koers X% boven instapprijs komt (0 = uit)
  maxTradeEur: num('MAX_TRADE_EUR', 100),            // nooit meer dan dit per aankoop inzetten
  dailyLossLimitPct: num('DAILY_LOSS_LIMIT_PCT', 5), // pauzeer de bot bij X% verlies op één dag
  feePct: num('FEE_PCT', 0.25),                      // handelskosten per trade (Bitvavo taker: 0,25%)
  // Paper trading
  paperStartEur: num('PAPER_START_EUR', 1000),
  // Live (standaard uit)
  live: bool('LIVE_TRADING', false),
  liveConfirm: e.LIVE_CONFIRM || '',
  apiKey: e.BITVAVO_API_KEY || '',
  apiSecret: e.BITVAVO_API_SECRET || '',
  operatorId: num('BITVAVO_OPERATOR_ID', 1),
  // Telegram
  telegramToken: e.TELEGRAM_TOKEN || '',
  telegramChatId: e.TELEGRAM_CHAT_ID || '',
  // Overig
  pollSeconds: num('POLL_SECONDS', 60),
  dataDir: e.DATA_DIR || path.join(__dirname, 'data'),
};

function validate() {
  const errs = [];
  if (!(config.fast > 0 && config.slow > config.fast)) errs.push('SLOW moet groter zijn dan FAST.');
  if (!(config.maxTradeEur > 0)) errs.push('MAX_TRADE_EUR moet groter dan 0 zijn.');
  if (config.live) {
    if (config.exchange !== 'bitvavo') errs.push('Live handelen kan alleen via Bitvavo.');
    if (!config.apiKey || !config.apiSecret) errs.push('Live handelen vraagt BITVAVO_API_KEY en BITVAVO_API_SECRET.');
    if (config.liveConfirm !== LIVE_CONFIRM_TEXT) errs.push(`Zet LIVE_CONFIRM="${LIVE_CONFIRM_TEXT}" om live te handelen.`);
  }
  return errs;
}

module.exports = { config, validate, LIVE_CONFIRM_TEXT };
