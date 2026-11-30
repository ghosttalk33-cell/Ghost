// Ghost: AI-antwoorden voor de Telegram-bot via Google Gemini (gratis sleutel via aistudio.google.com).
// De bot krijgt de actuele prijzen, de peptide-uitleg en de FAQ mee, met vaste regels:
// alleen de eigen shop noemen, geen doserings- of medisch advies, kort en in de taal van de vraag.

const MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash'];

module.exports = function createAI({ getKey, getModel }) {
  let working = ''; // model dat werkt (na de eerste geslaagde vraag)

  async function call(model, body) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': getKey() }, body: JSON.stringify(body), signal: AbortSignal.timeout(45000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (j.error && j.error.message) || `HTTP ${r.status}`;
      const e = new Error(msg); e.status = r.status; throw e;
    }
    return j;
  }

  // system: de instructies + kennis. history: [{ role: 'user'|'model', text }]. Geeft de tekst van het antwoord.
  async function ask(system, history) {
    if (!getKey()) throw new Error('Er is nog geen Gemini-sleutel ingevuld.');
    const body = {
      system_instruction: { parts: [{ text: system }] },
      contents: history.map(h => ({ role: h.role, parts: [{ text: h.text }] })),
      generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
    };
    const list = [...new Set([getModel && getModel(), working, ...MODELS].filter(Boolean))];
    let last;
    for (const model of list) {
      try {
        const j = await call(model, body);
        const c = (j.candidates || [])[0];
        const text = c && c.content && (c.content.parts || []).map(p => p.text || '').join('').trim();
        if (!text) {
          if (c && /SAFETY|BLOCK|PROHIBITED/i.test(c.finishReason || '')) return '';
          throw new Error('Leeg antwoord');
        }
        working = model;
        return text;
      } catch (e) {
        last = e;
        // Model bestaat niet (meer) of is niet beschikbaar: het volgende proberen. Andere fouten: meteen stoppen.
        if (!(e.status === 404 || (e.status === 400 && /model/i.test(e.message)))) break;
      }
    }
    if (last && last.status === 429) throw new Error('De gratis daglimiet van Gemini is bereikt. Morgen gaat het weer.');
    if (last && (last.status === 400 || last.status === 403) && /key|API_KEY|permission/i.test(last.message)) throw new Error('De Gemini-sleutel klopt niet.');
    throw last || new Error('Geen antwoord');
  }

  return { ask, model: () => working };
};
