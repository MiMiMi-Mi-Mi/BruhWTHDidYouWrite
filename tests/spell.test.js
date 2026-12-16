const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
require('../extension/spell.js');
require('../extension/edits.js');
const lists=Object.fromEntries(['en','de'].map(k=>[k,fs.readFileSync(path.join(__dirname,'../extension/lexicons',k+'.txt'),'utf8')]));
const {parse,compose,validate,protectedWords}=QuillEdits;
const check=(text,prefs={})=>QuillSpell.check(text,prefs,lists,protectedWords(text,prefs.dictionary));
const review=(text,model=[],prefs={})=>{
  const spell=check(text,prefs);
  const edits=parse(text,{edits:model},prefs,spell).map(e=>({...e,enabled:true}));
  const output=compose(text,edits);
  return {output,edits,spell,missed:validate(text,output,edits,spell)};
};
const edit=(before,after,kind='spelling')=>({before,after,kind,why:'test'});
test('The dictionary catches a transposition with no model suggestions',()=>{
  const text="The Bruhwthdidyouwrite sample contains a difefrent typo.";
  const {output,spell,missed}=review(text);
  assert.equal(output,text.replace('difefrent','different').replace('Bruhwthdidyouwrite','BruhWTHDidYouWrite'));
  assert.equal(spell[0].before,'difefrent');
  assert.match(spell[0].why,/Swap/);
  assert.equal(missed,0);
});
test('Independent English mistakes and German umlauts, inflections and case',()=>{
  assert.equal(review('teh problme recieve spellling developement',[],{language:'en'}).output,'the problem receive spelling development');
  assert.equal(review('Ich ahbe einen Fehelr gemahct.',[],{language:'de'}).output,'Ich habe einen Fehler gemacht.');
  assert.equal(review('Ich ahbe Bäume gesehen.').output,'Ich habe Bäume gesehen.');
});
test('Known words, protected words, names, links, identifiers, and code stay intact',()=>{
  const text='https://a.com/difefrent `recieve` firstName abc@example.org idk bruh NASA Firefox OpenBSD. A difefrent problem.';
  assert.equal(review(text,[],{dictionary:[{word:'difefrent',rule:'protect'}]}).output,text);
  assert.equal(check('A difefrent error.',{mode:'rewrite'}).length,0);
});
test('Repeated words, emoji and prior length changes preserve position',()=>{
  const text='🚀 difefrent, difefrent.';
  const {output,missed,edits,spell}=review(text,[edit('difefrent','different')]);
  assert.equal(edits.length,2);
  assert.equal(output,'🚀 different, different.');
  assert.equal(missed,0);
  assert.equal(validate(text,text,[],spell),2);
  edits[1].enabled=false;
  edits[1].rejected=true;
  assert.equal(validate(text,compose(text,edits),edits,spell),0);
});
test('A wider grammar edit retaining the typo is patched once',()=>{
  const {output,edits,missed}=review('A difefrent colors.',[edit('A difefrent colors','A difefrent color','grammar')]);
  assert.equal(output,'A different color.');
  assert.equal(edits.length,1);
  assert.equal(missed,0);
});
test('Contextual corrections win, stale word offsets are ignored',()=>{
  const text='difefrent colors';
  assert.equal(review(text,[edit('difefrent','recurring')]).output,'recurring colors');
  assert.deepEqual(parse(text,{edits:[]},{},[{...check(text)[0],start:1}]),[]);
});
test('The per-check search and proposal counts are bounded',()=>{
  const text='difefrent '.repeat(350);
  assert.equal(check(text).length,64);
  assert.equal(check(text+'a'.repeat(600)).length,0);
});
