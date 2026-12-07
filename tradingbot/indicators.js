// Indicatoren en het koop/verkoopsignaal van de strategie.
'use strict';

// EMA-reeks; de eerste waarde is het gewone gemiddelde van de eerste `period` koersen.
function ema(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
  out[period - 1] = prev;
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function sma(values, period) {
  const out = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

// Rekent alle indicatoren één keer uit, zodat backtest en bot dezelfde logica gebruiken.
function prepare(closes, cfg) {
  return {
    fast: ema(closes, cfg.fast),
    slow: ema(closes, cfg.slow),
    trend: cfg.trendFilter > 0 ? sma(closes, cfg.trendFilter) : null,
  };
}

// Signaal op gesloten candle i: 'buy', 'sell' of null.
function signalAt(ind, closes, i) {
  const f = ind.fast, s = ind.slow;
  if (i < 1 || f[i] == null || s[i] == null || f[i - 1] == null || s[i - 1] == null) return null;
  const crossUp = f[i - 1] <= s[i - 1] && f[i] > s[i];
  const crossDown = f[i - 1] >= s[i - 1] && f[i] < s[i];
  if (crossUp) {
    if (ind.trend && (ind.trend[i] == null || closes[i] < ind.trend[i])) return null; // trendfilter
    return 'buy';
  }
  if (crossDown) return 'sell';
  return null;
}

module.exports = { ema, sma, prepare, signalAt };
