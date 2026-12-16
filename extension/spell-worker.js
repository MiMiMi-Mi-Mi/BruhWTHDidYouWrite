// One selection, one short-lived worker. Only packaged resources are loaded.
'use strict';
importScripts('edits.js','spell.js');
self.onmessage = async ({data}) => {
  try {
    const {text,language,explain,protected:terms} = data;
    const languages = ['de','en'].includes(language) ? [language] : ['en','de'];
    if (QuillEdits.germanText(text,{language})) languages.push('de-case');
    const entries = await Promise.all(languages.map(async lang=>{
      const response=await fetch('lexicons/'+lang+'.txt');
      if (!response.ok) throw new Error('Missing local dictionary');
      return [lang,await response.text()];
    }));
    self.postMessage(QuillSpell.check(text,{language,explain},Object.fromEntries(entries),terms));
  } catch {
    self.postMessage(null);
  }
};
