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
   cd wholesale-bot && cp .env.voorbeeld .env && nano .env     # token + kanaal invullen
   node bot.js
   ```
3. Stuur de bot een bericht: hij geeft je je **ID**. Zet dat bij `OWNER_ID` in `.env` en start opnieuw.
4. Kanaal → Beheerders → **voeg de bot toe** (recht: berichten plaatsen).
5. In de bot: `/knoppen` en zet dat bericht vast in je kanaal.

Daarna start hij vanzelf mee met `sh ~/Ghost/scripts/termux-start.sh` (log: `~/Ghost/data/wholesale-bot.log`).

Prijzen staan in `catalog.json` (uit jouw Wholesale_Prijslijst_2026, map `bron/`). Prijzen veranderen? Gebruik `/prijs` in de bot.
