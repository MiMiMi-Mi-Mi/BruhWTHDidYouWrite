// One selection, one short-lived worker. Only packaged resources are loaded.
'use strict';
importScripts('edits.js','spell.js');
self.onmessage = async ({data}) => {
  try {
    const {text,language,explain,parts,protected:terms} = data;
    const languages = ['de','en'];
    if (parts.some(p=>p[2]==='de')) languages.push('de-case');
    const entries = await Promise.all(languages.map(async lang=>{
      const response=await fetch('lexicons/'+lang+'.txt');
      if (!response.ok) throw new Error('Missing local dictionary');
      return [lang,await response.text()];
    }));
    const lists=Object.fromEntries(entries);
    const indexed={en:BruhSpell.index(lists.en),de:BruhSpell.index(lists.de)};
    const edits=[];
    for (const [offset,fragment,lang] of parts) {
      for (const e of BruhSpell.check(fragment,{language:lang,explain},lists,terms,indexed))
        edits.push({...e,start:e.start+offset,end:e.end+offset});
    }
    self.postMessage(edits.slice(0,128));
  } catch {
    self.postMessage(null);
  }
};
