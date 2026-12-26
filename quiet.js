// Stille modus: automatische berichten (planning, deals, acties, quiz, nieuws…) gaan NIET naar groepen of kanalen.
// Alleen wat in een geplande taak gebeurt is "automatisch"; antwoorden op leden en handmatige posts blijven werken.
// Aanzetten van automatische groepsberichten: /automatisch aan (bot.autoGroup = true).
const { AsyncLocalStorage } = require('async_hooks');
const als = new AsyncLocalStorage();
module.exports = {
  auto: fn => als.run({ auto: true }, fn),
  isAuto: () => !!(als.getStore() || {}).auto,
};
