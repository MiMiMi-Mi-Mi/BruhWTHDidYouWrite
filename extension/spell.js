/* BruhWTHDidYouWrite local spellchecker. All indexes are scoped to one invocation. */
(() => {
  'use strict';
  const alphabet = 'abcdefghijklmnopqrstuvwxyzäöüß';
  const casual = new Set(('bruh lmao rofl haha hehe sheesh gotta gonna wanna kinda sorta dunno legit ' +
    'tho tbh idk lol omg lmfao yall btw ngl imma bro pls yep yeah nah yay keybind keybinds').split(' '));
  const tokens = /[\p{L}\p{M}\p{N}_]+/gu;
  const ignored = /```[\s\S]*?(?:```|$)|`[^`\n]*(?:`|$)|(?:https?:\/\/|www\.|\S+@|[#@/\\])[^\s]+|[\w-]+(?:\.[\w-]+)+/giu;

  function wordsIn(text, protectedWords) {
    const mask = new Uint8Array(text.length);
    for (const m of text.matchAll(ignored)) mask.fill(1, m.index, m.index + m[0].length);
    for (const phrase of protectedWords) {
      if (typeof phrase !== 'string' || !phrase) continue;
      for (let i=text.indexOf(phrase);i>=0;i=text.indexOf(phrase,i+phrase.length)) {
        const boundary = /[\p{L}\p{M}\p{N}_]/u;
        if (!boundary.test(text[i-1] || '') && !boundary.test(text[i+phrase.length] || ''))
          mask.fill(1,i,i+phrase.length);
      }
    }
    const result = [];
    for (const m of text.matchAll(tokens)) {
      const before = m[0], start = m.index, end = start + before.length;
      const word = before.toLowerCase();
      if (mask[start] || !/^[a-zA-ZäöüÄÖÜß][a-zäöüß]{0,23}$/u.test(before)) continue;
      if (/['’\-_]/u.test((text[start-1] || '') + (text[end] || ''))) continue;
      result.push({word, before, start, end});
    }
    return result;
  }

  function index(source) {
    const ranks = new Map();
    for (const line of source.split('\n')) {
      const word = line.trim().toLowerCase();
      if (word && !ranks.has(word)) ranks.set(word, ranks.size + 1);
    }
    return ranks;
  }

  // Bounded Damerau search. Generate the single-edit neighborhood of the
  // misspelling rather than comparing it against every word in both files.
  function find(word, dictionaries, dominant, capitalized) {
    const choices = new Map();
    function offer(value, cost, kind, letters) {
      for (const [language, ranks] of dictionaries) {
        const rank = ranks.get(value);
        if (!rank) continue;
        // Frequency breaks close ties, but should not beat a strong typo pattern.
        const score = cost + Math.log10(rank) * 0.075 + (dominant && dominant !== language ? 0.36 : 0);
        const previous = choices.get(value);
        if (!previous || previous.score > score) choices.set(value,{value,score,kind,letters,language,rank});
      }
    }
    for (let i=0;i<word.length;i++) {
      const prefix = word.slice(0,i), a = word[i], b = word[i+1], rest = word.slice(i+1);
      if (b && a !== b) offer(prefix+b+a+word.slice(i+2), 0, 'swap', a+b);
      if (a === b) offer(prefix+rest, 0.08, 'extra', a);
      offer(prefix+a+a+rest, 0.1, 'double', a);
      if (word.length < 5 || capitalized) continue;
      if (i && b) offer(prefix+rest, 0.39, 'extra', a);
      if (!i) continue;
      for (const letter of alphabet) {
        if (letter === a) continue;
        offer(prefix+letter+a+rest, 0.41, 'missing', letter);
        if (word.length>=6 && b) offer(prefix+letter+rest, 0.51, 'replace', a+letter);
      }
    }
    const [best, second] = [...choices.values()].sort((a,b)=>a.score-b.score);
    // Wordlists omit many real names, specialist terms and inflected forms.
    // Unknown or ambiguous tokens stay untouched for contextual AI review.
    if (!best || (second && second.score-best.score < 0.19)) return null;
    if (best.language !== dominant && dominant && best.score >= 0.75) return null;
    if ((word.length < 5 || capitalized) && best.rank > 6000) return null;
    if (best.kind === 'replace' && best.rank > 12000) return null;
    return best;
  }

  function explain({kind,letters}, german) {
    const [a,b] = letters;
    switch (kind) {
      case 'swap': return german ? `Vertausche „${letters}“ zu „${b+a}“.` : `Swap “${letters}” to “${b+a}”.`;
      case 'double': return german ? `Verdopple das „${a}“.` : `Use a double “${a}”.`;
      case 'extra': return german ? `Entferne das überzählige „${a}“.` : `Remove the extra “${a}”.`;
      case 'missing': return german ? `Hier fehlt ein „${a}“.` : `Add the missing “${a}”.`;
      case 'replace': return german ? `Ersetze „${a}“ durch „${b}“.` : `Change “${a}” to “${b}”.`;
    }
  }

  // The file is sorted by code point. Search lines directly to avoid building
  // a second large dictionary in memory for every selection.
  function containsNoun(list,word) {
    let lo=0, hi=list.length;
    while (lo<hi) {
      const mid=(lo+hi)>>>1;
      const start=list.lastIndexOf('\n',mid-1)+1;
      const end=list.indexOf('\n',mid);
      const entry=list.slice(start,end<0 ? list.length : end);
      if (entry===word) return true;
      if (entry>word) hi=start;
      else lo=end<0 ? list.length : end+1;
    }
    return false;
  }

  function check(text, prefs = {}, lists = {}, protectedWords = [], indexed = null) {
    if (!text || text.length>4000 || prefs.mode==='rewrite') return [];
    const words = wordsIn(text, protectedWords);
    if (!words.some(w=>w.word.length >= 3)) return [];
    const dictionaries = [];
    for (const lang of ['en','de']) {
      if (lists[lang] && (indexed || !prefs.language || prefs.language==='auto' || prefs.language===lang))
        dictionaries.push([lang,indexed?.[lang] || index(lists[lang])]);
    }
    if (!dictionaries.length) return [];
    const votes = {en:0,de:0};
    for (const {word} of words) {
      for (const [lang,ranks] of dictionaries) {
        if (ranks.get(word)<=5000) votes[lang]++;
      }
    }
    const dominant = indexed ? prefs.language : Math.abs(votes.en-votes.de)<2 ? null : votes.en>votes.de ? 'en':'de';
    const terms=globalThis.BruhEdits?.technical;
    for (const [,ranks] of dictionaries) for (const term of terms || [])
      ranks.set(term,Math.min(3500,ranks.get(term) || Infinity));
    const nounList=lists['de-case'] && globalThis.BruhEdits?.germanText(text,prefs)
      ? lists['de-case'] : '';
    const cache = new Map(), edits = [];
    for (const {word,before,start,end} of words) {
      if (edits.length>=64) break;
      if (nounList && containsNoun(nounList,word)) {
        if (word===before) edits.push({start,end,before,after:word[0].toUpperCase()+word.slice(1),
          kind:'spelling',why:prefs.explain==='en'?'German nouns start with a capital letter.':'Substantive schreibt man im Deutschen groß.'});
        continue;
      }
      if (word.length<3 || casual.has(word) || dictionaries.some(([,ranks])=>ranks.has(word))) continue;
      const capitalized = word!==before;
      if (capitalized && (word.length<6 || (dominant==='en' && start && !/[.!?]\s*$/u.test(text.slice(0,start))))) continue;
      if (!cache.has(before)) {
        if (cache.size>=96) continue;
        cache.set(before,find(word,dictionaries,dominant,capitalized));
      }
      const choice = cache.get(before);
      if (!choice) continue;
      const german = prefs.explain==='de' || (prefs.explain!=='en' && (dominant || choice.language)==='de');
      const after = capitalized || ((dominant==='de' || prefs.language==='de') && (terms?.has(choice.value) || (nounList && containsNoun(nounList,choice.value)))) ? choice.value[0].toUpperCase()+choice.value.slice(1) : choice.value;
      edits.push({start,end,before,after,kind:'spelling',why:explain(choice,german)});
      if (edits.length>=64) break;
    }
    return edits;
  }

  globalThis.BruhSpell = Object.freeze({check,index});
})();
