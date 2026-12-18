/* Local proofreading. Positions always refer to the unmodified selection. */
(() => {
  'use strict';
  const de = new Set(('ich du er sie es wir ihr an am zu aus zum zur der die das den dem des ein eine einen einem einer '+
    'mein meine dein seine habe hat haben hatte hast ist war waren sind bin bist wird kann kannst wie bitte danke '+
    'soll möchte heute gestern wenn ohne mit im auch schon nicht noch weil aber dass und für gelernt seit seid').split(' '));
  const en = new Set(('i you he she it we they is are was were been has have had can do did this these those my your '+
    'their our what when where how why that with and for not so in the an a to of if from please check should would '+
    'really just still there because but its yesterday today').split(' '));
  const loan = /^(?:ge(?:fix|push|pull|merg|review|updat|commit|test|check|deploy|debugg|fail|download|build|patch|revert|rebas|squash|logg|shar|stream|cach)(?:et|t|ed)|(?:review|push|pull|merg|updat|deploy|fix|debugg|commit|check|patch|stream|download|test|rebas|cach)(?:en|st|t))$/iu;
  const tech = new Set('build bug bugs dependency dependencies pull request release releases builds logs log backend frontend ticket branch repo merge push patch build pipeline server code review cache workflow'.split(' '));
  function weight(text) {
    let n=0;
    for (const [w] of text.toLowerCase().matchAll(/\p{L}+/gu)) {
      if (de.has(w) || loan.test(w)) n++;
      else if (en.has(w)) n--;
      else if (/[äöüß]/u.test(w)) n++;
    }
    return n;
  }
  function split(text,language='auto') {
    const mask=text.split('');
    for (const span of BruhEdits.anchors(text)) mask.fill('_',span.start,span.end);
    const safe=mask.join('');
    const parts=[];
    for (const line of safe.matchAll(/[^\r\n]+|[\r\n]+/gu)) {
      let start=line.index;
      const end=start+line[0].length;
      function emit(stop) {
        const value=safe.slice(start,stop), score=weight(value);
        parts.push([start,text.slice(start,stop),language==='auto' ?
          (score>0 || (!score && BruhEdits.germanText(value,{language}))?'de':'en') : language]);
        start=stop;
      }
      for(const m of line[0].matchAll(/[.!?…]+[”»"’)]*[ \t]+|[;:][ \t]+/gu)) {
        const stop=line.index+m.index+m[0].length;
        if (stop===end) continue;
        const left=safe.slice(start,stop),right=safe.slice(stop,end).split(/[.!?;]/u)[0];
        if (/(?:\d|\b(?:z|b|u|a|usw|ca|dr|mr|mrs|prof|bzw|nr|vgl|inkl|ggf|evtl|e|g|i))\.\s*$/iu.test(left)) continue;
        if (/^[;:]/.test(m[0]) && !(weight(left)*weight(right)<0 && Math.abs(weight(right))>=2)) continue;
        emit(stop);
      }
      emit(end);
    }
    return parts;
  }

  const agreement = {
    ich:['bin','habe','war','kann','werde','muss'],du:['bist','hast','warst','kannst','wirst','musst'],
    er:['ist','hat','war','kann','wird','muss'],wir:['sind','haben','waren','können','werden','müssen'],
    ihr:['seid','habt','wart','könnt','werdet','müsst']
  };
  agreement.es=agreement.er;
  const forms=Object.values(agreement);
  const title=s=>s[0].toUpperCase()+s.slice(1);
  // Conservative evidence of a finished clause before a new subject.
  // A bare common noun may introduce a relative clause ("the film I love").
  const namedObject=/^(?:i|we|you|they|he|she) +(?:(?:really|absolutely|just|already|recently) +){0,2}(?:(?:love|like|hate)[sd]?|enjoy(?:s|ed)?|prefers?|watch(?:es|ed)?|saw|finished|visited|read|played) +(.+)$/iu;
  const nameOrPronoun=/^(?:it|him|her|them|(?:\p{Lu}[\p{L}\d’'-]+)(?: +\p{Lu}[\p{L}\d’'-]+){0,4})$/u;
  const completeDescription=/\b(?:is|are|was|were|has been|have been|it['’]s|that['’]s|they['’]re|he['’]s|she['’]s)\s+[^,;.!?]{1,100}\bever +(?:made|written|built|created|produced|released|seen|played|read|filmed|recorded|published|invented|designed)$/iu;
  function finishedEnglishClause(left) {
    const object=namedObject.exec(left)?.[1];
    if (object && !/^(?:the|a|an|every|any|all|what|who|how|where|when|that|this)\b/iu.test(object) &&
        nameOrPronoun.test(object)) return true;
    return completeDescription.test(left);
  }

  // Look for a complete predicate before a new independent clause. A pronoun
  // alone is insufficient ("the book I love", "I know I need help").
  function englishBoundaries(text,suggest) {
    const next=/()[ \t]+(?=(?:I|i|we|you|they|he|she|it) +(?:hate|love|like|think|believe|feel|want|need|hope|wish|prefer|know|guess|mean|agree|remember|understand|can|will|should|would|could|have|has|had|am|are|is|was|were|do|does|did|don['’]?t|doesn['’]?t|can['’]?t|just|really|still|also|never|always)\b)/dgiu;
    const predicate=/\b(?:is|are|was|were|looks?|seems?|sounds?|feels?|became|gets?|got|went|works?|worked|failed|finished|ended|stopped|did|does|has|have|had|can|could|would|should|will)\b/iu;
    const ending=/\b(?:good|bad|awful|evil|terrible|horrible|amazing|great|fantastic|nice|cool|wrong|right|sad|crazy|insane|ridiculous|true|false|ready|fine|happy|upset|angry|tired|sorry|sick|difficult|easy|hard|impossible|important|broken|done|okay|ok|enough|better|worse|well|slow|fast|annoying|weird|perfect|different|real|finished|failed|worked|works|stopped|over|late|funny|unfair|awesome|beautiful|interesting|expensive|unacceptable)$/iu;
    let last=0;
    for(const m of text.matchAll(next)) {
      const left=text.slice(last,m.index).split(/[.!?;:\n]/u).at(-1).trim();
      const complete=ending.test(left) && predicate.test(left) && left.split(/\s+/u).length>=2;
      if (!complete && !finishedEnglishClause(left)) continue;
      if (/^(?:if|although|when|while|because|unless|as soon as|even though|since|once|whenever)\b[^,]*$/iu.test(left) ||
          /\b(?:how|as|so|too) +\w+$/iu.test(left) || /\b(?:only|the|a|an|every|any) +(?:evil|wrong|right|work|works|late|well)$/iu.test(left)) continue;
      suggest(m,1,'.','punctuation','These are independent statements. Put a period between them.',
        'Hier stehen zwei selbstständige Aussagen. Trenne sie durch einen Punkt.');
      last=m.index+m[0].length;
      const initial=text[last];
      if (/[a-z]/u.test(initial)) {
        const first=/[a-z]/dyu;
        first.lastIndex=last;
        suggest(first.exec(text),0,initial.toUpperCase(),'capitalization','Capitalize the new sentence.',
          'Schreibe den neuen Satzanfang groß.');
      }
    }
    const clause=text.slice(last).trim();
    const statement=/^(?:[a-z]+ +){1,16}(?:is|are|was|were|has|have|had|looks?|seems?|works?|worked|feels?|sounds?|needs?|wants?|likes?|loves?|hates?|makes?|failed|finished) +\p{L}/iu;
    if ((last || statement.test(clause)) && !/^(?:who|what|when|why|which|how|where|if|unless|because|can|could|should|would|do|does|did|is|was|will|are|have|has|were|please tell me (?:why|how))\b/iu.test(clause) &&
        !/\b(?:a|the|to|of|if|and|or|but|that|with|for|in|at|on|from|because|is|was|are|were|have|has|can|could|will|would|should)$/iu.test(clause)) {
      const end=/(?<=\p{L})()(?=[ \t]*$)/du.exec(text);
      if (end) suggest(end,0,'.','punctuation','End the statement with a period.','Setze am Satzende einen Punkt.');
    }
  }

  function rules(text,lang,explain) {
    const out=[];
    const german=explain==='de' || (explain!=='en' && lang==='de');
    function suggest(m,i,after,kind,why,warum) {
      const before=m[i],start=m.indices[i][0];
      if (before!==after) out.push({start,end:start+before.length,before,after,kind,why:german?warum:why,source:'Rule'});
    }
    function rule(pattern,replacement,why,warum,kind='grammar') {
      for (const m of text.matchAll(pattern)) {
        let value=typeof replacement==='function'?replacement(m):replacement;
        if (value && /^\p{Lu}/u.test(m[1])) value=title(value);
        if (value!==undefined) suggest(m,1,value,kind,why,warum);
      }
    }
    rule(/\b(?:the|an|and|to|is|der|die|und|ist|ein|eine)\b( +(?:the|an|and|to|is|der|die|und|ist|ein|eine))\b/dgiu,
      m=>m[0].trim().toLowerCase().split(/ +/)[0]===m[1].trim().toLowerCase()?'':undefined,
      'Remove the repeated word.','Entferne das doppelte Wort.');
    if (lang==='de') {
      for (const m of text.matchAll(/\b(ich|du|er|es|wir|ihr) +(\p{L}+)(?!\p{L})/dgiu)) {
        const subject=m[1].toLowerCase(),verb=m[2];
        const idx=forms[0].findIndex((_,i)=>forms.some(f=>f[i]===verb));
        if (idx<0 || subject==='ihr' || /\b(?:und|oder)\b/i.test(text.slice(0,m.index)) ||
            /\b(?:und|oder|dass|weil|ob|wenn|als|obwohl|die|den|das|der) +$/iu.test(text.slice(0,m.index))) continue;
        suggest(m,2,agreement[subject][idx],'grammar','Match the verb to the subject.','Das Verb muss zum Subjekt passen.');
      }
      rule(/\b(seit)(?= +ihr +(?:hier|da|alle|auch|noch|schon|fertig|bereit|krank|müde|heute|gestern|zu)\b)/dgiu,'seid','Use the verb “seid” with ihr.','Zu „ihr“ gehört die Verbform „seid“.');
      rule(/(?<=\bihr +)(seit)(?= +(?:sehr|auch|noch|schon|seit|hier|da|fertig|bereit|alle|nicht|gut|toll)\b)/dgiu,'seid','Use the plural verb.','„Seid“ ist die Verbform zu „ihr“.');
      rule(/\b(seid)(?= +(?:gestern|heute|damals|Jahren|Tagen|Wochen|Monaten|dem|einem|einer|\d+)\b)/dgiu,'seit','Use “seit” for elapsed time.','Zeitangaben beginnen mit „seit“.');
      rule(/(?<=\b(?:denke|glaube|hoffe|weiß|finde|meine|sagt|sagte|wusste|dachte|möchte),? +)(das)(?= +(?:ich|wir|du|er|sie|es|ihr|man) +\p{L})/dgiu,'dass','Introduce the content clause with “dass”.','Der Inhaltssatz beginnt mit „dass“.');
      rule(/(?<=\b(?:denke|glaube|hoffe|weiß|finde|meine|sagt|sagte|wusste|dachte|möchte))( +)(?=das (?:ich|wir|du|er|sie|es|ihr|man) +\p{L})/dgiu,', ','Separate the content clause.','Vor dem Inhaltssatz steht ein Komma.','punctuation');
      rule(/\b(wen)(?= +(?:ich|du|wir|er|sie|es|ihr) +(?:Zeit|Lust|Hunger|heute|morgen|gestern|nicht) +\p{L}+)/dgiu,'wenn','Use “wenn” for a condition.','„Wenn“ leitet eine Bedingung ein.');
      rule(/\b(wider)(?= +(?:da|zurück|hier|einmal|funktioniert|online)\b)/dgiu,'wieder','Use “wieder” for repetition.','Eine Wiederholung schreibt man mit „wieder“.');
      rule(/(?<=\b(?:habe|bin|war|hat|haben|ist|sind) +)(gesten)(?= +(?:ein|eine|einen|den|die|das|mit|im|in|zum|zur|nach)\b)/dgiu,'gestern','The time adverb ends in r+n.','Die Zeitangabe heißt „gestern“.','spelling');
      const male='Film|Hund|Mann|Freund|Server|Fehler|Bug|Build|Branch|Code|Computer|Bus|Test|Termin|Tag|Artikel|Bericht';
      const adjective='(?:(?:gut|neu|alt|groß|klein|schön|schnell|lang|kurz|interessant)(?:en|er|em|es|e) +)?';
      rule(new RegExp('(?<=\\b(?:habe|hat|hast|haben|sehe|kaufe|brauche|suche|für|ohne|gegen) +(?:(?:gesten|gestern|heute|morgen|schon|noch|gerade|auch) +)?)(ein|kein|mein|dein)(?= +'+adjective+'(?:'+male+')\\b)','dgiu'),
        m=>m[1]+'en','Masculine direct objects take the accusative.','Das männliche Objekt steht im Akkusativ.');
      rule(new RegExp('(?<=\\b(?:mit|bei|von|aus|zu|nach) +)(ein|einen|den)(?= +'+adjective+'(?:'+male+'|Kind|Auto|Buch|Haus|Projekt|Ticket|Backend)\\b)','dgiu'),
        m=>m[1].toLowerCase()==='den'?'dem':'einem','This preposition takes the dative.','Diese Präposition verlangt den Dativ.');
      rule(/(?<=\b(?:mit|bei|von|aus|zu) +)(die|eine)(?= +(?:Frau|Freundin|Katze|Bahn|Schule|Arbeit|Familie|Firma|Datei|Anwendung)\b)/dgiu,
        m=>m[1].toLowerCase()==='die'?'der':'einer','Use the feminine dative.','Hier steht der weibliche Dativ.');
      rule(new RegExp('(?<=\\b(?:einen|einem|dem|meinem|meinen|deinen|deinem) +)((?:gut|neu|alt|groß|klein|schön|schnell|lang|kurz)(?:er|em|es|e))(?= +(?:'+male+'|Auto|Kind|Haus|Buch)\\b)','dgiu'),
        m=>m[1].replace(/e[rsm]?$/u,'en'),'Use the adjective ending -en.','Das Adjektiv endet hier auf -en.');
      rule(/(?<=\b(?:weil|dass|obwohl|wenn) +(?:ich|er|sie|es|wir|du|ihr) +)((?:bin|ist|sind|bist|seid|war|waren) +(?:sehr +)?(?:müde|krank|fertig|bereit|glücklich|traurig|zu Hause))(?=[.!?,]| *$)/dgiu,
        m=>m[1].replace(/^(\S+) +(.+)$/u,'$2 $1'),'Move the finite verb to the end of the subordinate clause.','Im Nebensatz steht das finite Verb am Ende.');
      rule(/(?<=\b(?:wenn|weil|obwohl|falls|bevor) +[^,.!?]{2,100}\b(?:bin|bist|ist|sind|seid|habe|hat|hast|haben|kommt|kommst|geht|kann|kannst|wird|war))( +)(?=(?:bin|ist|sind|habe|hat|haben|kann|werde|wird|gehe|komme|bleibe|muss|dann) +)/dgiu,
        ', ','End the introductory clause with a comma.','Trenne den vorangestellten Nebensatz mit einem Komma.','punctuation');
      for(const m of text.matchAll(/\b([a-z]+)\b/dgu)) {
        if (tech.has(m[1]) || /^(?:film|zeit|tag|abendessen|welt|problem|idee)$/.test(m[1]))
          suggest(m,1,title(m[1]),'capitalization','Capitalize this German noun.','Dieses Nomen schreibt man groß.');
      }
      if (/^\s*(?:der|die|ein|eine) +\p{L}+ +(?:ist|sind|war|hat|haben|läuft|funktioniert) +.+\p{L}\s*$/iu.test(text))
        rule(/(?<=\p{L})()(?= *$)/dgu,'.','End the statement with a period.','Schließe den Aussagesatz mit einem Punkt ab.','punctuation');
      if (/^\s*(?:kannst du|könnt ihr|kann ich|hast du|wie kann ich|wo ist|warum ist|was ist) +.+\p{L}\s*$/iu.test(text))
        rule(/(?<=\p{L})()(?= *$)/dgu,'?','End the question with a question mark.','Fragen enden mit einem Fragezeichen.','punctuation');
    } else {
      englishBoundaries(text,suggest);
      rule(/(?<=^(?:he|she|it) +)(don['’]?t|haven['’]?t|aren['’]?t)(?= +[a-z])/dgiu,
        m=>({dont:"doesn't",havent:"hasn't",arent:"isn't"}[m[1].toLowerCase().replace(/['’]/u,'')]),
        'Match the contracted auxiliary to the singular subject.','Passe die Kurzform an das Subjekt im Singular an.');
      rule(/(?<=^(?:they|we|you) +)(doesn['’]?t|hasn['’]?t|isn['’]?t)(?= +[a-z])/dgiu,
        m=>({doesnt:"don't",hasnt:"haven't",isnt:"aren't"}[m[1].toLowerCase().replace(/['’]/u,'')]),
        'Match the auxiliary to the pronoun.','Passe das Hilfsverb an das Pronomen an.');
      rule(/(?<=^(?:my|the|our|your|their|these|those) +(?:friends|parents|kids|children|people|users|tests|files|results|changes|models|rules|settings|updates|servers|issues|problems) +)(is|was|has|does)\b/dgiu,
        m=>({is:'are',was:'were',has:'have',does:'do'}[m[1].toLowerCase()]),
        'A plural subject needs a plural verb.','Das Subjekt steht im Plural. Passe das Verb an.');
      rule(/(?<=\b(?:did|didn['’]?t|does|doesn['’]?t|don['’]?t|cannot|can['’]?t|should|would|must|could) +)(went|saw|wrote|did|took|ate|gave|broke|chose|goes|likes|works|wants|knows|needs|runs|makes|looks|uses)\b/dgu,
        m=>({went:'go',saw:'see',wrote:'write',did:'do',took:'take',ate:'eat',gave:'give',broke:'break',chose:'choose',goes:'go'}[m[1]]||m[1].slice(0,-1)),
        'Use the base verb after this auxiliary.','Nach diesem Hilfsverb steht die Grundform.');
      rule(/\b(teh|thier|becuase|definately|seperate|recieve|wich|alot|grammer|wierd|untill|tommorow|presistent|corrwct|algorythm|puncuation)\b/dgiu,
        m=>({teh:'the',thier:'their',becuase:'because',definately:'definitely',seperate:'separate',recieve:'receive',wich:'which',alot:'a lot',grammer:'grammar',wierd:'weird',untill:'until',tommorow:'tomorrow',presistent:'persistent',corrwct:'correct',algorythm:'algorithm',puncuation:'punctuation'}[m[1].toLowerCase()]),
        'Use the standard spelling here.','Verwende hier die übliche Schreibweise.','spelling');
      if (/^\s*please +(?:check|tell|send|read|review|try|help) +.+\p{L}\s*$/iu.test(text))
        rule(/(?<=\p{L})()(?= *$)/dgu,'.','End the request with a period.','Schließe die Bitte mit einem Punkt ab.','punctuation');
      rule(/^\s*([a-z]+)(?![\p{L}\d_])/dgu,m=>title(m[1]),'Capitalize the sentence opening.','Schreibe den Satzanfang groß.','capitalization');
      rule(/(?<=^(?:[Hh]e|[Ss]he|[Ii]t) +)(are|have|do|go|work|need|want|like|look|run|make|think|say|know|seem|use|play|write|read|try|watch|study)(?= |[.!?]|$)/dgu,
        m=>({are:'is',have:'has',do:'does',go:'goes',were:'was',try:'tries',watch:'watches',study:'studies'}[m[1]]||m[1]+'s'),
        'Use the third-person singular verb.','Die dritte Person Singular braucht die passende Verbform.');
      rule(/(?<=^(?:[Ww]e|[Tt]hey|[Yy]ou) +)(is|has|does|was|goes|works|needs|wants|likes|looks|runs|makes|thinks|says|knows|seems|uses|plays|writes|reads)\b/dgu,
        m=>({is:'are',has:'have',does:'do',was:'were',goes:'go'}[m[1]]||m[1].slice(0,-1)),
        'Match the verb to the pronoun.','Passe die Verbform an das Pronomen an.');
      rule(/(?<=^i +)(is|are|has)\b/dgiu,m=>m[1]==='has'?'have':'am','Use the first person.','Nutze die erste Person.');
      rule(/\b(a)(?= +(?:[aeio][a-z]+|umbrella|update|hour|honest)\b)/dgiu,m=>/^ (?:one|once|euro|use|user)/i.test(text.slice(m.indices[1][1]))?undefined:'an',
        'Use “an” before a vowel sound.','Vor einem Vokallaut steht „an“.');
      rule(/\b(an)(?= +(?:[bcdfgjklmnpqrstvwxz][a-z]+|user|university|one)\b)/dgu,'a','Use “a” before a consonant sound.','Vor einem Konsonantenlaut steht „a“.');
      rule(/\b(your)(?= +(?:going to|welcome|absolutely right|very good at|doing well|not alone)\b)/dgiu,"you're",'Use “you’re” for “you are”.','„You’re“ steht für „you are“.');
      rule(/\b(their|there)(?= +(?:going to|already here|not ready|very happy|doing well)\b)/dgiu,"they're",'Use “they’re” for “they are”.','„They’re“ steht für „they are“.');
      rule(/(?<=\b(?:better|worse|more|less|faster|slower|bigger|smaller) +)(then)\b/dgiu,'than','Use “than” in comparisons.','Bei Vergleichen steht „than“.');
      rule(/(?<=\b(?:have|has|had) +)(went|saw|wrote|did|took|ate|gave|broke|chose)\b/dgu,
        m=>({went:'gone',saw:'seen',wrote:'written',did:'done',took:'taken',ate:'eaten',gave:'given',broke:'broken',chose:'chosen'}[m[1]]),
        'Use the past participle after have.','Nach „have“ steht das Partizip.');
    }
    return out.sort((a,b)=>Number(a.kind==='capitalization')-Number(b.kind==='capitalization'));
  }
  function normalize(edit) {
    const {before,after}=edit;
    if (edit.kind==='dictionary') return edit;
    if (before.toLowerCase()===after.toLowerCase()) edit.kind='capitalization';
    else if (edit.kind==='grammar' && before.replace(/[\s.,!?-]/gu,'').toLowerCase()===
             after.replace(/[\s.,!?-]/gu,'').toLowerCase()) edit.kind='punctuation';
    return edit;
  }

  function parse(text,response,prefs,spell,parts) {
    const spans=BruhEdits.anchors(text,prefs.dictionary);
    for(const m of text.matchAll(/[\p{L}\d_]+/gu)) {
      if (loan.test(m[0]) || /[a-z][A-Z]|\d|_/u.test(m[0]) || /^[A-Z]{2,}$/u.test(m[0]))
        spans.push({start:m.index,end:m.index+m[0].length,technical:true});
    }
    for(const m of text.matchAll(/\b(?:[\w-]+\.)+[a-z]{2,}\b(?:\/\S*)?/gu)) {
      spans.push({start:m.index,end:m.index+m[0].length});
    }
    const proof=response.proof || {};
    const known=new Set(proof.known || []);
    const accepted=[];
    const overlaps=(a,b)=>a.start<b.end && b.start<a.end;
    function add(edit) {
      if (edit.skip || text.slice(edit.start,edit.end)!==edit.before || (edit.before===edit.after && edit.kind!=='dictionary')) return;
      if (edit.kind!=='dictionary' && spans.some(s=>overlaps(s,edit))) return;
      if (accepted.some(a=>overlaps(a,edit) || (!a.before && !edit.before && a.start===edit.start))) return;
      accepted.push(normalize(edit));
    }
    for (const edit of BruhEdits.dictionaryEdits(spans.filter(s=>s.rule),prefs.explain==='de' ||
      (prefs.explain!=='en' && parts[0]?.[2]==='de'))) add(edit);
    for (const [offset,fragment,language] of parts) {
      if (!fragment.trim() || !/\p{L}/u.test(fragment)) continue;
      const end=offset+fragment.length;
      const inside=e=>offset<=e.start && e.end<=end;
      const shift=(e,delta)=>({...e,start:e.start+delta,end:e.end+delta});
      const words=spell.filter(e=>inside(e) && (!known.has(e.start) || e.before.toLowerCase()===e.after.toLowerCase()))
        .map(e=>shift(e,-offset));
      const basic=BruhEdits.parse(fragment,{edits:[]},{...prefs,language,dictionary:[]},words);
      const extras=rules(fragment,language,prefs.explain);
      const protectedEnd=spans.some(s=>s.end===end && !s.technical && !s.replacement);
      if (protectedEnd) {
        for(const e of [...basic,...extras]) if(e.start===fragment.length && !e.before) e.skip=true;
      }

      // Combine a first-word fix and its new capital into a single rejection.
      for (const item of extras) {
        const opening=extras.find(e=>e.kind==='capitalization' && e.start===item.start);
        if (opening && item.kind!=='capitalization' && item.after && /^[a-z]/u.test(item.after))
          item.after=title(item.after);
      }
      for(const item of extras) add(shift(item,offset));
      const model=(proof.suggestions || []).filter(inside);
      for(const item of basic) {
        if(item.kind==='dictionary') continue;
        if (item.kind==='spelling' && item.before.toLowerCase()===item.after.toLowerCase() &&
            model.some(e=>e.start===item.start+offset && e.source==='GECToR' && e.kind!=='capitalization')) continue;
        add(shift(item,offset));
      }
      for(const item of model.sort((a,b)=>Number(b.source==='GECToR')-Number(a.source==='GECToR'))) {
        if(!['grammar','spelling','capitalization'].includes(item.kind) ||
           !/^\p{L}{1,48}$/u.test(item.after) || !/^\p{L}+$/u.test(item.before) ||
           !Number.isInteger(item.start) || !Number.isInteger(item.end) ||
           tech.has(item.before.toLowerCase()) ||
           (item.before[0]!==item.before[0].toLowerCase() && item.after[0]===item.after[0].toLowerCase()) ||
           /[\p{L}\d_'’/-]/u.test((text[item.start-1]||'')+(text[item.end]||''))) continue;
        const german=prefs.explain==='de' || (prefs.explain!=='en' && language==='de');
        const why=item.source==='Hunspell' ? (german?'Vorschlag aus dem lokalen Wörterbuch.':'Suggested by the local dictionary.') :
          (german?'Das lokale Modell empfiehlt diese Form im Satz.':'The local model suggests this form in context.');
        add({...item,why});
      }
    }
    return accepted.sort((a,b)=>a.start-b.start || a.end-b.end).map((e,i)=>({...e,id:i+1}));
  }
  globalThis.BruhProof=Object.freeze({split,parse});
})();
