#!/usr/bin/env node
// Trading bot: EMA-crossover op één crypto-markt, met stop-loss, dagelijkse verlieslimiet en Telegram-bediening.
// Start: node tradingbot/bot.js   (paper trading, tenzij LIVE_TRADING aan staat)
'use strict';
const { config: cfg, validate } = require('./config');
const ex = require('./exchange');
const { prepare, signalAt } = require('./indicators');
const { Broker } = require('./broker');
const { Telegram, escapeHtml } = require('./telegram');

const errs = validate();
if (errs.length) {
  console.error('Instellingen kloppen niet:\n- ' + errs.join('\n- '));
  process.exit(1);
}

const broker = new Broker(cfg);
const tg = new Telegram(cfg.telegramToken, cfg.telegramChatId);
const mode = cfg.live ? '🔴 LIVE' : '🧪 PAPER';
const eur = (x) => '€' + Number(x).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (x) => (x >= 0 ? '+' : '') + x.toFixed(2) + '%';
const coinName = cfg.market.split('-')[0];
const today = () => new Date().toISOString().slice(0, 10);

let failures = 0;
let busy = false;

function tradeMsg(t) {
  const icon = t.side === 'KOOP' ? '🟢' : '🔴';
  let s = `${icon} <b>${t.side}</b> ${mode}\n${t.coin.toFixed(6)} ${coinName} @ ${eur(t.price)} (${eur(t.eur)})\nReden: ${escapeHtml(t.reason)}`;
  if (t.resultPct !== undefined) s += `\nResultaat: <b>${pct(t.resultPct)}</b>`;
  return s;
}

async function statusMsg() {
  const price = await ex.getPrice(cfg);
  broker.lastPrice = price;
  await broker.sync();
  const st = broker.state;
  const eq = broker.equity(price);
  let s = `${mode} — ${cfg.market} (${cfg.interval}, EMA ${cfg.fast}/${cfg.slow})\n`;
  s += `Koers: ${eur(price)}\nEUR: ${eur(st.eur)}\n${coinName}: ${st.coin.toFixed(6)}\nTotale waarde: <b>${eur(eq)}</b>`;
  if (st.startEquity) s += ` (${pct((eq / st.startEquity - 1) * 100)} sinds start)`;
  if (broker.inPosition && st.entryPrice) s += `\nOpen positie: instap ${eur(st.entryPrice)}, nu ${pct((price / st.entryPrice - 1) * 100)}`;
  if (st.day) s += `\nVandaag: ${pct((eq / st.day.equity - 1) * 100)}`;
  s += `\nStatus: ${st.paused ? '⏸ gepauzeerd' + (st.pauseReason ? ' (' + escapeHtml(st.pauseReason) + ')' : '') : '▶️ actief'}`;
  return s;
}

async function tick() {
  if (busy) return;
  busy = true;
  try {
    await broker.sync();
    const price = await ex.getPrice(cfg);
    broker.lastPrice = price;
    const st = broker.state;
    const eq = broker.equity(price);
    if (st.startEquity == null) st.startEquity = eq;

    // Nieuwe dag: verliesteller op nul, en een pauze door de daglimiet vervalt.
    if (!st.day || st.day.date !== today()) {
      st.day = { date: today(), equity: eq };
      if (st.paused && st.pauseReason === 'daglimiet') {
        st.paused = false; st.pauseReason = '';
        await tg.send('▶️ Nieuwe dag: de bot handelt weer.');
      }
    }

    // Stop-loss / take-profit, elke ronde op de actuele koers.
    if (broker.inPosition && st.entryPrice) {
      const change = (price / st.entryPrice - 1) * 100;
      if (cfg.stopLossPct > 0 && change <= -cfg.stopLossPct) {
        await tg.send(tradeMsg(await broker.sell(price, `stop-loss (${pct(change)})`)));
      } else if (cfg.takeProfitPct > 0 && change >= cfg.takeProfitPct) {
        await tg.send(tradeMsg(await broker.sell(price, `take-profit (${pct(change)})`)));
      }
    }

    // Dagelijkse verlieslimiet: positie sluiten en pauzeren tot morgen.
    const dayChange = (broker.equity(price) / st.day.equity - 1) * 100;
    if (!st.paused && cfg.dailyLossLimitPct > 0 && dayChange <= -cfg.dailyLossLimitPct) {
      if (broker.inPosition) await tg.send(tradeMsg(await broker.sell(price, `daglimiet bereikt (${pct(dayChange)})`)));
      st.paused = true; st.pauseReason = 'daglimiet';
      await tg.send(`⏸ Daglimiet van -${cfg.dailyLossLimitPct}% bereikt. Ik handel morgen weer (of eerder met /hervat).`);
    }

    // Strategie: alleen beslissen als er een nieuwe candle gesloten is.
    const need = Math.max(cfg.slow, cfg.trendFilter) * 3 + 10;
    const candles = ex.closedOnly(await ex.getCandles(cfg, need), cfg.interval);
    const last = candles[candles.length - 1];
    if (last && last.t !== st.lastCandle) {
      st.lastCandle = last.t;
      const closes = candles.map((c) => c.close);
      const sig = signalAt(prepare(closes, cfg), closes, closes.length - 1);
      if (sig === 'buy' && !broker.inPosition && !st.paused) {
        await tg.send(tradeMsg(await broker.buy(price, `EMA ${cfg.fast} kruist boven EMA ${cfg.slow}`)));
      } else if (sig === 'sell' && broker.inPosition && !st.paused) {
        await tg.send(tradeMsg(await broker.sell(price, `EMA ${cfg.fast} kruist onder EMA ${cfg.slow}`)));
      }
      console.log(`${new Date().toISOString()} candle ${new Date(last.t).toISOString()} close ${last.close} signaal: ${sig || '-'}`);
    }
    broker.save();
    if (failures >= 3) await tg.send('✅ Verbinding hersteld.');
    failures = 0;
  } catch (err) {
    failures++;
    console.error('Fout:', err.message);
    if (failures === 3 || failures % 60 === 0) await tg.send(`⚠️ Probleem (${failures}x op rij): ${escapeHtml(err.message)}`);
  } finally {
    busy = false;
  }
}

const HELP = `Commando's:
/status – saldo, koers en open positie
/trades – laatste 10 trades
/pauze – geen nieuwe trades (stop-loss blijft actief)
/hervat – weer handelen
/verkoop – open positie nu verkopen
/koop – nu kopen (max ${eur(cfg.maxTradeEur)})`;

async function onCommand(cmd) {
  const st = broker.state;
  switch (cmd) {
    case '/start': case '/help': return tg.send(`🤖 Trading bot ${mode}\n\n${HELP}`);
    case '/status': return tg.send(await statusMsg());
    case '/trades': {
      const list = st.trades.slice(-10).reverse();
      if (!list.length) return tg.send('Nog geen trades.');
      return tg.send(list.map((t) => `${t.time.slice(0, 16).replace('T', ' ')} ${t.side === 'KOOP' ? '🟢' : '🔴'} ${eur(t.price)}${t.resultPct !== undefined ? ' ' + pct(t.resultPct) : ''} – ${escapeHtml(t.reason)}`).join('\n'));
    }
    case '/pauze': st.paused = true; st.pauseReason = 'handmatig'; broker.save(); return tg.send('⏸ Gepauzeerd. Stop-loss blijft actief.');
    case '/hervat': st.paused = false; st.pauseReason = ''; broker.save(); return tg.send('▶️ Bot handelt weer.');
    case '/verkoop': {
      if (!broker.inPosition) return tg.send('Er is geen open positie.');
      const price = await ex.getPrice(cfg);
      return tg.send(tradeMsg(await broker.sell(price, 'handmatig via Telegram')));
    }
    case '/koop': {
      if (broker.inPosition) return tg.send('Er is al een open positie.');
      const price = await ex.getPrice(cfg);
      broker.lastPrice = price;
      return tg.send(tradeMsg(await broker.buy(price, 'handmatig via Telegram')));
    }
    default: return tg.send(HELP);
  }
}

(async () => {
  console.log(`Trading bot ${mode.replace(/^\S+ /, '')} gestart: ${cfg.market} ${cfg.interval}, EMA ${cfg.fast}/${cfg.slow}, max ${eur(cfg.maxTradeEur)} per trade.`);
  if (!tg.enabled) console.log('Telegram staat uit (geen TELEGRAM_TOKEN/TELEGRAM_CHAT_ID). Meldingen komen in deze terminal.');
  await tg.send(`🤖 Trading bot gestart ${mode}\n${cfg.market}, ${cfg.interval}, EMA ${cfg.fast}/${cfg.slow}, stop-loss ${cfg.stopLossPct}%, max ${eur(cfg.maxTradeEur)} per trade.\n\n${HELP}`);
  tg.listen(onCommand);
  await tick();
  setInterval(tick, cfg.pollSeconds * 1000);
})();

process.on('SIGINT', () => { broker.save(); process.exit(0); });
process.on('SIGTERM', () => { broker.save(); process.exit(0); });
