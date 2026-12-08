# 🤖 Trading bot (crypto, Bitvavo)

Een bot die zelfstandig crypto koopt en verkoopt met een **EMA-crossover-strategie**. Je bedient hem via **Telegram**.
Standaard gebruikt hij **paper trading**: nepgeld en echte koersen. Je kunt dus eerst zien hoe hij het doet zonder risico.

> ⚠️ Geen enkele bot maakt gegarandeerd winst. Een strategie die in het verleden werkte, kan in de toekomst verlies geven.
> Gebruik pas echt geld na een paar weken paper trading, en alleen geld dat je kunt missen.

## Hoe hij handelt

- **Kopen**: als het snelle gemiddelde (EMA 12) boven het trage gemiddelde (EMA 26) uitkomt: de koers begint te stijgen.
- **Verkopen**: als het snelle gemiddelde weer onder het trage zakt, of eerder bij een stop-loss of take-profit.
- Beslissingen vallen alleen op **gesloten candles** (standaard 1 uur), dus niet op elke kleine beweging.
- **Veiligheid**:
  - maximaal `MAX_TRADE_EUR` per aankoop
  - stop-loss (standaard -3%)
  - een **dagelijkse verlieslimiet** (standaard -5%): de bot verkoopt dan en pauzeert tot de volgende dag
  - de bot heeft altijd maar één positie tegelijk

## Installeren

Je hebt alleen Node.js 18 of nieuwer nodig. Er zijn geen extra pakketten nodig.

```bash
cp tradingbot/.env.example tradingbot/.env
nano tradingbot/.env        # instellingen aanpassen
npm run trading             # of: node tradingbot/bot.js
```

Nog makkelijker: één regel die alles voor je doet (ook Telegram koppelen):

```bash
curl -fsSL https://raw.githubusercontent.com/ghosttalk33-cell/Ghost/ccr-478edd1f-vn0vxf/tradingbot/setup.sh | bash
```

### Telegram koppelen

1. Open **@BotFather** in Telegram, stuur `/newbot` en kopieer het token naar `TELEGRAM_TOKEN`.
   Gebruik een **nieuwe** bot, niet de bot van de prijsvolger: twee programma's kunnen niet tegelijk één bot uitlezen.
2. Stuur je nieuwe bot een bericht en open daarna `https://api.telegram.org/bot<TOKEN>/getUpdates`.
   Het getal bij `"chat":{"id":...}` is je `TELEGRAM_CHAT_ID`.
3. Start de bot. Je krijgt een welkomstbericht.

De bot voert alleen commando's uit die uit jouw chat komen.

| Commando | Wat het doet |
|---|---|
| `/status` | koers, saldo, open positie, resultaat vandaag en sinds de start |
| `/trades` | de laatste 10 trades met resultaat |
| `/pauze` | geen nieuwe trades meer (de stop-loss blijft actief) |
| `/hervat` | de bot handelt weer |
| `/verkoop` | de open positie nu verkopen |
| `/koop` | nu kopen (tot `MAX_TRADE_EUR`) |

## Eerst testen: backtest

Test de strategie op echte historische koersen voordat je de bot laat draaien:

```bash
node tradingbot/backtest.js            # laatste 2000 candles van je markt
node tradingbot/backtest.js 8000       # meer historie
node tradingbot/backtest.js --grid     # vergelijkt verschillende EMA-combinaties
node tradingbot/backtest.js --demo     # nagebootste koersen, werkt zonder internet
```

Je ziet het rendement van de bot naast **kopen en vasthouden**. Als de bot daar niet duidelijk boven zit, of de grootste daling te groot is, pas dan de instellingen aan voordat je hem laat draaien.

## Instellingen (`tradingbot/.env`)

| Instelling | Standaard | Uitleg |
|---|---|---|
| `MARKET` | `BTC-EUR` | elke Bitvavo-markt, bijv. `ETH-EUR` of `SOL-EUR` |
| `INTERVAL` | `1h` | `15m`, `1h`, `4h`, `1d` … (een langer interval geeft minder trades en minder handelskosten) |
| `FAST` / `SLOW` | `12` / `26` | periodes van de EMA's |
| `TREND_FILTER` | `0` | bijv. `200`: alleen kopen als de koers boven het 200-candle-gemiddelde ligt |
| `STOP_LOSS_PCT` | `3` | verkoop bij zoveel procent verlies |
| `TAKE_PROFIT_PCT` | `0` (uit) | verkoop bij zoveel procent winst |
| `MAX_TRADE_EUR` | `100` | maximaal bedrag per aankoop |
| `DAILY_LOSS_LIMIT_PCT` | `5` | pauzeer bij zoveel procent verlies op één dag |
| `PAPER_START_EUR` | `1000` | startbedrag in nepgeld |
| `EXCHANGE` | `bitvavo` | `binance` kan ook voor koersdata (alleen paper) |

De stand van de bot wordt bewaard in `tradingbot/data/` en blijft na een herstart behouden.
Wil je opnieuw beginnen met paper trading? Verwijder dan `tradingbot/data/state-paper.json`.

## Altijd laten draaien

De bot moet blijven draaien om te kunnen handelen. Dat kan bijvoorbeeld op een VPS, een Raspberry Pi of in Termux op je telefoon:

```bash
npm install -g pm2
pm2 start tradingbot/bot.js --name tradingbot
pm2 save && pm2 startup     # automatisch starten na een herstart
pm2 logs tradingbot
```

## Live handelen met echt geld

Doe dit pas als paper trading een paar weken goed is gegaan.

1. Maak bij Bitvavo (Instellingen → API) een API-sleutel aan met alleen de rechten **Bekijken** en **Handelen**.
   Zet **Opnemen NIET aan**, en beperk de sleutel tot het IP-adres van de server als dat kan.
2. Zet in `.env`:
   ```
   LIVE_TRADING=true
   LIVE_CONFIRM=IK BEGRIJP HET RISICO
   BITVAVO_API_KEY=...
   BITVAVO_API_SECRET=...
   ```
3. Begin met een klein bedrag op je Bitvavo-rekening en een lage `MAX_TRADE_EUR`.

In live-modus haalt de bot het saldo steeds bij Bitvavo op en plaatst hij marktorders.
De live-koppeling is gebouwd volgens de API-documentatie van Bitvavo, maar nog niet getest met een echte rekening.
Controleer de eerste trades daarom zelf in de Bitvavo-app.
Krijg je een foutmelding over `operatorId`, pas dan `BITVAVO_OPERATOR_ID` aan.
