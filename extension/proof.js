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
    return out;
  }
  function normalize(edit) {
    const {before,after}=edit;
    if (edit.kind==='dictionary') return edit;
    if (before.toLowerCase()===after.toLowerCase()) edit.kind='capitalization';
    else if (edit.kind==='grammar' && before.replace(/[\s.,!?-]/gu,'').toLowerCase()===
             after.replace(/[\s.,!?-]/gu,'').toLowerCase()) edit.kind='punctuation';
    if (edit.parts?.length && edit.parts.every(p=>p.before.toLowerCase()===p.after.toLowerCase())) {
      edit.depends='capitalization';
      for(const part of edit.parts) part.kind='capitalization';
    }
    // Keep an inserted sentence boundary independent of its initial capital.
    if (edit.kind==='punctuation' && after.startsWith('. ') && /\p{Ll}/u.test(before)) {
      const first=before.search(/\p{Ll}/u);
      edit.depends='capitalization';
      edit.unpatched=after.replace(/\p{Lu}/u,c=>c.toLowerCase());
      edit.parts=[{start:edit.start+first,end:edit.start+first+1,before:before[first],
        after:before[first].toUpperCase(),kind:'capitalization',why:edit.why}];
    } else if (['grammar','spelling'].includes(edit.kind) && /^\p{Ll}/u.test(before) && /^\p{Lu}/u.test(after)) {
      edit.depends='capitalization';
      edit.unpatched=after[0].toLowerCase()+after.slice(1);
      edit.parts=[{start:edit.start,end:edit.start+1,before:before[0],after:before[0].toUpperCase(),
        kind:'capitalization',why:edit.why}];
    }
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
      const shift=(e,delta)=>({...e,start:e.start+delta,end:e.end+delta,parts:e.parts?.map(p=>shift(p,delta))});
      const words=spell.filter(e=>inside(e) && (!known.has(e.start) || e.before.toLowerCase()===e.after.toLowerCase()))
        .map(e=>shift(e,-offset));
      const basic=BruhEdits.parse(fragment,{edits:[]},{...prefs,language,dictionary:[]},words);
      const extras=rules(fragment,language,prefs.explain);
      const protectedEnd=spans.some(s=>s.end===end && !s.technical && !s.replacement);
      if (protectedEnd) {
        for(const e of [...basic,...extras]) if(e.start===fragment.length && !e.before) e.skip=true;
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
