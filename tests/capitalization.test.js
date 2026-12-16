const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
require('../extension/edits.js');
require('../extension/spell.js');
const lists = Object.fromEntries(['de','en','de-case'].map(lang =>
  [lang,fs.readFileSync(__dirname+'/../extension/lexicons/'+lang+'.txt','utf8')]));

function check(text,language='auto',kind='spelling') {
  const prefs={language,mode:'proofread'};
  const candidates=QuillSpell.check(text,prefs,lists);
  const edits=QuillEdits.parse(text,{edits:[]},prefs,candidates);
  return QuillEdits.compose(text,edits.map(e=>({...e,enabled:e.kind===kind})));
}
for (const expected of [
  'Ich gehe heute mit meinem Hund in den Park. Danach fahre ich mit dem Bus zur Schule.',
  'Ich habe einen Termin beim Arzt. Danach gehe ich ins Kino.',
  'Guten Morgen, ich liebe Tiere. Beim Lesen höre ich Musik.',
  'Der schnelle braune Fuchs springt über den faulen Hund.',
  'Ich möchte heute Abend mit meinen Freunden ins Restaurant gehen.',
  'Ich liebe Blumen. Morgen essen wir zusammen.',
]) test(expected,()=>{
  for (const language of ['auto','de']) {
    assert.equal(check(expected.toLowerCase(),language),expected);
    assert.equal(check(expected,language),expected);
  }
});
test('Grammar alone leaves casing unchanged',()=>{
  const text='ich habe einen termin beim arzt.';
  assert.equal(check(text,'de','grammar'),text);
});
test('Abbreviations, code and URLs stay intact',()=>{
  const text='Ich habe z. B. ein neues Handy. Das ist `buch` auf https://example.com/hund';
  assert.equal(check(text),text);
});
test('English words with German noun equivalents stay lowercase',()=>{
  const text='My dog is in the park.';
  assert.equal(check(text,'en'),text);
});
