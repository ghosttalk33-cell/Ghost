#!/usr/bin/env bash
# Trading bot installeren en starten, in één keer. Werkt op een Android-telefoon (Termux) en op een Linux-server.
# Gebruik:  curl -fsSL https://raw.githubusercontent.com/ghosttalk33-cell/Ghost/ccr-478edd1f-vn0vxf/tradingbot/setup.sh | bash
set -euo pipefail

REPO="https://github.com/ghosttalk33-cell/Ghost.git"
BRANCH="ccr-478edd1f-vn0vxf"
DIR="$HOME/tradingbot"
ask() { local v; read -r -p "$1" v < /dev/tty; printf '%s' "$v"; }

echo
echo "🤖  Trading bot installeren"
echo "──────────────────────────"

# 1. Benodigde programma's
TERMUX=0; [ -n "${PREFIX:-}" ] && [ -d /data/data/com.termux ] && TERMUX=1
need=""
command -v git  >/dev/null || need="$need git"
command -v node >/dev/null || need="$need node"
command -v curl >/dev/null || need="$need curl"
if [ -n "$need" ]; then
  echo "Programma's installeren:$need"
  if [ $TERMUX = 1 ]; then pkg install -y ${need/node/nodejs}
  else sudo apt-get update -qq && sudo apt-get install -y ${need/node/nodejs}; fi
fi

# Node.js 18 of nieuwer is nodig (oudere servers hebben soms een te oude versie).
if [ $TERMUX = 0 ] && [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 18 ]; then
  echo "Nieuwere Node.js installeren..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo bash - && sudo apt-get install -y nodejs
fi

# 2. Code ophalen
if [ -d "$DIR/.git" ]; then
  git -C "$DIR" fetch -q origin "$BRANCH" && git -C "$DIR" checkout -q -B "$BRANCH" FETCH_HEAD
else
  git clone -q --depth 1 -b "$BRANCH" "$REPO" "$DIR"
fi
ENV="$DIR/tradingbot/.env"

# 3. Telegram-token
echo
echo "STAP 1 — Plak de code die je van @BotFather kreeg"
echo "         (ziet eruit als 1234567890:AAH...) en druk op Enter."
while true; do
  TOKEN=$(ask "Code: " | tr -d '[:space:]')
  ME=$(curl -s "https://api.telegram.org/bot$TOKEN/getMe" || true)
  if echo "$ME" | grep -q '"ok":true'; then
    BOTNAME=$(echo "$ME" | sed -n 's/.*"username":"\([^"]*\)".*/\1/p')
    echo "   ✅ Gevonden: @$BOTNAME"
    break
  fi
  echo "   ✖ Deze code werkt niet. Kopieer hem opnieuw uit het bericht van @BotFather."
done

# 4. Chat-ID automatisch vinden
echo
echo "STAP 2 — Open Telegram, zoek @$BOTNAME, druk op START en stuur: hoi"
echo "         Ik wacht tot je bericht binnen is..."
CHAT=""
for i in $(seq 1 60); do
  UPD=$(curl -s "https://api.telegram.org/bot$TOKEN/getUpdates" || true)
  CHAT=$(echo "$UPD" | grep -o '"chat":{"id":-\{0,1\}[0-9]*' | tail -1 | grep -o -- '-\{0,1\}[0-9]*$' || true)
  [ -n "$CHAT" ] && break
  sleep 3
done
if [ -z "$CHAT" ]; then
  echo "   ✖ Geen bericht ontvangen. Start dit script opnieuw en stuur je bot 'hoi'."; exit 1
fi
echo "   ✅ Bericht ontvangen."

# 5. Instellingen opslaan (bestaande instellingen blijven, alleen Telegram wordt ingevuld)
[ -f "$ENV" ] || cp "$DIR/tradingbot/.env.example" "$ENV"
sed -i "s|^TELEGRAM_TOKEN=.*|TELEGRAM_TOKEN=$TOKEN|; s|^TELEGRAM_CHAT_ID=.*|TELEGRAM_CHAT_ID=$CHAT|" "$ENV"
chmod 600 "$ENV"

# 6. Starten, en opnieuw starten als hij stopt
RUN="$HOME/.tradingbot-run.sh"
cat > "$RUN" <<EOF
#!/usr/bin/env bash
cd "$DIR"
while true; do node tradingbot/bot.js; echo "Bot gestopt, herstart over 10 seconden..."; sleep 10; done
EOF
chmod +x "$RUN"
pkill -f tradingbot-run.sh 2>/dev/null || true
pkill -f "tradingbot/bot.js" 2>/dev/null || true
nohup "$RUN" > "$HOME/tradingbot.log" 2>&1 &

# Automatisch starten na herstart
if [ $TERMUX = 1 ]; then
  mkdir -p "$HOME/.termux/boot"
  printf '#!/data/data/com.termux/files/usr/bin/bash\ntermux-wake-lock\nnohup %s > %s 2>&1 &\n' "$RUN" "$HOME/tradingbot.log" > "$HOME/.termux/boot/tradingbot"
  chmod +x "$HOME/.termux/boot/tradingbot"
  command -v termux-wake-lock >/dev/null && termux-wake-lock || true
else
  ( crontab -l 2>/dev/null | grep -v tradingbot-run.sh; echo "@reboot nohup $RUN > $HOME/tradingbot.log 2>&1 &" ) | crontab - 2>/dev/null || true
fi

echo
echo "🎉 Klaar! Je bot draait (met nepgeld) en stuurt je nu een bericht in Telegram."
echo "   Stuur /status naar @$BOTNAME om te kijken hoe het gaat."
echo
echo "   Stoppen:          pkill -f tradingbot"
echo "   Meekijken:        tail -f ~/tradingbot.log"
echo "   Opnieuw starten:  bash ~/.tradingbot-run.sh &"
