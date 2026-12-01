#!/data/data/com.termux/files/usr/bin/bash
# Ghost op je Android-telefoon automatisch laten starten (met de app Termux:Boot).
# Gebruik (in Termux):  cd ~/Ghost && git pull && bash scripts/termux-setup.sh
#
# Maakt:
#   ~/.termux/boot/ghost   start Ghost vanzelf als je telefoon aangaat
#   ghost-start            Ghost op de achtergrond starten (als hij nog niet draait)
#   ghost-update           nieuwste versie ophalen en Ghost herstarten
#   ghost-stop             Ghost stoppen
#   ghost-log              meekijken wat Ghost doet (stoppen met CTRL + C)
set -e

GHOST="$HOME/Ghost"
BIN="${PREFIX:-/data/data/com.termux/files/usr}/bin"
LOG="$HOME/ghost.log"

[ -d "$GHOST" ] || { echo "✖ Map $GHOST niet gevonden."; exit 1; }

# Het script dat Ghost laat draaien en opnieuw start als hij stopt.
cat > "$HOME/.ghost-run.sh" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
cd "$GHOST"
while true; do
  echo "--- Ghost start: \$(date '+%d-%m %H:%M') ---" >> "$LOG"
  node server.js >> "$LOG" 2>&1
  echo "--- Ghost gestopt, herstart over 5 sec ---" >> "$LOG"
  sleep 5
done
EOF
chmod +x "$HOME/.ghost-run.sh"

cat > "$BIN/ghost-start" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock 2> /dev/null || true
if pgrep -f .ghost-run.sh > /dev/null; then echo "👻 Ghost draait al."; exit 0; fi
# Een Ghost die nog los draait (bijv. handmatig gestart) eerst stoppen.
pkill -f "node server.js" 2> /dev/null || true
# Logboek niet te groot laten worden
[ -f "$LOG" ] && [ \$(wc -c < "$LOG") -gt 2000000 ] && tail -c 500000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
nohup "$HOME/.ghost-run.sh" > /dev/null 2>&1 &
sleep 2
echo "👻 Ghost draait op de achtergrond."
echo "   Poster:      http://localhost:3000/poster.html"
echo "   Meekijken:   ghost-log"
EOF

cat > "$BIN/ghost-stop" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
pkill -f .ghost-run.sh 2> /dev/null || true
pkill -f "node server.js" 2> /dev/null || true
echo "⏹  Ghost is gestopt."
EOF

cat > "$BIN/ghost-update" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
cd "$GHOST" && git pull && (npm install --no-audit --no-fund --omit=dev > /dev/null 2>&1 || true)
command -v ffmpeg > /dev/null || (yes | pkg install -y ffmpeg > /dev/null 2>&1 || true)
ghost-stop
ghost-start
EOF

cat > "$BIN/ghost-log" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
echo "👀 Meekijken met Ghost (stoppen met CTRL + C, Ghost blijft gewoon draaien)"
tail -n 30 -f "$LOG"
EOF
chmod +x "$BIN/ghost-start" "$BIN/ghost-stop" "$BIN/ghost-update" "$BIN/ghost-log"

# Termux:Boot: start Ghost als de telefoon aangaat (na 20 sec, zodat internet er is).
mkdir -p "$HOME/.termux/boot"
cat > "$HOME/.termux/boot/ghost" <<EOF
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock
sleep 20
ghost-start
EOF
chmod +x "$HOME/.termux/boot/ghost"

echo
echo "✅ Klaar! Ghost start vanaf nu vanzelf als je telefoon aangaat."
echo
echo "   ghost-update   nieuwste versie + herstarten"
echo "   ghost-log      meekijken wat Ghost doet"
echo "   ghost-stop     stoppen"
echo "   ghost-start    weer starten"
echo
ghost-start
