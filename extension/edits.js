(() => {
  'use strict';

  const word = /[\p{L}\p{M}\p{N}_]/u;
  // Borrowed development terms are common in German prose. The spell
  // worker and the case checker use the same terminology in both languages.
  const technical = new Set(('backend frontend framework frameworks server client browser compiler ' +
    'debugger controller repository container interface interfaces router software hardware ' +
    'middleware runtime database developer deployment request response endpoint ' +
    'template templates package plugin plugins internet website dashboard script scripts ticket ' +
    'tickets update updates commit commits branch pipeline library cache parser editor ' +
    'terminal desktop').split(' '));
  const nouns = new Set([...technical,...('dokumentation dokumentationen anwendung webanwendung ' +
    'datenbank datenbanken schnittstelle schnittstellen bibliothek bibliotheken abschnitt ' +
    'anleitung anleitungen einführung programm programme quellcode projekt projekte ' +
    'programmiersprache programmiersprachen entwickler entwicklung programmierung ' +
    'architektur konfiguration installation implementierung beispiel beispiele anforderung ' +
    'anforderungen methode methoden funktion funktionen klasse klassen system systeme ' +
    'fehler fehlermeldung datei dateien ordner passwort objekt objekte ausbildung ' +
    'prüfung aufgabe aufgaben aufbau grundlagen lösung lösungen code modul module ' +
    'verbindung benutzer dokument dokumente test tests netzwerk netzwerke ' +
    'hund hunde katze katzen schule berufsschule lehrer lehrerin schüler schülerin ' +
    'montag dienstag mittwoch donnerstag freitag samstag sonntag wochenende ' +
    'mutter vater schwester bruder eltern freund freunde freunden freundin freundinnen familie ' +
    'bus bahn straße stadt park haus wohnung garten auto fahrrad buch bücher sofa ' +
    'deutschland berlin hamburg münchen österreich schweiz köln wien').split(' ')]);
  const names = ['Entity Framework Core','Entity Framework','Visual Studio Code','Visual Studio',
    'ASP.NET Core','ASP.NET','C#','F#','C++','JavaScript','TypeScript','Java','Python',
    'PostgreSQL','SQLite','MySQL','GitHub','GitLab','Docker','Kubernetes','Linux'];
  const namePattern = new RegExp('(?<![\\p{L}\\p{N}_])(?:'+names.map(x=>x.replace(/[.+]/g,'\\$&')).join('|')+')(?![\\p{L}\\p{N}_])','giu');
  function germanText(text,prefs) {
    if (prefs.language==='en') return false;
    return prefs.language==='de' || /\b(?:ich|wir|mein(?:e|en|em|er|es)?|dein(?:e|en|em|er|es)?|zum|zur|beim|einen|einem|einer|eine|hallo|guten|heute|gestern|bitte|danke|nicht|schön|kannst|möchte|geht|sind|ist|und)\b/iu.test(text) || (text.match(/\b(?:ich|wir|sie|du|habe|haben|wie|ein|eine|der|den|dem|das|und|ist|mit|für|nicht|heute|gestern|wird|sind|kann|gelernt)\b/giu)||[]).length>=2;
  }
  const invalid = () => { throw new Error('The model returned inconsistent corrections. Please retry.'); };
  const collision = (a, b) => a.start < b.end && b.start < a.end;
  const byPosition = (a, b) => a.start - b.start || a.end - b.end;
  const validString = (value, limit) => typeof value === 'string' &&
    value.length <= limit * 2 && [...value].length <= limit &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\p{Cs}]/u.test(value);

  // The host never receives the dictionary itself. Only literal spans found in
  // this selection are relevant. Code and links take precedence over user rules.
  function anchors(text, dictionary = []) {
    const result = [];
    const used = new Uint8Array(text.length);
    function reserve(start, before, rule = 'protect', replacement = '') {
      const end = start + before.length;
      if (used.subarray(start, end).includes(1)) return;
      used.fill(1, start, end);
      result.push({start, end, before, rule, replacement});
    }
    const code = /```[\s\S]*?(?:```|$)|`[^`\n]+`/gu;
    const link = /(?:https?:\/\/|www\.)[^\s<>"`]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}/giu;
    for (const match of text.matchAll(code)) reserve(match.index, match[0]);
    for (const match of text.matchAll(link)) reserve(match.index, match[0].replace(/[.,;:!?]+$/, ''));

    const rules = dictionary.filter(item => item && validString(item.word, 80) && item.word.trim() &&
      ['protect', 'prefer', 'flag'].includes(item.rule) && validString(item.replacement ?? '', 80));
    rules.sort((a, b) => Number(b.rule === 'protect') - Number(a.rule === 'protect') ||
      b.word.length - a.word.length);
    for (const item of rules) {
      const escaped = item.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp('(?<!' + word.source + ')' + escaped + '(?!' + word.source + ')', 'giu');
      for (const m of text.matchAll(pattern)) reserve(m.index, m[0], item.rule, item.replacement);
    }
    return result.sort(byPosition);
  }

  function protectedWords(text, dictionary) {
    // Oversized code blocks remain protected by local validation.
    let budget = 4000;
    const unique = new Set();
    for (const {before} of anchors(text, dictionary)) {
      if (unique.size === 256) break;
      if (!unique.has(before) && before.length <= Math.min(256, budget)) {
        unique.add(before);
        budget -= before.length;
      }
    }
    return [...unique];
  }

  function dictionaryEdits(spans, german) {
    const edits = [];
    for (const {start, end, before, rule, replacement} of spans) {
      if (rule === 'protect' || (rule === 'prefer' && (!replacement || before === replacement))) continue;
      const why = rule === 'prefer'
        ? (german ? 'Bevorzugte Schreibweise aus deinem Wörterbuch.' : 'Your dictionary specifies this spelling.')
        : (german ? 'Dein Wörterbuch markiert diesen Ausdruck zur Prüfung.' : 'Your dictionary flags this expression for review.');
      edits.push({start, end, before, after: replacement || before, why, kind: 'dictionary'});
    }
    return edits;
  }

  // Conservative, reviewable German spelling hints. User rules, links and
  // code win. Never turn punctuation inside arbitrary words into a space.
  function spellingHints(text, prefs, reserved) {
    if (prefs.mode === 'rewrite') return [];
    const hints = [];
    let priority = false;
    const german = prefs.explain === 'de' || (prefs.explain !== 'en' && prefs.language === 'de');
    function suggest(pattern, replacement, de, en, kind='spelling') {
      for (const match of text.matchAll(pattern)) {
        const before = match[0], start = match.index;
        const after = replacement(match);
        const item = {priority,start, end:start + before.length, before, after, kind, why:german ? de : en};
        if (after && after !== before && !reserved.some(r=>collision(item,r)) && !hints.some(h=>collision(item,h)))
          hints.push(item);
      }
    }
    const token = source => new RegExp('(?<!'+word.source+')'+source+'(?!'+word.source+')','giu');
    suggest(token('bruhwthdidyouwrite'), ()=>'BruhWTHDidYouWrite',
      'So wird der Name dieser Erweiterung geschrieben.', 'Use the extension’s preferred capitalization.');
    if (prefs.language==='en' || (prefs.language!=='de' && token('(?:the|because|think|have|changed|use|this|with|doesnt|should|would|could|im|dont)').test(text))) {
      suggest(/(?<![\p{L}\p{N}_])i(?=\s+\p{L}|['’](?:m|ll|d|ve)\b)/gu, ()=>'I',
        'Das englische Pronomen „I“ wird großgeschrieben.', 'Always capitalize the English pronoun “I”.');
      suggest(token('(?:doesnt|dont|didnt|isnt|wasnt|werent|arent|hasnt|havent|hadnt|couldnt|shouldnt|wouldnt|mustnt)'),
        m=>m[0].slice(0,-1)+"'"+m[0].slice(-1),
        'Der Apostroph ersetzt das o in „not“.', 'An apostrophe replaces the missing “o” in “not”.','grammar');
      suggest(/(?<![\p{L}\p{N}_])(?:crtl|ctrl|shift|alt)(?:[ \t]*\+[ \t]*(?:ctrl|shift|alt|enter|esc|space|tab|[a-z]))+(?![\p{L}\p{N}_])/giu,
        m=>m[0].split('+').map(k=>k.trim().toLowerCase()).map(k=>k==='crtl'?'Ctrl':k[0].toUpperCase()+k.slice(1)).join('+'),
        'Verwende die üblichen Tastennamen.', 'Use the standard names for shortcut keys.');
    }
    if (prefs.language==='en') return hints;
    priority = true;
    suggest(token('[mds],ein(?:e|em|en|er|es)?'), m=>m[0].replace(',',''),
      'Das Komma trennt ein Possessivwort. Schreibe es zusammen.',
      'This comma splits a German possessive. Remove it to keep the word together.');
    if (prefs.language !== 'de' && !token('(?:ich|wir|mein[e]?|die|der|das|schon|sind|war(?:en)?|habe|und|auch)').test(text))
      return hints;
    suggest(token('(?:lieblings|libelings|liebligns|liblings)[ \\t]*(tier(?:e|en|s)?|farbe[n]?|buch|film[e]?|essen|lied(?:er)?|spiel[e]?|serie[n]?|ort[e]?|musik|band|mensch(?:en)?|wort|sport|getränk[e]?)'),
      m=>'Lieblings'+m[1].toLowerCase(),
      '„Lieblings-“ bildet mit dem folgenden Nomen ein einziges Wort.',
      'Join “Lieblings-” and the noun into one capitalized German compound.');
    // A clipped repeated noun can otherwise be mistaken for a suffix of
    // the intact noun. Require an adjacent exact reference and a plural verb.
    suggest(/(?<=, )([äöü]\p{L}{2,})(?= (?:sind|waren|werden|haben)\b)/gu, m=>{
      const previous = text.slice(0,m.index-2).match(/(?:^|[^\p{L}])(\p{Lu}\p{L}+)$/u)?.[1];
      return previous?.slice(1) === m[0] ? previous : null;
    }, 'Dem wiederholten Nomen fehlt der erste Buchstabe.',
       'The repeated noun is missing its first letter.');
    return hints;
  }

  function germanHints(text,prefs,spans) {
    if (!germanText(text,prefs)) return [];
    const hints=[];
    function add(start,before,after,kind,de,en) {
      const item={start,end:start+before.length,before,after,kind,priority:true,
        why:prefs.explain==='en'?en:de};
      if (before===after || spans.some(s=>collision(s,item)) || hints.some(h=>collision(h,item))) return;
      hints.push(item);
      return item;
    }
    const capital=s=>s[0].toUpperCase()+s.slice(1);
    for (const m of text.matchAll(namePattern)) {
      const name=names.find(n=>n.toLowerCase()===m[0].toLowerCase());
      if (name) add(m.index,m[0],name,'spelling','Verwende die offizielle Schreibweise des Namens.',
        'Use the official capitalization of the name.');
    }
    const tokens=[...text.matchAll(/(?<![\p{L}\p{N}_-])\p{L}+(?![\p{L}\p{N}_-])/gu)];
    // With no word lists, require a second, complete occurrence of the term.
    const repeated=new Map();
    for (const m of tokens) {
      const term=m[0].toLowerCase();
      if (!technical.has(term) || term.length<7 || spans.some(s=>s.start<=m.index && m.index<s.end)) continue;
      for(let i=1;i<term.length-1;i++) {
        const short=term.slice(0,i)+term.slice(i+1);
        repeated.set(short,repeated.has(short) && repeated.get(short)!==term ? null : term);
      }
    }
    for (const m of tokens) {
      const term=m[0].toLowerCase();
      if (nouns.has(m[0])) add(m.index,m[0],capital(term),'spelling',
        'Substantive schreibt man im Deutschen groß.','German nouns start with a capital letter.');
      else if (repeated.get(term) && /(?:^|\s)(?:das|der|die|ein|eine|dem|den) $/iu.test(text.slice(0,m.index)))
        add(m.index,m[0],capital(repeated.get(term)),'spelling',
          'Im selben Text steht der Fachbegriff vollständig. Hier fehlt ein Buchstabe.',
          'The same term appears elsewhere in full. A letter is missing here.');
    }
    // Skip decimal/ordinal dates, abbreviations, code identifiers and mixed-case names.
    const starts=/(?:^|[.!?…][“”»«"’)]*\s+)[ \t]*[„“«»"‘(]*([a-zäöü]+)(?![\p{L}\d_])/dgmu;
    for (const m of text.matchAll(starts)) {
      const start=m.indices[1][0];
      if (/(?:\d|\b(?:z|b|u|a|usw|ca|dr|prof|bzw|nr|vgl|inkl|ggf|evtl))\.\s*$/iu.test(text.slice(0,start))) continue;
      if (m[1].length<2 || /^(?:https?|www|mailto)$/i.test(m[1])) continue;
      add(start,m[1],capital(m[1]),'spelling','Am Satzanfang schreibt man groß.','Capitalize the first word of the sentence.');
    }
    for (const m of text.matchAll(/\b(?:guten|am|jeden|heute|gestern|morgen) (morgen|abend|mittag|nachmittag|vormittag)\b/dgiu))
      add(m.indices[1][0],m[1],capital(m[1]),'spelling','Hier ist die Tageszeit ein Substantiv.','Capitalize this noun for a time of day.');
    for (const m of text.matchAll(/\b(?:das|beim|zum|vom|übers|ins|mein|dein|sein|unser) (essen|trinken|lesen|schreiben|lernen|spielen|laufen|schlafen|arbeiten|programmieren|leben|reisen|treffen|wissen|denken|lachen)\b/dgiu)) {
      if (/^das /i.test(m[0]) && /^(?: (?:wir|sie|die|meine|deine|alle|viele|auch|manche))\b/i.test(text.slice(m.indices[1][1]))) continue;
      add(m.indices[1][0],m[1],capital(m[1]),'spelling','Das Verb wird hier als Nomen gebraucht.','This verb is used as a noun.');
    }
    for(const m of text.matchAll(/\b(?:gelernt|erfahren|verstanden|gezeigt|erklärt|weiß|wissen|verstehe|lerne|lernen)(?=[ \t]+(?:wie|wo|was|wann|warum|ob)[ \t]+(?:man|ich|wir|du|er|sie|es|ihr)\b)/giu))
      add(m.index+m[0].length,'',',','grammar','Das Komma trennt die indirekte Frage vom Hauptsatz.','Separate the indirect question with a comma.');
    // A finite verb followed by an article can also introduce its own object.
    // Split only after an embedded clause with an object and a fresh subject.
    for(const m of text.matchAll(/\bwie (?:man|ich|wir|du|ihr|sie) [^.!?\n]{0,160}?\b(?:ein|eine|einen|die|das|den) (?:\p{L}+ ){1,4}(?:schreibt|erstellt|entwickelt|programmiert|baut|installiert|verwendet|nutzt)( +(?:das|die|der))(?= \p{L}+,? (?:das|die|den|der) (?:ich|wir|du|er|sie) \p{L}+,? (?:ist|war|sind|waren)\b)/dgiu))
      add(m.indices[1][0],m[1],'. '+capital(m[1].trim()),'grammar',
        'Hier endet der Nebensatz. Der nächste Hauptsatz beginnt mit einem neuen Subjekt.',
        'The embedded clause ends here. Start a new sentence for the next subject.');
    for(const m of text.matchAll(/\b(?:das|die|der|ein|eine) (\p{L}+)(,?) (?:das|die|den|der|welches|welche|welchen) (?:ich|wir|du|er|sie) ((?:\p{L}+ ){0,3}(?:\p{L}+te[nst]?|habe|haben|hast|hat|nutze|nutzen|verwende|verwenden))(,?) (?:ist|war|sind|waren|wird|werden)\b/dgiu)) {
      for (const i of [1,3]) if (!m[i+1]) add(m.indices[i][1],'',',','grammar',
        'Ein eingeschobener Relativsatz wird auf beiden Seiten durch Kommas abgetrennt.',
        'Set off the relative clause with commas on both sides.');
    }
    for(const m of text.matchAll(/\b(?:ist|war|sind|waren) (?:\p{L}+ ){0,3}(\p{L}+)(?=[ \t]*$)/dgimu))
      if (technical.has(m[1].toLowerCase()) && /\b(?:das|die|der|es|ein|eine)\b/iu.test(text.slice(Math.max(0,m.index-150),m.index).split(/[.!?\n]/).at(-1)))
        add(m.indices[1][1],'','.','grammar','Ein Aussagesatz endet mit einem Punkt.','End the statement with a period.');
    // Keep programming-language complements inside the subordinate clause.
    for(const m of text.matchAll(/\bwie man [^.!?\n,]{1,120}? ((?:programmiert|entwickelt|implementiert) in (c#|c\+\+|java|python|typescript|javascript))(?= und |[.,!?]|$)/dgiu)) {
      const start=m.indices[1][0], language=m[2], verb=m[1].split(' ')[0];
      const part=hints.find(h=>h.start===m.indices[2][0] && h.before===language);
      if (part) hints.splice(hints.indexOf(part),1);
      const move=add(start,m[1],'in '+(part?.after || language)+' '+verb,'grammar',
        'Im Nebensatz klingt die Sprachangabe vor dem gebeugten Verb natürlicher.',
        'Place the programming language before the finite verb in this German subordinate clause.');
      if (part && move) {
        move.unpatched='in '+language+' '+verb;
        move.parts=[part];
      } else if (part) hints.push(part);
    }
    return hints;
  }

  // Only trigger a sentence boundary when both sides support a new clause.
  function englishGrammar(text,prefs,spans) {
    if (prefs.language==='de' || (prefs.language!=='en' &&
        !/\b(?:the|that|with|he|she|they|it's|its|hes|shes|even|you're|we|because)\b/i.test(text))) return [];
    const result=[];
    function rule(pattern,replace,why,de) {
      for (const m of text.matchAll(pattern)) {
        const before=m[0],start=m.index,after=replace(m);
        const item={start,end:start+before.length,before,after,priority:true,kind:'grammar',
          why:prefs.explain==='de'?de:why};
        if (before!==after && !spans.some(s=>collision(s,item)) && !result.some(s=>collision(s,item)))
          result.push(item);
      }
    }
    const cap=s=>s[0].toUpperCase()+s.slice(1);
    const contract=m=>m[0].slice(0,-1)+"'s";
    rule(/\b(?:[Hh]es|[Ss]hes)(?= +(?:[a-z]+(?:ed|ing)|been|got|still|already|just|very|a|an|the|not|here|there|right|wrong|good|happy|ready|really|too|so)\b)/g,
      contract,'Add the apostrophe for “is” or “has”.','Der Apostroph kennzeichnet die Kurzform von „is“ oder „has“.');
    rule(/\b[Ii]ts(?= +(?:still +(?:good|bad|great|true|unclear|possible|important|worth|better|hard|easy)|(?:really |very )?(?:good|bad|great|important|hard|easy) +(?:that|to|for)|a|an|the|been|not|going to|time to)\b)/g,
      contract,'Use “it’s” for “it is” or “it has”. Possessive “its” has no apostrophe.',
      '„It’s“ steht für „it is“ oder „it has“. Das besitzanzeigende „its“ hat keinen Apostroph.');
    rule(/(?<=[\p{L}\d]) +(?:subsequently|consequently|nevertheless|meanwhile|however)(?= +(?:hes|shes|he|she|it|its|we|they|I|you|there)\b)/gu,
      m=>'. '+cap(m[0].trim())+',','Separate independent clauses and set off the introductory adverb.',
      'Trenne selbstständige Sätze und setze nach dem einleitenden Adverb ein Komma.');
    rule(/(?<=[\p{L}\d]) +even (?:if|though)(?= +[^.!?,\n]{1,100} +(?:its|it['’]s|we|they|you|I) +(?:still|also|can|will|should|would)\b)/gu,
      m=>'. '+cap(m[0].trim()),'Start the new thought with the concessive clause.',
      'Der neue Gedanke beginnt mit einem einräumenden Nebensatz.');
    rule(/(?<=\beven (?:if|though) [^.!?,\n]{1,100}) +(?=(?:its|it['’]s|we|they|you|I) +(?:still|also|can|will|should|would)\b)/gi,
      ()=>', ','Use a comma after an introductory dependent clause.','Nach einem einleitenden Nebensatz folgt ein Komma.');
    rule(/(?<=\b(?:it['’]s|it is|they are|was|were) (?:mostly |fairly |very )?)surface level\b/gi,
      m=>m[0].replace(' ','-'),'A hyphen helps show that these words describe depth together.',
      'Der Bindestrich macht deutlich, dass die beiden Wörter zusammengehören.');
    rule(/\bsurface level\b(?= +(?:analysis|understanding|knowledge|insights?|explanation|discussion|overview|view)\b)/gi,
      m=>m[0].replace(' ','-'),'Hyphenate a compound modifier before a noun.','Vor einem Substantiv steht das zusammengesetzte Adjektiv mit Bindestrich.');
    rule(/(?<=\b(?:it['’]?s|it is) (?:still |really )?(?:good|great|important|nice)) +(?=(?:people|everyone|they|we|you|he|she) +(?:get|gets|know|knows|learn|learns|understand|understands|can|have|has)\b)/gi,
      ()=>' that ','“That” makes the following clause easier to distinguish from the adjective.',
      '„That“ macht den Beginn des folgenden Nebensatzes deutlich.');
    rule(/(?<=\b(?:get|gets|give|gives|have|has) (?:an|some|a better|a clear|a good) idea) +(?=(?:how|why|what|where) +)/gi,
      ()=>' of ','Use “an idea of” to introduce what someone understands.',
      '„An idea of“ leitet ein, was jemand versteht.');
    rule(/(?<=\b(?:idea(?: of)?|understand|know|explains?|learn|see) (?:how|why) [\p{L} -]{1,45} (?:works|functions|operates|behaves|fits together|is structured))(?=$)/giu,
      ()=>'.','End the statement with a period.','Schließe den Aussagesatz mit einem Punkt ab.');
    return result;
  }

  // Model labels are advisory. A typo must have word-level evidence.
  // Never treat arbitrary prose or an inflection change as a spelling fix.
  function separateEdits(edit,known) {
    const words=s=>Array.from(s.matchAll(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*/gu));
    const a=words(edit.before), b=words(edit.after);
    const parts=[];
    let grammar=edit.after;
    const replacements=[];
    for (let i=0;i<a.length;i++) {
      const before=a[i][0], start=edit.start+a[i].index, end=start+before.length;
      const hint=known.find(k=>k.start===start && k.end===end && k.kind==='spelling');
      let target=b[i];
      if (a.length!==b.length) {
        if (!hint) continue;
        const matches=b.filter(m=>m[0]===hint.after);
        if (matches.length!==1 || a.filter(m=>m[0]===before).length!==1) continue;
        target=matches[0];
      }
      const after=target[0];
      if (before===after || !/^\p{L}+$/u.test(after) || !/^\p{L}+$/u.test(before)) continue;
      const lower=before.toLowerCase(), fixed=after.toLowerCase();
      const ambiguous=/^(?:from|form|now|won|no|on|of|off|to|too|lose|loose|then|than|its|it|well|wel)$/i.test(lower);
      const transpose=lower.length<=64 && lower.length===fixed.length && [...lower].some((_,n)=>
        n+1<lower.length && fixed===lower.slice(0,n)+lower[n+1]+lower[n]+lower.slice(n+2));
      const doubled=fixed.replace(/(\p{L})\1/gu,'$1')===lower.replace(/(\p{L})\1/gu,'$1');
      const casing=lower===fixed &&
        !(i && /[.!?]\s+$/u.test(edit.after.slice(0,target.index)));
      if (hint?.after!==after && !casing && (ambiguous || (!transpose && !(doubled && lower!==fixed)))) continue;
      if (replacements.some(r=>r.index===target.index)) continue;
      parts.push({start,end,before,after,kind:'spelling',why:hint?.why || edit.why});
      replacements.push({index:target.index,after,before,part:parts.at(-1)});
    }
    for (const r of replacements.sort((x,y)=>y.index-x.index))
      grammar=grammar.slice(0,r.index)+r.before+grammar.slice(r.index+r.after.length);
    if (grammar===edit.before && parts.length) return parts;
    // For aligned changes, keep the typo independent even if a local
    // punctuation rule supersedes another part of the same model edit.
    if (parts.length && a.length===b.length) {
      const changes=[...parts];
      let left=0,right=0;
      for (const part of parts) {
        const pos=part.start-edit.start;
        const dest=replacements.find(r=>r.part===part).index;
        const before=edit.before.slice(left,pos), after=edit.after.slice(right,dest);
        if (before!==after) changes.push({start:edit.start+left,end:part.start,before,after,kind:'grammar',why:edit.why});
        left=pos+part.before.length;
        right=dest+part.after.length;
      }
      const before=edit.before.slice(left), after=edit.after.slice(right);
      if (before!==after) changes.push({start:edit.start+left,end:edit.end,before,after,kind:'grammar',why:edit.why});
      return changes;
    }
    return [{...edit,kind:'grammar',...(parts.length?{parts,unpatched:grammar}:{})}];
  }

  function proofread(text, edits, spans) {
    if (!Array.isArray(edits) || edits.length > 64) invalid();
    const out = [];
    for (const edit of edits) {
      if (!edit || typeof edit !== 'object') invalid();
      const {before, after, why, kind, occurrence = 0} = edit;
      if (!validString(before, 4000) || !before || !validString(after, 8000) ||
          !validString(why, 500) || !['spelling', 'grammar'].includes(kind) ||
          !Number.isInteger(occurrence) || occurrence < 0 || occurrence > 3999) invalid();
      // Prefer complete words. A fragment such as "ären" may occur
      // earlier inside "Bären". Never apply a word edit inside that token.
      const literals = [], complete = [];
      for (let i=text.indexOf(before); i>=0; i=text.indexOf(before,i+before.length)) {
        literals.push(i);
        const left = word.test(before[0]) && i && word.test(text[i-1]);
        const right = word.test(before.at(-1)) && word.test(text[i+before.length] || '');
        if (!left && !right) complete.push(i);
      }
      if (occurrence >= literals.length) invalid();
      const start = complete.length === 1 ? complete[0] : literals[occurrence];
      if (complete.length && !complete.includes(start)) invalid();
      const candidate = {start, end: start + before.length, before, after, why, kind};
      if (/[\r\n]/.test(before+after)) continue;
      if (before === after || spans.some(span => collision(span, candidate))) continue;
      if (out.some(other => collision(other, candidate))) invalid();
      out.push(candidate);
    }
    return out;
  }

  const tokens = value => value.match(/[\p{L}\p{M}\p{N}_]+|\s+|./gsu) || [];

  // Word-level longest common subsequence. For very long passages retain a
  // single change instead of consuming unbounded time and memory.
  function diff(original, revised, offset, why) {
    if (original === revised) return [];
    const a = tokens(original), b = tokens(revised);
    const cols = b.length + 1;
    const size = cols * (a.length + 1);
    const change = (start, before, after) => ({
      start: offset + start, end: offset + start + before.length, before, after, why, kind: 'rewrite'
    });
    if (size > 1_000_000) return [change(0, original, revised)];
    const lengths = new Uint16Array(size);
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        const k = i * cols + j;
        lengths[k] = a[i] === b[j] ? lengths[k + cols + 1] + 1 :
          Math.max(lengths[k + cols], lengths[k + 1]);
      }
    }
    let i = 0, j = 0, pos = 0;
    const out = [];
    while (i < a.length || j < b.length) {
      if (a[i] === b[j]) {
        pos += a[i++].length;
        j++;
        continue;
      }
      const from = i, to = j;
      while ((i < a.length || j < b.length) && a[i] !== b[j]) {
        const k = i * cols + j;
        if (j === b.length || (i < a.length && lengths[k + cols] >= lengths[k + 1])) i++;
        else j++;
      }
      const before = a.slice(from, i).join('');
      out.push(change(pos, before, b.slice(to, j).join('')));
      pos += before.length;
    }
    return out;
  }

  function rewrite(text, {rewrite: revised, why}, spans) {
    if (!validString(revised, 8000) || !revised.trim() || !validString(why, 500)) invalid();
    const out = [];
    let left = 0, right = 0;
    const updated = anchors(revised, [...new Set(spans.map(span => span.before))].map(word => ({word, rule:'protect'})));
    let next = 0;
    for (const span of spans) {
      while (next < updated.length && updated[next].before !== span.before) next++;
      const index = updated[next++]?.start;
      if (index === undefined) throw new Error('The rewrite changed protected text. Retry or use proofreading.');
      out.push(...diff(text.slice(left, span.start), revised.slice(right, index), left, why));
      left = span.end;
      right = index + span.before.length;
    }
    out.push(...diff(text.slice(left), revised.slice(right), left, why));
    return out;
  }

  function verified(text,candidates,spans) {
    if (!Array.isArray(candidates) || candidates.length>64) return [];
    const accepted=[];
    for (const candidate of candidates) {
      if (!candidate) continue;
      const {start,end,before,after,why}=candidate;
      if (!Number.isInteger(start) || !Number.isInteger(end) || start<0 || end>text.length ||
          end<=start || !validString(before,64) || !validString(after,64) ||
          !/^\p{L}+$/u.test(after) || !/^\p{L}+$/u.test(before) || before===after ||
          !validString(why,500) || text.slice(start,end)!==before ||
          word.test(text[start-1]||'') || word.test(text[end]||'') ||
          spans.some(s=>collision(s,candidate)) || accepted.some(s=>collision(s,candidate))) continue;
      accepted.push({start,end,before,after,why,kind:'spelling',source:'lexicon'});
    }
    return accepted;
  }

  // An AI edit may already fix the word or change the entire phrase.
  // Patch a retained misspelling only when its location is unambiguous.
  function mergeSpelling(edits,candidates) {
    for (const candidate of candidates) {
      const match = edits.find(e=>collision(e,candidate));
      if (!match) { edits.push(candidate); continue; }
      if (match.kind==='dictionary' || match.priority || match.start>candidate.start ||
          match.end<candidate.end || !match.after.includes(candidate.before)) continue;
      const i=match.after.indexOf(candidate.before);
      if (i!==match.after.lastIndexOf(candidate.before) ||
          word.test(match.after[i-1]||'') || word.test(match.after[i+candidate.before.length]||'')) continue;
      match.unpatched ??= match.after;
      (match.parts ??= []).push(candidate);
      match.after=match.after.slice(0,i)+candidate.after+match.after.slice(i+candidate.before.length);
      match.why+=' '+candidate.why;
    }
    return edits;
  }

  // Shortening a relative clause can erase who used a tool. Restore the
  // subject only when the category and value still match a whole sentence.
  function preserveAttribution(original,revised,blocked) {
    const verbs={verwendete:'verwendet',verwendeten:'verwendet',nutzte:'genutzt',
      nutzten:'genutzt',benutzte:'benutzt',benutzten:'benutzt',wählte:'gewählt',wählten:'gewählt'};
    const source=/(?:^|[.!?]\s+)(Das|Der|Die) (\p{L}+), (?:das|den|die) (ich|wir) (\p{L}+), (?:ist|war) ([\p{L}\d+# -]{1,80})\./gu;
    for (const [,article,noun,who,verb,value] of original.matchAll(source)) {
      if (!Object.hasOwn(verbs,verb) || !nouns.has(noun.toLowerCase())) continue;
      const phrase=article+' '+noun+' ist '+value+'.';
      const i=revised.indexOf(phrase);
      if (i<0 || i!==revised.lastIndexOf(phrase) || (i && !/[.!?]\s+$/u.test(revised.slice(0,i))) ||
          blocked.some(b=>collision(b,{start:i,end:i+phrase.length}))) continue;
      const active='Als '+noun+(who==='ich'?' habe ich ':' haben wir ')+value+' '+verbs[verb]+'.';
      return revised.slice(0,i)+active+revised.slice(i+phrase.length);
    }
    return revised;
  }

  // Apply punctuation only in gaps left by model, dictionary and spelling edits.
  function punctuation(text,prefs,spans,edits) {
    const de=germanText(text,prefs);
    const explain=prefs.explain==='de' || (prefs.explain!=='en' && de);
    const protectedRanges=spans.concat(Array.from(text.matchAll(/(?:[\w-]+\.)+[a-z]{2,}\b(?:\/\S*)?|\b\d+[.,]\d+\b/gu),
      m=>({start:m.index,end:m.index+m[0].length})));
    function add(start,before,after,en,german) {
      const end=start+before.length;
      const item={start,end,before,after,kind:'grammar',why:explain?german:en};
      if (before===after || protectedRanges.some(s=>collision(s,item)) ||
          edits.some(e=>collision(e,item) || (start===e.start && (!before || !e.before)) ||
            (e.end===start && (/[.,?!]$/.test(e.after) && /^[.,]/.test(after) ||
             /[.,]$/.test(e.before) && /[.,] $/.test(e.after))))) return;
      edits.push(item);
    }
    function rule(pattern,after,en,german) {
      for (const m of text.matchAll(pattern)) add(m.index,m[0],after,en,german);
    }
    const space=['Use one space after punctuation.','Nach dem Satzzeichen steht ein Leerzeichen.'];
    rule(/(?<=\p{L})[ \t]*,+[ \t]*(?=\p{L})/gu,', ',...space);
    rule(/(?<=\p{L}{2})[ \t]*\.[ \t]*(?=\p{Lu}\p{Ll})/gu,'. ',...space);
    rule(/(?<=\p{L})[ \t]+(?=\.(?:\s|$))/gu,'','Remove the space before the period.','Vor dem Punkt steht kein Leerzeichen.');
    if (de) {
      rule(/(?<=\p{L})[ \t]+(?=(?:dass|weil|obwohl|sodass|falls|bevor|nachdem|während|wenn|ob)\s+(?:ich|du|er|sie|es|wir|ihr|man|der|die|das|mein\w*|dein\w*)\b)/gu,
        ', ','Separate the subordinate clause with a comma.','Trenne den Nebensatz mit einem Komma ab.');
      rule(/(?<![\p{L}\d])E[ \t]*-?[ \t]*(?=Mail(?:s|adresse|adressen)?\b)/gu,'E-',
        'Use a hyphen in the German noun E-Mail.','E-Mail schreibt man mit Bindestrich.');
      rule(/(?<=\b(?:KI|IT|USB|PDF|HTML|WLAN|EU|AI|PC))[ \t]+(?:-[ \t]*)?(?=(?:Datei|System|Projekt|Anschluss|Kabel|Modell|Programm|Abteilung|Gerät|Seite|Dokument)\p{L}*\b)/gu,
        '-','Join an abbreviation and a noun with a hyphen.','Verbinde Abkürzung und Substantiv mit einem Bindestrich.');
    } else {
      rule(/(?<=\b(?:However|Meanwhile|Therefore|Nevertheless|Unfortunately|Consequently))[ \t]+(?=(?:I|you|he|she|it|we|they|the|this)\b)/gu,
        ', ','Set off this introductory word with a comma.','Setze nach der Einleitung ein Komma.');
      const pairs={well:['known','written'],full:['time'],part:['time'],long:['term'],
        short:['term'],high:['quality'],real:['time'],user:['friendly']};
      for (const m of text.matchAll(/\b(well|full|part|long|short|high|real|user)([ \t]*-?[ \t]+|[ \t]+-)(\w+)(?= +(?:job|plan|project|tool|solution|software|report|writer|author|artist|product|service|system|application|example|design|work|role|employee|update|updates)\b)/dgiu)) {
        if (pairs[m[1].toLowerCase()].includes(m[3].toLowerCase()))
          add(m.indices[2][0],m[2],'-','Hyphenate the compound adjective before a noun.','Vor dem Substantiv steht das zusammengesetzte Adjektiv mit Bindestrich.');
      }
    }
    // Avoid fragments, questions, URLs and single-word selections.
    for (const line of text.matchAll(/[^\n\r]+/gu)) {
      const value=line[0].trimEnd();
      const last=value.split(/[.!?]\s+/u).at(-1).trimStart().replace(/^(?:However|Meanwhile|Therefore|Nevertheless|Unfortunately|Consequently),? +/u,"");
      if (!/\p{L}$/u.test(last) || !/\p{L}+\s+\p{L}+\s+\p{L}+/u.test(last)) continue;
      if (/^(?:the|das)\s+/iu.test(last) && !/\b(?:is|are|has|was|were|works|needs|runs|ist|sind|war|hat|läuft|funktioniert)\b/iu.test(last)) continue;
      if (/^(?:heute|gestern|morgen)\s+/iu.test(last) && !/\b(?:ich|wir|sie|du|er|es|ihr)\b/iu.test(last)) continue;
      const statement=de ? /^(?:ich|du|er|sie|es|wir|ihr|das|heute|gestern|morgen)\s+/iu :
        /^(?:I|we|you|he|she|it|they|this|that|the)\s+/iu;
      const end=line.index+value.length;
      if (!statement.test(last) || protectedRanges.some(s=>s.end===end) ||
          /\b(?:and|or|but|the|a|to|und|oder|aber|weil|dass|der|die|das)$/iu.test(last)) continue;
      add(end,'','.','End the statement with a period.','Schließe den Aussagesatz mit einem Punkt ab.');
    }
  }

  function parse(text, response, prefs, candidates=[]) {
    if (!response || !validString(text, 4000)) invalid();
    const spans = anchors(text, prefs.dictionary);
    const hints = spellingHints(text,prefs,spans);
    const evidence=germanHints(text,prefs,spans);
    if (prefs.mode==='rewrite' && validString(response.rewrite,8000)) {
      const revised=response.rewrite;
      const fixes=germanHints(revised,prefs,anchors(revised,prefs.dictionary)).sort(byPosition);
      let output=compose(revised,fixes.map(e=>({...e,enabled:true})));
      if (prefs.style==='Concise' && germanText(text,prefs) && !spans.length) {
        const original=compose(text,evidence.sort(byPosition).map(e=>({...e,enabled:true})));
        output=preserveAttribution(original,output,anchors(output,prefs.dictionary));
      }
      response={...response,rewrite:output};
    } else if (prefs.mode!=='rewrite') {
      hints.push(...evidence.filter(e=>!hints.some(h=>collision(e,h))),...englishGrammar(text,prefs,spans));
    }
    const local=verified(text,candidates,spans);
    const known=hints.concat(local);
    const model = prefs.mode === 'rewrite'
      ? rewrite(text, response, spans)
      : proofread(text, response.edits, spans).flatMap(e=>separateEdits(e,known));
    // Keep broader model suggestions when they also contain punctuation
    // fixes. Use local English rules to fill gaps in the model's output.
    const filtered=model.filter(e=>!hints.some(h=>h.priority && (collision(e,h) ||
      (!h.before && e.end===h.start && e.after.endsWith(h.after)) ||
      (h.after.startsWith('. ') && e.end===h.start && e.after.endsWith('.')))));
    const extra=hints.filter(h=>!filtered.some(e=>collision(h,e)));
    const rules = dictionaryEdits(spans, prefs.explain === 'de' ||
      (prefs.explain === 'auto' && prefs.language === 'de'));
    const combined = filtered.concat(rules,extra);
    if (prefs.mode!=='rewrite') {
      mergeSpelling(combined,local);
      punctuation(text,prefs,spans,combined);
    }
    if (prefs.mode==='rewrite' && germanText(text,prefs) && prefs.explain!=='en') {
      // Prefer an explanation tied to the actual change over a repeated
      // model summary, which can attribute edits to the wrong words.
      for (const edit of combined) {
        const rule=evidence.find(h=>h.start===edit.start && h.before===edit.before && h.after===edit.after);
        if (rule) edit.why=rule.why;
        else if (edit.kind==='rewrite' && edit.before.toLowerCase()===edit.after.toLowerCase())
          edit.why='Hier ändert sich nur die Groß- und Kleinschreibung.';
        else if (edit.kind==='rewrite')
          edit.why='Teil der Umformulierung. Prüfe im ganzen Satz, ob die Aussage erhalten bleibt.';
      }
    }
    return combined.sort(byPosition).map((edit, index) => ({...edit, id: index + 1}));
  }

  function compose(text, edits) {
    let cursor = 0, output = '';
    for (const {enabled, start, end, before, after} of edits) {
      if (!enabled) continue;
      if (start < cursor || end < start || end > text.length || text.slice(start, end) !== before) invalid();
      output += text.slice(cursor, start) + after;
      cursor = end;
    }
    return output + text.slice(cursor);
  }

  // Check original positions after length-changing edits. A deliberately
  // rejected suggestion, protected word or disabled category isn't a miss.
  function validate(text,corrected,edits,candidates) {
    let count=0;
    for (const item of verified(text,candidates,[])) {
      let shift=0, handled=false;
      for (const e of edits) {
        if (collision(e,item)) {
          handled=true;
          if (e.enabled && !e.rejected && e.kind!=='dictionary' &&
              e.after.split(/[^\p{L}]+/u).includes(item.before)) count++;
          break;
        }
        if (e.enabled && e.end<=item.start) shift+=e.after.length-e.before.length;
      }
      if (!handled && corrected.slice(item.start+shift,item.end+shift)===item.before) count++;
    }
    return count;
  }

  globalThis.BruhEdits = Object.freeze({technical,anchors,dictionaryEdits,germanText,parse, compose, protectedWords,validate});
})();
