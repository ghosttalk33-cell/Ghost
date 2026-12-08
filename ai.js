// Ghost: AI-antwoorden voor de Telegram-bot via Google Gemini (gratis sleutel via aistudio.google.com).
// De bot krijgt de actuele prijzen, de peptide-uitleg en de FAQ mee, met vaste regels:
// alleen de eigen shop noemen, geen doserings- of medisch advies, kort en in de taal van de vraag.

// Op volgorde: bij drukte of een daglimiet op het ene model gaat de bot vanzelf naar het volgende.
const MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-flash-lite-latest', 'gemini-2.5-flash-lite', 'gemini-2.0-flash', 'gemini-2.0-flash-lite'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Tijdelijk: drukte bij Google, storing, of de limiet van dít model (dan kan een ander model nog wel).
const temporary = e => [429, 500, 502, 503, 504].includes(e.status) || e.name === 'TimeoutError' || e.name === 'AbortError' ||
  /high demand|overloaded|unavailable|try again|quota|rate|timeout|aborted|fetch failed/i.test(e.message || '');
// Niet laten "nadenken" (thinking): dat maakt antwoorden traag en is voor een chatbot niet nodig.
const thinkingOff = model => /gemini-3|latest/.test(model) ? { thinkingConfig: { thinkingLevel: 'minimal' } } : /2\.5/.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {};
const noModel = e => e.status === 404 || (e.status === 400 && /model/i.test(e.message || ''));

module.exports = function createAI({ getKey, getModel }) {
  let working = ''; // model dat werkt (na de eerste geslaagde vraag)

  const noThink = new Set(); // modellen die de instelling voor "niet nadenken" niet kennen
  async function call(model, body) {
    const b = noThink.has(model) ? body : { ...body, generationConfig: { ...body.generationConfig, ...thinkingOff(model) } };
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': getKey() }, body: JSON.stringify(b), signal: AbortSignal.timeout(25000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (j.error && j.error.message) || `HTTP ${r.status}`;
      const e = new Error(msg); e.status = r.status; throw e;
    }
    return j;
  }

  // system: de instructies + kennis. history: [{ role: 'user'|'model', text }]. Geeft de tekst van het antwoord.
  // opts: { maxTokens, temperature } voor langere of creatievere teksten (bijv. de weekplanning).
  async function ask(system, history, opts = {}) {
    if (!getKey()) throw new Error('Er is nog geen Gemini-sleutel ingevuld.');
    const body = {
      system_instruction: { parts: [{ text: system }] },
      contents: history.map(h => ({ role: h.role, parts: [{ text: h.text }] })),
      generationConfig: { temperature: opts.temperature ?? 0.4, maxOutputTokens: opts.maxTokens || 700 },
    };
    const list = [...new Set([getModel && getModel(), working, ...MODELS].filter(Boolean))];
    let last;
    const started = Date.now();
    for (const model of list) {
      for (let attempt = 0; attempt < 2; attempt++) {
      if (Date.now() - started > 75e3) break; // niet langer dan ruim een minuut laten wachten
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
        // Kent dit model de "niet nadenken"-instelling niet? Dan zonder opnieuw.
        if (e.status === 400 && /thinking/i.test(e.message || '') && !noThink.has(model)) { noThink.add(model); attempt--; continue; }
        if (noModel(e)) break;                                   // dit model bestaat niet: volgende model
        if (!temporary(e)) throw friendly(e);                     // bijv. verkeerde sleutel: stoppen
        if (attempt === 0 && !/quota|limit|timeout|aborted/i.test(e.message) && e.name !== 'TimeoutError') { await sleep(1500); continue; } // drukte: even wachten en nog eens
        break;                                                    // volgende model proberen
      }
      }
    }
    throw friendly(last || new Error('Geen antwoord'));
  }
  function friendly(last) {
    if (last && temporary(last) && /quota|limit/i.test(last.message)) return new Error('De gratis daglimiet van Gemini is bereikt. Morgen gaat het weer.');
    if (last && temporary(last)) return new Error('Google Gemini is nu erg druk of traag. Probeer het over een paar minuten opnieuw.');
    if (last && (last.status === 400 || last.status === 403) && /key|API_KEY|permission/i.test(last.message)) return new Error('De Gemini-sleutel klopt niet.');
    return last;
  }

  return { ask, model: () => working };
};
