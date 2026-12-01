# Overname-prompt voor een nieuw gesprek

Kopieer alles hieronder (vanaf de streep) en plak het als eerste bericht in een nieuw gesprek met Claude Code, met deze repository erbij.

---

Je neemt het werk over aan **Ghost** (repository `ghosttalk33-cell/Ghost`). Lees eerst `README.md` en deze samenvatting. Praat **Nederlands**, in **eenvoudige taal**, stap voor stap: ik ben niet technisch en werk vooral op mijn telefoon.

## Wie en wat
- Ik beheer de Telegram-groep **PEPTIDEPRAAT.NL** (`t.me/peptidepraat`, ± 490 leden) en de webshop **nlpeptideshop.nl** (merknaam "NL Peptides"). Ik heb **X Premium**.
- Ghost draait op mijn **Samsung S26 Ultra in Termux** (Android), met automatisch starten via **Termux:Boot**. Browser: Brave (delen van plaatjes werkt beter in Chrome).
- Bijwerken doe ik in Termux met **`ghost-update`** (git pull + npm install + herstart). Meekijken: `ghost-log`. Andere commando's: `ghost-start`, `ghost-stop`.
- Pagina's: `localhost:3000/poster.html` (Ghost Poster), `/prijzen.html` (prijsvolger NL), `/dashboard.html`, `/` (website-crawler).

## Branches (belangrijk)
- Ontwikkelen op de branch van de sessie, en **daarna ook pushen naar `claude/wat-kan-je-nog-maken-2vgrv8`**: die branch trekt mijn telefoon binnen met `ghost-update`.
- Push naar de vaste branch alleen als fast-forward (`git push origin HEAD:claude/wat-kan-je-nog-maken-2vgrv8`).
- Let op: een push die `pricewatch.js`, `shops-*.txt` of `public/pricewatch.html` raakt, start de GitHub-workflow die de online prijzenpagina ververst (dat is normaal).

## Bestanden
| Bestand | Wat |
|---|---|
| `server.js` | HTTP-server, crawler, back-up/terugzetten (`/api/backup`, `/api/restore`), installeert ontbrekende npm-pakketten zelf bij het starten |
| `auth.js` | Inloggen (alleen actief als er gebruikers zijn; op de telefoon niet) |
| `pricewatch.js` | Prijsvolger (shops scannen, peptides herkennen, `changes.json`); herkent namen als Big R/Big T/Glow/Klow en herkent opgeslagen producten opnieuw bij een update |
| `social.js` | Ghost Poster-backend: instellingen (`data/social/settings.json`), berichten, X/Telegram, nieuws, alle API-routes onder `/api/social/…`, **eenmalige migraties** (`autoOn1` … `autoOn7`) |
| `tgbot.js` | De Telegram-bot **@ghostdeals_nl_bot** (long polling): commando's, alarmen, quiz, peilingen, FAQ, anti-spam, AI-chat, X-concepten, voorraad, meldingen, uitnodigingswedstrijd, back-up, waakhond. Gegevens in `data/social/bot-data.json` |
| `news.js` | Peptide-nieuws uit Google News/Bing RSS, filter tegen reclame/slechte bronnen, vertaling, opmaak |
| `ai.js` | Google Gemini (gratis sleutel), met terugval naar andere modellen en "niet nadenken" voor snelheid |
| `card.js` | Plaatjes (1080×1080 en story 1080×1920) met resvg-wasm, Montserrat en de echte vial-foto's van de shop |
| `peptide-info.js`, `peptide-quiz.js` | Uitleg per peptide (geen doseringsadvies) en quizvragen |
| `public/poster.html`, `public/dashboard.html` | Pagina's (alles in één bestand, Nederlands) |
| `scripts/termux-setup.sh` | Maakt `ghost-update` enz. en het Termux:Boot-script |
| `branding/` | Profielfoto's, X-header, X-plaatjes (gemaakt met resvg) |

## Wat de bot nu doet (alles staat aan)
- **Groep, dagelijks:** 09:00 nieuws met AI-uitleg per bericht (vastgepind), 11:00 voorraadoverzicht, 14:00 weetje met plaatje, 19:00 deal met plaatje.
- **Wekelijks:** maandag 12:00 peptide van de week (winnaar van de peiling), donderdag 19:30 peiling, woensdag en zondag 20:00 quiz (`/top`), zondag 10:00 AI-weekoverzicht, zondag 18:00 tussenstand van de uitnodigingswedstrijd; 1e van de maand de winnaars.
- **Meteen:** nieuw product, weer op voorraad, acties van de website (SITE_PROMO), prijsdalingen; FAQ-antwoorden; AI-chat (privé, @noemen, `/vraag`); anti-spam, flood, verboden woorden, beheerderscommando's. De knop "ik ben geen bot" staat **uit** (bewust).
- **Voor mij (privé):** X- en WhatsApp-concepten met plaatje en story (ook in Poster → 📤 Delen), 21:00 overzicht, concurrentie-alarm, "wat leden willen", waakhond, 03:30 back-up.
- **Commando's voor leden:** `/deals`, `/prijs`, `/peptides`, `/info`, `/reken`, `/coa`, `/alarm`, `/voorraad`, `/mijnalarmen`, `/korting`, `/regels`, `/top`, `/uitnodigen`, `/vraag`, `/help`.
- **Prijzen:** alleen van **nlpeptideshop.nl**. De bot noemt nooit andere shops en geeft **nooit doserings- of medisch advies** (research use only).
- **Uitnodigingswedstrijd:** 🥇 gratis vial naar keuze t.w.v. max. €55 bij de volgende bestelling, 🥈 15%, 🥉 10% korting, minimaal 3 nieuwe leden.

## Bewuste keuzes
- **Geen X-API-sleutels**: posten op X gaat via kant-en-klare berichten + knop (intent) en het Android-deelmenu.
- **Geen WhatsApp-bot** (risico op blokkade); alleen deelknoppen.
- Blijft voorlopig op de telefoon (geen cloudserver); `GOOGLE.md`/`ORACLE.md` en de back-upknop zijn er voor later.

## Werkwijze die goed werkte
- Nieuwe instellingen: standaard in `DEFAULTS` (social.js), opschonen in de `/settings`-route, en als een bestaande instelling moet veranderen een nieuwe eenmalige migratie (`autoOn8`, …).
- Testen zonder echte Telegram/Gemini: `global.fetch` nabootsen in een testmap in de scratchpad; plaatjes bekijken met Playwright-screenshots.
- Na elke wijziging: committen, pushen naar beide branches, en mij vertellen dat ik `ghost-update` moet typen.

## Ideeën die nog openstaan
1. **QR-flyer (A6, printklaar)** voor in de pakketten, met QR naar `t.me/peptidepraat` en de wedstrijd.
2. **Websitescan van nlpeptideshop.nl** met de eigen crawler (`/?scan=nlpeptideshop.nl`) en een lijst met verbeterpunten.
3. Eventueel: Engelse bot voor de US-prijsvolger, winactie (giveaway), Instagram-carrousel.

Vraag me eerst wat ik vandaag wil bouwen.
