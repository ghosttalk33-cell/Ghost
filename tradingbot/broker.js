// Portefeuille en orders. Paper: nepgeld, echte koersen. Live: echte orders via Bitvavo.
'use strict';
const fs = require('fs');
const path = require('path');
const ex = require('./exchange');

const floor8 = (x) => Math.floor(x * 1e8) / 1e8;

class Broker {
  constructor(cfg) {
    this.cfg = cfg;
    this.file = path.join(cfg.dataDir, cfg.live ? 'state-live.json' : 'state-paper.json');
    this.state = this.load();
  }

  load() {
    try {
      return JSON.parse(fs.readFileSync(this.file, 'utf8'));
    } catch {
      return {
        eur: this.cfg.live ? 0 : this.cfg.paperStartEur,
        coin: 0,
        entryPrice: null,
        startEquity: this.cfg.live ? null : this.cfg.paperStartEur,
        trades: [],
        paused: false,
        pauseReason: '',
        lastCandle: null,
        day: null,
      };
    }
  }

  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.state, null, 2));
    fs.renameSync(this.file + '.tmp', this.file);
  }

  // Restjes onder de €5 (minimale ordergrootte bij Bitvavo) tellen niet als positie.
  get inPosition() {
    const p = this.lastPrice || this.state.entryPrice || 0;
    return this.state.coin > 0 && (p === 0 || this.state.coin * p >= 5);
  }

  equity(price) { return this.state.eur + this.state.coin * price; }

  // Live: saldo's ophalen bij Bitvavo, zodat de bot nooit met verkeerde getallen rekent.
  async sync() {
    if (!this.cfg.live) return;
    const [base, quote] = this.cfg.market.split('-');
    this.state.eur = await ex.getBalance(this.cfg, quote);
    this.state.coin = await ex.getBalance(this.cfg, base);
  }

  async buy(price, reason) {
    const spend = Math.min(this.state.eur, this.cfg.maxTradeEur);
    if (spend < 5) throw new Error(`Te weinig saldo om te kopen (€${this.state.eur.toFixed(2)}).`);
    let fill;
    if (this.cfg.live) {
      const r = await ex.marketOrder(this.cfg, 'buy', { amountQuote: spend });
      fill = { coin: r.coin, eur: r.eur, fee: r.fee, price: r.coin ? r.eur / r.coin : price };
      await this.sync();
    } else {
      const fee = spend * this.cfg.feePct / 100;
      const coin = (spend - fee) / price;
      fill = { coin, eur: spend, fee, price };
      this.state.eur -= spend;
      this.state.coin += coin;
    }
    this.state.entryPrice = fill.price;
    return this.record('KOOP', fill, reason);
  }

  async sell(price, reason) {
    if (!this.inPosition) throw new Error('Geen positie om te verkopen.');
    let fill;
    if (this.cfg.live) {
      const r = await ex.marketOrder(this.cfg, 'sell', { amount: floor8(this.state.coin) });
      fill = { coin: r.coin, eur: r.eur, fee: r.fee, price: r.coin ? r.eur / r.coin : price };
      await this.sync();
    } else {
      const gross = this.state.coin * price;
      const fee = gross * this.cfg.feePct / 100;
      fill = { coin: this.state.coin, eur: gross - fee, fee, price };
      this.state.eur += gross - fee;
      this.state.coin = 0;
    }
    const entry = this.state.entryPrice;
    this.state.entryPrice = null;
    const t = this.record('VERKOOP', fill, reason);
    if (entry) t.resultPct = (fill.price / entry - 1) * 100 - 2 * this.cfg.feePct;
    this.save();
    return t;
  }

  record(side, fill, reason) {
    const t = { time: new Date().toISOString(), side, price: fill.price, coin: fill.coin, eur: fill.eur, fee: fill.fee, reason };
    this.state.trades.push(t);
    if (this.state.trades.length > 500) this.state.trades.shift();
    this.save();
    return t;
  }
}

module.exports = { Broker };
