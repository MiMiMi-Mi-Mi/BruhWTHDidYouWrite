const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
require('../extension/edits.js');
require('../extension/spell.js');
const {parse,compose}=QuillEdits;
const input='gestern wurde erklärt wie man ein neues plugin entwickelt in java und eine neue datei erstellt der browsr den wir nutzten ist Firefox Browser';
const expected='Gestern wurde erklärt, wie man ein neues Plugin in Java entwickelt und eine neue Datei erstellt. Der Browser, den wir nutzten, ist Firefox Browser.';
function check(text,prefs={},response={edits:[]},spell=[]) {
  return compose(text,parse(text,response,prefs,spell).map(e=>({...e,enabled:true})));
}
test('German technical prose with automatic language and explicit German',()=>{
  const lists=Object.fromEntries(['en','de'].map(k=>[k,fs.readFileSync(__dirname+'/../extension/lexicons/'+k+'.txt','utf8')]));
  for (const language of ['auto','de']) {
    const prefs={language};
    const spell=QuillSpell.check(input,prefs,lists);
    assert.deepEqual(spell.map(e=>[e.before,e.after]),[['browsr','Browser']]);
    assert.equal(check(input,prefs,{edits:[]},spell),expected);
    assert.equal(check(input,prefs),expected);
    assert.equal(check(expected,prefs),expected);
  }
});
test('Reject the observed erroneous infinitive and avoid duplicate punctuation',()=>{
  const edits=[{before:'wie man ein neues plugin entwickelt',after:'wie man ein neues Plugin entwickeln',kind:'spelling',why:'Verb'},
    {before:'erklärt',after:'erklärt,',kind:'grammar',why:'Comma'}];
  assert.equal(check(input,{}, {edits}),expected);
});
test('Do not split a direct object or change code, links, user terms or English',()=>{
  for (const text of ['Er schreibt das Buch, das wir nutzten, ist aber noch nicht fertig.',
    'Ich kenne `plugin in java` und https://example.com/plugins.',
    'Ich verwende plugin und java.', 'The man and the man behind the plugin.']) {
    assert.equal(check(text,{dictionary:['plugin','java'].map(word=>({word,rule:'protect'}))}),text);
  }
  assert.equal(check(input,{language:'en'}),input);
});
test('German changes generalize across clauses and line breaks',()=>{
  assert.equal(check('gestern habe ich erfahren wie wir das frontend entwickeln.\nDas Programm das ich nutzte war GitHub.'),
    'Gestern habe ich erfahren, wie wir das Frontend entwickeln.\nDas Programm, das ich nutzte, war GitHub.');
  assert.equal(check('Wir wissen wie man ein programm entwickelt in python.'),
    'Wir wissen, wie man ein Programm in Python entwickelt.');
});
test('Repair German casing on a rewrite and respect protected words',()=>{
  const prefs={mode:'rewrite',dictionary:[{rule:'protect',word:'plugin'}]};
  const rewrite=expected.replace('Gestern','gestern').replace('Plugin','plugin');
  assert.equal(check(input,prefs,{rewrite,why:'Style'}),expected.replace('Plugin','plugin'));
  assert.throws(()=>check(input,prefs,{rewrite:expected,why:'Style'}));
});
test('Concise preserves attribution only when both the noun and value match',()=>{
  const prefs={mode:'rewrite',style:'Concise',language:'de'};
  const draft='Der Browser, den wir nutzten, ist Firefox Browser.';
  const edit=rewrite=>check(draft,prefs,{rewrite,why:'Shorter.'});
  assert.equal(edit('Der Browser ist Firefox Browser.'),'Als Browser haben wir Firefox Browser genutzt.');
  assert.equal(edit('Der Browser ist Chromium.'),'Der Browser ist Chromium.');
  const rewrite='Der Browser ist Firefox Browser.';
  assert.equal(check(input,prefs,{rewrite,why:'Shorter.'}),'Als Browser haben wir Firefox Browser genutzt.');
});
