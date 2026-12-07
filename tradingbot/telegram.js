// Telegram: meldingen sturen en commando's ontvangen (long polling, geen open poort nodig).
// Gebruik een APARTE bot (via @BotFather): twee programma's kunnen niet tegelijk dezelfde bot pollen.
'use strict';

class Telegram {
  constructor(token, chatId) {
    this.token = token;
    this.chatId = String(chatId || '');
    this.offset = 0;
    this.enabled = Boolean(token && chatId);
  }

  async api(method, params, timeoutMs = 20000) {
    const res = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params || {}),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const j = await res.json();
    if (!j.ok) throw new Error(`Telegram ${method}: ${j.description}`);
    return j.result;
  }

  async send(text) {
    if (!this.enabled) { console.log('[telegram uit]', text.replace(/<[^>]+>/g, '')); return; }
    try {
      await this.api('sendMessage', { chat_id: this.chatId, text, parse_mode: 'HTML', disable_web_page_preview: true });
    } catch (err) {
      console.error('Telegram-bericht mislukt:', err.message);
    }
  }

  // Luistert naar commando's; alleen berichten uit jouw eigen chat worden uitgevoerd.
  async listen(onCommand) {
    if (!this.enabled) return;
    for (;;) {
      try {
        const updates = await this.api('getUpdates', { offset: this.offset, timeout: 25, allowed_updates: ['message'] }, 35000);
        for (const u of updates) {
          this.offset = u.update_id + 1;
          const m = u.message;
          if (!m || !m.text || String(m.chat.id) !== this.chatId) continue;
          const [cmd, ...args] = m.text.trim().split(/\s+/);
          try {
            await onCommand(cmd.toLowerCase().replace(/@.*$/, ''), args);
          } catch (err) {
            await this.send(`⚠️ ${escapeHtml(err.message)}`);
          }
        }
      } catch (err) {
        console.error('Telegram polling:', err.message);
        await new Promise((r) => setTimeout(r, 5000));
      }
    }
  }
}

const escapeHtml = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

module.exports = { Telegram, escapeHtml };
