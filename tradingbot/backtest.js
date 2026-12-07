#!/usr/bin/env node
// Backtest: test de strategie op historische koersen met dezelfde instellingen als de bot.
//   node tradingbot/backtest.js                 (laatste 2000 candles van je markt)
//   node tradingbot/backtest.js 5000            (meer historie)
//   node tradingbot/backtest.js --demo          (nagebootste koersen, zonder internet)
//   node tradingbot/backtest.js --grid          (probeert meerdere EMA-combinaties)
'use strict';
const { config: base } = require('./config');
const ex = require('./exchange');
const { prepare, signalAt } = require('./indicators');

function backtest(candles, cfg) {
  const closes = candles.map((c) => c.close);
  const ind = prepare(closes, cfg);
  const feeF = cfg.feePct / 100;
  let eur = cfg.paperStartEur, coin = 0, entry = null;
  let peak = eur, maxDd = 0;
  const trades = [];

  const sell = (price, reason, i) => {
    eur += coin * price * (1 - feeF);
    trades.push({ i, entry, exit: price, pct: ((price * (1 - feeF)) / (entry / (1 - feeF)) - 1) * 100, reason });
    coin = 0; entry = null;
  };

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    // Stop-loss/take-profit binnen de candle (stop-loss eerst: voorzichtigste aanname).
    if (coin > 0) {
      const sl = cfg.stopLossPct > 0 ? entry * (1 - cfg.stopLossPct / 100) : null;
      const tp = cfg.takeProfitPct > 0 ? entry * (1 + cfg.takeProfitPct / 100) : null;
      if (sl && c.low <= sl) sell(Math.min(sl, c.open), 'stop-loss', i);
      else if (tp && c.high >= tp) sell(Math.max(tp, c.open), 'take-profit', i);
    }
    // Signaal op de slotkoers van de vorige candle; uitvoering op de opening van deze candle.
    const sig = signalAt(ind, closes, i - 1);
    if (sig === 'buy' && coin === 0) {
      const spend = Math.min(eur, cfg.maxTradeEur);
      if (spend >= 5) { coin = (spend * (1 - feeF)) / c.open; eur -= spend; entry = c.open; }
    } else if (sig === 'sell' && coin > 0) {
      sell(c.open, 'crossover', i);
    }
    const eq = eur + coin * c.close;
    peak = Math.max(peak, eq);
    maxDd = Math.max(maxDd, (1 - eq / peak) * 100);
  }
  const last = candles[candles.length - 1].close;
  const final = eur + coin * last;
  const wins = trades.filter((t) => t.pct > 0).length;
  return {
    final,
    returnPct: (final / cfg.paperStartEur - 1) * 100,
    holdPct: (last / candles[0].close - 1) * 100,
    trades: trades.length,
    winRate: trades.length ? (wins / trades.length) * 100 : 0,
    avgTrade: trades.length ? trades.reduce((a, t) => a + t.pct, 0) / trades.length : 0,
    maxDd,
    list: trades,
  };
}

// Nagebootste koersen (random walk met trends) om de werking te testen zonder internet.
function demoCandles(n, seed = 42) {
  let s = seed;
  const rnd = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
  let price = 60000, drift = 0;
  const out = [];
  const t0 = Date.now() - n * 36e5;
  for (let i = 0; i < n; i++) {
    if (i % 200 === 0) drift = (rnd() - 0.5) * 0.004;
    const open = price;
    price = Math.max(100, price * (1 + drift + gauss() * 0.008));
    const hi = Math.max(open, price) * (1 + rnd() * 0.004);
    const lo = Math.min(open, price) * (1 - rnd() * 0.004);
    out.push({ t: t0 + i * 36e5, open, high: hi, low: lo, close: price, volume: 1 });
  }
  return out;
}

const eur = (x) => '€' + x.toFixed(2);
const pct = (x) => (x >= 0 ? '+' : '') + x.toFixed(2) + '%';

function report(r, cfg) {
  console.log(`EMA ${cfg.fast}/${cfg.slow}${cfg.trendFilter ? ', trendfilter SMA' + cfg.trendFilter : ''}, stop-loss ${cfg.stopLossPct}%, take-profit ${cfg.takeProfitPct}%, max ${eur(cfg.maxTradeEur)} per trade, kosten ${cfg.feePct}%`);
  console.log(`  Eindwaarde:         ${eur(r.final)} (start ${eur(cfg.paperStartEur)})`);
  console.log(`  Rendement bot:      ${pct(r.returnPct)}`);
  console.log(`  Kopen en vasthouden: ${pct(r.holdPct)} (koersverandering van de munt)`);
  console.log(`  Trades:             ${r.trades}, winst bij ${r.winRate.toFixed(0)}%, gemiddeld ${pct(r.avgTrade)} per trade`);
  console.log(`  Grootste daling:    -${r.maxDd.toFixed(2)}%`);
}

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const demo = args.includes('--demo');
    const n = Number(args.find((a) => /^\d+$/.test(a))) || 2000;
    const cfg = { ...base };
    let candles;
    if (demo) {
      candles = demoCandles(n);
      console.log(`Demo: ${n} nagebootste uur-candles (geen echte koersen).\n`);
    } else {
      console.log(`Historie ophalen: ${cfg.market} ${cfg.interval} via ${cfg.exchange}...`);
      candles = ex.closedOnly(await ex.getHistory(cfg, n), cfg.interval);
      console.log(`${candles.length} candles, ${new Date(candles[0].t).toISOString().slice(0, 10)} t/m ${new Date(candles[candles.length - 1].t).toISOString().slice(0, 10)}\n`);
    }
    if (args.includes('--grid')) {
      const rows = [];
      for (const fast of [5, 9, 12, 20, 50]) for (const slow of [21, 26, 50, 100, 200]) {
        if (slow <= fast) continue;
        const r = backtest(candles, { ...cfg, fast, slow });
        rows.push({ fast, slow, ...r });
      }
      rows.sort((a, b) => b.returnPct - a.returnPct);
      console.log('FAST SLOW  rendement  trades  winst%  max.daling');
      for (const r of rows) console.log(`${String(r.fast).padStart(4)} ${String(r.slow).padStart(4)}  ${pct(r.returnPct).padStart(9)}  ${String(r.trades).padStart(6)}  ${r.winRate.toFixed(0).padStart(5)}%  -${r.maxDd.toFixed(1)}%`);
      console.log('\nLet op: de beste combinatie uit het verleden is geen garantie voor de toekomst (overfitting).');
    } else {
      report(backtest(candles, cfg), cfg);
    }
  })().catch((err) => { console.error('Backtest mislukt:', err.message); process.exit(1); });
}

module.exports = { backtest, demoCandles };
