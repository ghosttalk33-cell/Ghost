# Notes for Claude (read first)

The user writes in Dutch (Belgian keyboard, many typos). Reply in Dutch, short and step by step: they work on an Android phone in Termux.

## The phone setup (do not break this again)
Two separate folders, each on its own branch. Never switch `~/Ghost` to another branch.

| Folder | Branch | What runs | Commands |
|---|---|---|---|
| `~/Ghost` | `claude/wat-kan-je-nog-maken-2vgrv8` | Ghost server + **Ghost Deals** bot (`tgbot.js`, @ghostdeals_nl_bot) | `ghost-start`, `ghost-stop`, `ghost-update`, `ghost-log` |
| `~/Wholesale` | `claude/nlpeptideshop-promo-video-w7vqj1` | **Wholesale Boxes 99%** bot (`wholesale-bot/bot.js`, @Wholesalekillerbot) | `wholesale-start`, `wholesale-stop`, `wholesale-update`, `wholesale-log` |

- To update the Wholesale bot, tell the user to type `wholesale-update`. To update Ghost: `ghost-update`.
- Never again give a `git checkout -B ... FETCH_HEAD` one-liner for `~/Ghost`: that once replaced Ghost with the wholesale branch and silenced Ghost Deals.
- Never run `scripts/termux-start.sh` from `~/Wholesale`: it also starts a server on port 3000, which Ghost uses.
- Wholesale bot secrets and data live only on the phone: `~/Wholesale/wholesale-bot/.env` and `~/Wholesale/wholesale-bot/data/` (gitignored). Log: `~/wholesale-bot.log`.
- Boot: Termux:Boot scripts `~/.termux/boot/ghost` and `~/.termux/boot/wholesale`.
- Setup script for the wholesale commands: `scripts/wholesale-setup.sh`.

## Other preferences
- No paid APIs. Free/local tools only (e.g. Kokoro TTS for voice-overs).
- Peptide content: no health claims, always "For research use only".
- Never put tokens or the user's email in git or chat output.
