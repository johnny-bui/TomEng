(() => {
  'use strict';
  const prepositions = new Set(['about','at','for','from','in','into','of','on','over','to','under','with']);
  const words = text => String(text || '').match(/[A-Za-z]+(?:'[A-Za-z]+)?/g) || [];
  function entryForPhrase(phrase) {
    const focus = String(phrase?.focus || '').trim();
    const sentence = String(phrase?.en || '').trim();
    if (!focus || !sentence) return null;
    const sentenceWords = words(sentence);
    const focusWords = words(focus);
    let expression = focus;
    if (focusWords.length === 1) {
      const key = focusWords[0].toLowerCase();
      const index = sentenceWords.findIndex(word => word.toLowerCase() === key || (key.length >= 5 && word.toLowerCase().startsWith(key.slice(0, 5))));
      if (index >= 0) {
        expression = sentenceWords[index];
        const next = sentenceWords[index + 1]?.toLowerCase();
        if (prepositions.has(next)) expression += ' ' + next;
      }
    } else if (focusWords.length > 1) {
      const lower = focusWords.map(word => word.toLowerCase());
      const index = sentenceWords.findIndex((_, start) => lower.every((word, offset) => sentenceWords[start + offset]?.toLowerCase() === word));
      if (index >= 0) {
        expression = sentenceWords.slice(index, index + lower.length).join(' ');
        const next = sentenceWords[index + lower.length]?.toLowerCase();
        if (prepositions.has(next)) expression += ' ' + next;
      }
    }
    return { id: phrase.id, expression, example: sentence, meaning: String(phrase.vi || '').trim() };
  }
  function collect(phrases, ids) {
    const byId = new Map(phrases.map(phrase => [phrase.id, phrase]));
    const entries = new Map();
    for (const id of new Set(ids)) {
      const phrase = byId.get(id);
      if (!phrase) continue;
      const entry = entryForPhrase(phrase);
      if (!entry) continue;
      const key = entry.expression.toLowerCase();
      if (!entries.has(key)) entries.set(key, { ...entry, phraseIds: [id] });
      else entries.get(key).phraseIds.push(id);
    }
    return [...entries.values()];
  }
  window.TOMENG_VOCABULARY = { entryForPhrase, collect };
})();
