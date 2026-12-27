# 👻 Ghost Crawler

Een volledige websitescan die op je computer of telefoon draait. Je vult een website in en krijgt:

- een **score van 0 tot 100**, plus deelscores voor SEO, snelheid, techniek, toegankelijkheid, inhoud en beveiliging
- **SEO**: titels, omschrijvingen, koppen, dubbele inhoud, canonical, noindex, Open Graph, gestructureerde data, URL-structuur, sitemapcontrole en soft-404
- **snelheid**: reactietijd van de server, laadtijd, zware afbeeldingen, scripts die het laden blokkeren, compressie, met concrete tips
- **kapotte links en afbeeldingen**: intern en extern
- **beveiliging**: HTTPS, SSL-certificaat met vervaldatum, www-/https-doorverwijzing, beveiligingsheaders, veilige cookies en gelekte bestanden (.env, .git, back-ups, debug.log, phpinfo, WordPress-gebruikers)
- **privacy (AVG)**: trackers zonder cookiebanner, privacyverklaring en algemene voorwaarden (bij webshops)
- **toegankelijkheid**: alt-teksten, links en knoppen zonder tekst, formuliervelden zonder label, kopvolgorde en taal
- **inhoud**: leesbaarheid (Flesch-Douma), meest gebruikte woorden, contactgegevens en social-media-profielen
- **technologie**: CMS, plugins, analytics en betaalmodules
- **slim overslaan** van winkelwagen-, afreken- en inlogpagina's
- **zoeken op woorden** over de hele site
- **geschiedenis**: elke scan wordt bewaard, zodat je kunt vergelijken (▲ +6)
- **export**: PDF-rapport, CSV (Excel), JSON, sitemap.xml en contactgegevens

De scan loopt op de server, dus hij gaat door als je tussendoor van app wisselt of de pagina herlaadt.

<img src="screenshot.png" width="320" alt="screenshot">

## 💰 Prijsvolger (🇳🇱 Nederland en 🇺🇸 USA)

Twee versies van de prijsvolger voor peptidewebshops:

| | Adres | Taal | Valuta | Zoekt shops in |
|---|---|---|---|---|
| 🇳🇱 | http://localhost:3000/prijzen.html | Nederlands | EUR | Nederland, België en Europa |
| 🇺🇸 | http://localhost:3000/prices.html | English | USD | USA ([installatiegids in het Engels](INSTALL-US.md)) |

- **🔎 Shops zoeken**: zoekt via zoekmachines alle peptideshops in het land, controleert of elke website echt een peptideshop is en bij het land past, en voegt ze automatisch toe
- **Beste deals**: de goedkoopste prijs per mg per peptide
- **Vergelijken**: per peptide en dosering, met prijs per mg (kits en blends meegerekend), COA-status, zuiverheid, prijsverloop en shopinfo (betaalmethodes, gratis verzending, land van verzending)
- **COA-check**: certificaat, lab, zuiverheid, Janoshik-verificatie, plus een COA-score per shop
- **Prijsalarm**: een melding als een peptide onder jouw prijs per mg of prijs komt
- **Wijzigingen**: prijsdalingen, prijsstijgingen, nieuwe producten en producten die weer op voorraad zijn
- **Automatisch** prijzen bijwerken en opnieuw naar nieuwe shops zoeken
- export naar **CSV**

## 📣 Ghost Poster (X, Telegram, Facebook en Instagram)

Op **http://localhost:3000/poster.html** plaats je berichten op **X (Twitter)**, **Telegram**, **Facebook** en **Instagram**:

- **🚀 met één tik plaatsen**: elk kant-en-klaar bericht van de bot komt in Telegram met knoppen 𝕏 X · 📘 Facebook · 📸 Instagram · 🎬 Reel · 📱 Story. De bot plaatst het met plaatje en stuurt je de links
- **🤖 automatisch plaatsen**: `/autopost aan` (of 🤖 Automatisch in de Poster), dan gaan de berichten meteen online
- **🗓️ AI-weekplanning**: elke zondag schrijft de AI posts voor de komende week. Jij keurt ze goed met ✅, gooit ze weg met 🗑️, vraagt een nieuwe versie met 🔄, of antwoordt met je eigen tekst. Alleen goedgekeurde posts gaan op het geplande tijdstip online. Ook `/planning` en `/planning nieuw`
- **✅ binnen de regels**: Facebook, Instagram, TikTok en YouTube staan geen reclame of verkoop van peptides toe. Daar gaan alleen informatieve berichten heen: zonder prijzen, deals, productfoto's of shoplinks. Berichten over prijzen of producten gaan alleen naar X en Telegram. Video's krijgen een label of ze geschikt zijn voor TikTok en YouTube
- **📘 Facebook + 📸 Instagram koppelen**: Poster → 🔗 Koppelen (stap voor stap uitgelegd). Je hebt een zakelijk Instagram-account nodig dat aan een Facebook-pagina gekoppeld is
- **TikTok en YouTube**: automatisch plaatsen kan nog niet, want die laten apps pas openbaar plaatsen na een keuring. De bot stuurt je de video's om ze zelf te plaatsen

- **één bericht naar beide** tegelijk, met een foto
- **inplannen** op een datum en tijd
- **tekenteller voor X** (280 tekens, links tellen als 23), plus een eigen kortere tekst voor X
- **X Premium**: wordt vanzelf herkend, dan kun je lange berichten tot 25.000 tekens plaatsen
- **deals uit de prijsvolger** als kant-en-klaar bericht: top-deals per mg, goedkoopste per peptide, prijsdalingen
- **korte video's (10 sec, 9:16)** van elk kant-en-klaar bericht, voor TikTok, Instagram Reels en YouTube Shorts: het plaatje zoomt langzaam in en eindigt met "Join de groep". De bot stuurt ze je privé en ze staan in 📤 Delen (heeft ffmpeg nodig; Ghost installeert dat zelf in Termux)
- **dagelijks peptide-nieuws**: nieuwe studies, goedkeuringen en ontwikkelingen (retatrutide, tirzepatide, GLP-1, BPC-157 …) uit Google News en Bing News, met Nederlandse koppen, elke dag op jouw tijdstip in je Telegram-groep
- **📲 X-knop**: opent elk bericht met één tik in de X-app, ook zonder API-sleutels
- **automatisch**: elke dag de top-deals op een vast tijdstip, en meteen een bericht bij een grote prijsdaling
- **onder elk bericht**: een wisselende link (elke keer de volgende, bijv. nlpeptideshop.nl → peptidepraat.nl → itidelabs.com), vaste hashtags en automatische hashtags bij het onderwerp (#retatrutide, #BPC157 …)
- **🤖 bot in je Telegram-groep** (alles staat standaard aan):
  - `/deals`, `/prijs bpc`, `/peptides`: prijzen, alleen van de shop die jij kiest (standaard nlpeptideshop.nl)
  - `/info bpc`: uitleg over 23 peptides · `/reken 10mg 2ml 250mcg`: rekenhulp · `/coa bpc`: labrapport
  - `/alarm bpc 8` en `/voorraad reta`: privébericht als de prijs zakt of het weer op voorraad is
  - `/korting` en `/regels`
  - nieuwe leden: knop "✅ Ik ben geen bot", welkomstbericht, meldingen opruimen
  - anti-spam: links naar andere shops en groepen en scam-berichten worden verwijderd, met waarschuwingen en dempen
  - flood-bescherming (te veel berichten achter elkaar → even gedempt) en verboden woorden
  - beheerderscommando's als antwoord op een bericht: `/warn`, `/mute 30m`, `/unmute`, `/kick`, `/ban`, `/unban`, `/del` (`/adminhelp`)
  - commando's in het menu van Telegram, een beschrijving in het profiel van de bot en een vastgepind helpbericht
  - 🤖 AI-chat (Google Gemini, gratis sleutel): leden stellen vragen in gewone taal, privé of in de groep door de bot te noemen of `/vraag …`; de bot kent de prijzen, de uitleg en de FAQ, noemt alleen de eigen shop en geeft nooit doserings- of medisch advies
  - 💡 nieuws met uitleg: bij elk nieuwsbericht één zin van de AI over wat het betekent
  - 🧠 weekoverzicht: elke zondag het peptide-nieuws van de week in 5 punten (AI)
  - 📱 stories (9:16) bij elk kant-en-klaar bericht, en de groepslink onder elk X-bericht
  - 🌐 websitebanner (knop naar de Telegram-groep met ledenaantal), te kopiëren in de Poster
  - 🎟️ uitnodigingswedstrijd: `/uitnodigen` geeft elk lid een eigen link, de bot telt bevestigde nieuwe leden, zondag de tussenstand, op de 1e de winnaar
  - 🆕 nieuwe producten, 🎉 weer op voorraad en 🏷️ acties van de website automatisch in de groep (met foto)
  - 🐕 waakhond en 💾 elke nacht een back-up naar je privéchat met de bot
  - 🖼️ plaatjes bij de deal, het weetje, prijsdalingen en de peptide van de week
  - 📊 wekelijkse peiling (de winnaar wordt de peptide van de week) en 🧠 quiz met ranglijst (`/top`)
  - 💡 automatische antwoorden op veelgestelde vragen (betalen, verzending, levertijd, COA …)
  - 🕵️ concurrentie-alarm en 🛒 "wat leden willen", alleen voor jou (`/concurrentie`, `/wensen`)
  - 📲 X- en WhatsApp-knoppen bij elk kant-en-klaar bericht
  - peptide van de week, het dagelijkse nieuws vastpinnen, en elke dag een overzicht voor jou (`/koppel` en `/stats`)
- **geschiedenis** met links naar je berichten en een knop om opnieuw te proberen

Koppelen gaat op het tabblad **🔗 Koppelen**, met uitleg per stap:
- **X**: 4 sleutels uit [developer.x.com](https://developer.x.com) (gratis, ongeveer 500 berichten per maand). Zet de app op *Read and write*.
- **Telegram**: een bot via [@BotFather](https://t.me/BotFather), die je beheerder maakt van je kanaal.

De sleutels staan alleen op je server in `data/social/` en worden nooit naar de browser gestuurd.

## 💬 Peptide Community Brabant

Eigen chat-app voor peptidepraat.nl (WordPress-plugin): zie **[community-app/README.md](community-app/README.md)**.

## 📊 Dashboard

**http://localhost:3000/dashboard.html**: groei van je groep, vragen aan de bot, spam, meest gevraagde peptides, wat leden willen, quiz-ranglijst en een knop om je shop te scannen.

## ☁️ Online zetten (gratis)

Zie **[GOOGLE.md](GOOGLE.md)** (Google Cloud) of **[ORACLE.md](ORACLE.md)** (Oracle Cloud): stap voor stap op een gratis server, met inloggen (jij ziet alles, je vriend alleen de 🇺🇸 prijzen), automatisch herstarten en optioneel je eigen domein met https.

## Bijwerken

- **Op je telefoon (Termux):** typ `ghost-update`
  (eenmalig instellen, samen met automatisch starten als je telefoon aangaat via de app **Termux:Boot**: `cd ~/Ghost && git pull && bash scripts/termux-setup.sh`)
  Daarna: `ghost-log` = meekijken · `ghost-stop` = stoppen · `ghost-start` = starten
- **Op de server:** `sudo /opt/ghost/deploy/update.sh`

## Op je Android-telefoon (Termux)

1. Installeer **Termux** via F-Droid: https://f-droid.org/packages/com.termux/
2. Plak dit in Termux:
   ```
   yes | pkg upgrade && pkg install -y nodejs git && git clone -b claude/wat-kan-je-nog-maken-2vgrv8 https://github.com/ghosttalk33-cell/Ghost.git && cd Ghost && node server.js
   ```
3. Open in je browser: **http://localhost:3000**

De volgende keer:
```
cd Ghost && git pull && node server.js
```

## Op een computer

Je hebt [Node.js](https://nodejs.org) 18 of nieuwer nodig.

```bash
node server.js
```

Open daarna **http://localhost:3000**.

## Waarom een server en geen los HTML-bestand?

Browsers blokkeren het ophalen van andere websites vanuit een HTML-pagina (CORS). Daarom haalt `server.js` de pagina's op en is `public/index.html` de bediening.

Crawl netjes en alleen sites waarvoor je toestemming hebt.
