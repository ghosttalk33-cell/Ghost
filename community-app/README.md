# PeptidePraat App

Eigen chat-app voor peptidepraat.nl, als WordPress-plugin. De app komt op **https://peptidepraat.nl/app/** en leden zetten hem op hun beginscherm.

## Installeren

1. Download `peptidepraat-app.zip` (niet uitpakken).
2. WordPress: **Plugins → Nieuwe plugin → Plugin uploaden** → kies de zip → **Nu installeren** → **Activeren**.
3. Open https://peptidepraat.nl/app/ en log in met je WordPress-beheerdersaccount. Jij bent dan de baas.
4. **Ik** → zet je naam en profielfoto. **Beheer** → kopieer de uitnodigingslink.

Had je versie 1.0.0 (Peptide Community Brabant) al geïnstalleerd? Verwijder die plugin eerst; berichten en leden blijven bewaard.

Bijwerken: upload de nieuwe zip op dezelfde manier en kies "Huidige vervangen". Berichten blijven bewaard.

## Wie mag wat

| | Baas (WordPress-beheerder) | Moderator | Lid |
|---|---|---|---|
| Plaatsen in Mededelingen | ✅ | ✅ | |
| Meepraten in groepen, foto's, PDF, spraak, polls | ✅ | ✅ | ✅ |
| Video, inplannen, versturen zonder melding, vastzetten | ✅ | ✅ | |
| Leden toelaten, stilzetten, verbannen, berichten wissen | ✅ | ✅ | |
| Groepen maken, moderators kiezen, instellingen | ✅ | | |

Privéberichten kan niemand meelezen, ook de baas niet. Alleen een bericht dat een lid zelf meldt, verschijnt bij Beheer.

## Links op de website

De plugin zet zelf "App" in het hoofdmenu, een blok op /community/ en een stukje over de app op /privacy/ en /privacybeleid/. Het thema wordt niet aangepast. Uitzetten kan in de app: **Beheer → Instellingen**.

## Techniek

PHP 7.4+ en WordPress 6.0+, zonder externe diensten. Eigen tabellen (`wp_pcb_*`), bestanden in `uploads/community/`. Nieuwe berichten worden elke 2,5 seconde opgehaald zolang een chat open is.

Zip opnieuw maken: `cd community-app && rm -f peptidepraat-app.zip && zip -rX peptidepraat-app.zip peptidepraat-app`
