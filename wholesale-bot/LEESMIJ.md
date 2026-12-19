# Wholesale Boxes 99% · Telegram-bot

Gratis bot voor je Telegram-kanaal: geen AI, geen betaalde API, geen npm-pakketten. Draait in Termux op je telefoon.

## Wat klanten zien (Engels)
- 🛒 **Order wholesale**: jouw link (hgpep.com/wholesale)
- 💰 **Price list**: alle 161 producten per categorie, tik op een product voor alle sterktes en prijzen
- 🔥 **Popular**: Tirzepatide en Retatrutide in één overzicht
- 🔎 **Zoeken**: klant typt gewoon `tirz`, `BPC`, `NAD`… en krijgt de prijzen
- 📦 How to order · 🚚 Shipping · 🔬 Quality & COA · 🤝 Partner program
- 💬 **Talk to sales**: berichten (ook foto's of spraak) komen bij jou binnen

## Wat jij kunt (Nederlands, typ /beheer in de bot)
| Commando | Wat het doet |
|---|---|
| *antwoorden* op een 📩-klantbericht | je antwoord gaat naar die klant |
| `/post tekst` | bericht in je kanaal, met knoppen Order now · Price list · Ask sales |
| `/post` als antwoord op een foto/video | die foto/video naar het kanaal, met knoppen |
| `/prijslijst` | volledige prijslijst in het kanaal |
| `/knoppen` | vast menubericht in het kanaal (daarna vastzetten) |
| `/broadcast` als antwoord op een bericht | naar alle bot-gebruikers |
| `/prijs TR10 42` | prijs aanpassen |
| `/nieuw CODE \| Naam \| 10mg × 10 vials \| 55` | product toevoegen |
| `/weg CODE` | product verwijderen |
| `/stats` | aantal gebruikers |

## Installeren (Termux)
1. Telegram → **@BotFather** → `/newbot` → naam *Wholesale Boxes 99%* → kopieer het token.
2. In Termux:
   ```
   cd ~/Ghost && git pull
   cd wholesale-bot && cp .env.voorbeeld .env && nano .env     # alleen het token invullen
   node bot.js
   ```
3. Stuur de bot een bericht: hij geeft je je **ID**. Zet dat bij `OWNER_ID` in `.env` en start opnieuw.
4. Je groep (https://t.me/+rvO8X1jBcRY2ODA0) → Beheerders → **voeg de bot toe**. De bot stuurt je een bevestiging en onthoudt de groep. Nieuwe leden krijgen voortaan automatisch een welkom met knoppen.
5. In de bot: `/knoppen` en zet dat bericht vast in je kanaal.

Daarna start hij vanzelf mee met `sh ~/Ghost/scripts/termux-start.sh` (log: `~/Ghost/data/wholesale-bot.log`).

Prijzen staan in `catalog.json` (uit jouw Wholesale_Prijslijst_2026, map `bron/`). Prijzen veranderen? Gebruik `/prijs` in de bot.

## Betalen, euro's en verzendkosten

Zet in `.env`:

```
PAYMENT=Bank: NL00 BUNQ 0123 4567 89 t.n.v. Jouw Naam | USDT (TRC20): Txxxxxxxx
BUNQME=https://bunq.me/jouwnaam
EUR_RATE=0.86
SHIPPING=100
SHIPPING_PER=10
```

- **PAYMENT**: je rekeningnummer / andere betaalmethodes (regels scheiden met `|`). De klant ziet dit bij het eindbedrag.
- **BUNQME**: de klant krijgt een knop *💳 Pay €… with bunq* met het juiste bedrag en "Order 1001" al ingevuld.
- **EUR_RATE**: koers 1 dollar = … euro. Dan staan overal euro's naast de dollars ($42 (€36.12)). Nodig voor de bunq-knop.
- **SHIPPING / SHIPPING_PER**: $100 per 10 dozen (1–10 dozen $100, 11–20 dozen $200), next day verzonden. `SHIPPING=0` = jij bepaalt per bestelling: `/verzend 1001 25` → de klant krijgt meteen het eindbedrag + betaalgegevens.

Flow: klant bestelt → jij krijgt de bestelling → (`/verzend …`) → klant betaalt + stuurt screenshot → jij tikt ✅ Betaald → 📦 Verzonden en stuurt de track & trace als antwoord.

## Automatisch
- De prijslijst wordt elke 3 dagen automatisch in de groep gezet (de oude wordt weggehaald). Ander aantal dagen: `AUTO_PRICELIST_DAYS=` in `.env` (0 = uit).
- Iedereen in de groep kan typen: `/pricelist` (alle prijzen), `/price tirz` (één product), `/order` (knoppen). Bij `/` verschijnt dit menu vanzelf.
- Nieuwe leden krijgen een welkom met de populaire prijzen en bestelknoppen; het vorige welkomstbericht wordt weggehaald.

## COA's
Stuur de bot een foto of PDF van een certificaat met als bijschrift `/coa TR10 Freedom Diagnostics` (meer codes mag: `/coa TR10 TR15 Janoshik`). Klanten typen `/coa tirz` in de bot of de groep. Overzicht: `/coas` · verwijderen: `/coaweg TR10`.
