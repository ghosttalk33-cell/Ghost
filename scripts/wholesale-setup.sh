#!/data/data/com.termux/files/usr/bin/bash
# Wholesale Boxes 99% bot in its own folder (~/Wholesale), next to Ghost (~/Ghost).
# Run once in Termux:  bash ~/Wholesale/scripts/wholesale-setup.sh
#
# Makes:
#   wholesale-start    start the bot in the background (restarts itself if it stops)
#   wholesale-stop     stop the bot
#   wholesale-update   fetch the newest version and restart
#   wholesale-log      watch the log (stop watching with CTRL + C)
#   ~/.termux/boot/wholesale   starts the bot when the phone boots (Termux:Boot)
set -e
WB="$HOME/Wholesale"
BRANCH="claude/nlpeptideshop-promo-video-w7vqj1"
BIN="${PREFIX:-/data/data/com.termux/files/usr}/bin"
LOG="$HOME/wholesale-bot.log"
[ -f "$WB/wholesale-bot/bot.js" ] || { echo "✖ $WB/wholesale-bot/bot.js not found."; exit 1; }

cat > "$HOME/.wholesale-run.sh" <<EOS
#!/data/data/com.termux/files/usr/bin/bash
cd "$WB/wholesale-bot"
while true; do
  echo "--- Wholesale-bot start: \$(date '+%d-%m %H:%M') ---" >> "$LOG"
  node "$WB/wholesale-bot/bot.js" >> "$LOG" 2>&1
  echo "--- Wholesale-bot gestopt, herstart over 5 sec ---" >> "$LOG"
  sleep 5
done
EOS
chmod +x "$HOME/.wholesale-run.sh"

cat > "$BIN/wholesale-start" <<EOS
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock 2> /dev/null || true
if pgrep -f .wholesale-run.sh > /dev/null; then echo "📦 Wholesale-bot draait al."; exit 0; fi
pkill -f "wholesale-bot/bot.js" 2> /dev/null || true
[ -f "$LOG" ] && [ \$(wc -c < "$LOG") -gt 2000000 ] && tail -c 500000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
nohup "$HOME/.wholesale-run.sh" > /dev/null 2>&1 &
sleep 2
echo "📦 Wholesale-bot draait op de achtergrond. Meekijken: wholesale-log"
EOS

cat > "$BIN/wholesale-stop" <<EOS
#!/data/data/com.termux/files/usr/bin/bash
pkill -f .wholesale-run.sh 2> /dev/null || true
pkill -f "wholesale-bot/bot.js" 2> /dev/null || true
echo "⏹  Wholesale-bot is gestopt."
EOS

cat > "$BIN/wholesale-update" <<EOS
#!/data/data/com.termux/files/usr/bin/bash
cd "$WB" && git fetch origin $BRANCH && git reset -q --hard FETCH_HEAD && echo "✅ Bijgewerkt"
wholesale-stop
wholesale-start
EOS

cat > "$BIN/wholesale-log" <<EOS
#!/data/data/com.termux/files/usr/bin/bash
echo "👀 Meekijken (stoppen met CTRL + C, de bot blijft draaien)"
tail -n 30 -f "$LOG"
EOS
chmod +x "$BIN/wholesale-start" "$BIN/wholesale-stop" "$BIN/wholesale-update" "$BIN/wholesale-log"

mkdir -p "$HOME/.termux/boot"
cat > "$HOME/.termux/boot/wholesale" <<EOS
#!/data/data/com.termux/files/usr/bin/bash
sleep 25
wholesale-start
EOS
chmod +x "$HOME/.termux/boot/wholesale"
echo "✅ Klaar: wholesale-start, wholesale-stop, wholesale-update, wholesale-log"
