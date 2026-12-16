const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/edits.js');
require('../extension/spell.js');
const {parse, compose, protectedWords} = globalThis.QuillEdits;
const fix = (before,after,occurrence=0) => ({before,after,kind:'spelling',why:'Typo',occurrence});
const enabled = edits => edits.map(e => ({...e,enabled:true}));
const apply = (text,response,prefs={}) => compose(text,enabled(parse(text,response,prefs)));

test('Offsets account for Unicode and repeated terms, toggles preserve untouched text', () => {
  const text='🚄 groß teh, teh!';
  const edits=enabled(parse(text,{edits:[fix('teh','the',1),fix('groß','Groß')]},{}));
  assert.equal(compose(text,edits),'🚄 Groß teh, the!');
  edits[0].enabled=false;
  assert.equal(compose(text,edits),'🚄 groß teh, the!');
});

test('Reject malformed, overlapping, invented or ambiguous offsets',()=>{
  for(const edits of [[fix('x','y')],[fix('a','b',-1)],[fix('a','b',2)],[null],
    [fix('ab','bc'),fix('b','c')],[fix('a',null)],[fix('a','b\0')]]) {
    assert.throws(()=>parse('abc',{edits},{}));
  }
});

test('Dictionary rules handle casing, punctuation, whole words, and flags',()=>{
  const text='QUILLEX c++ A.b Aab spät später oft';
  const dictionary=[{word:'QuilleX',rule:'prefer',replacement:'QuilleX'},
    {word:'C++',rule:'protect'}, {word:'A.b',rule:'protect'}, {word:'spät',rule:'protect'},
    {word:'oft',rule:'flag'}];
  assert.deepEqual(protectedWords(text,dictionary),['QUILLEX','c++','A.b','spät','oft']);
  const edits=enabled(parse(text,{edits:[fix('c++','no'),fix('später','Später')]},{dictionary}));
  assert.equal(compose(text,edits),'QuilleX c++ A.b Aab spät Später oft');
  assert.equal(edits.at(-1).before,edits.at(-1).after);
});

test('Links, email addresses and source code take precedence over other changes',()=>{
  const text='https://test.org/a. `abc` a@test.org';
  assert.deepEqual(protectedWords(text,[]),['https://test.org/a','`abc`','a@test.org']);
  assert.equal(apply(text,{edits:[fix('abc','bad'),fix('test','x')]},
    {dictionary:[{word:'abc',rule:'prefer',replacement:'xyz'}]}),text);
});

test('Rewrite with anchors, insertions and preferred forms',()=>{
  const prefs={mode:'rewrite',dictionary:[{word:'foo',rule:'prefer',replacement:'Foo'}]};
  const text='foo and `bar`';
  assert.equal(apply(text,{rewrite:'Hi foo, `bar`!',why:'Greeting'},prefs),'Hi Foo, `bar`!');
  assert.throws(()=>apply(text,{rewrite:'foo and bar',why:''},prefs),/protected/);
});

test('Rewrite diff roundtrip includes Unicode, punctuation and long fallback',()=>{
  const prefs={mode:'rewrite'};
  const values=['a   b',' \n 🥹','État.','\nSehr gut!','a '.repeat(1000),'z '.repeat(1000)];
  for (const text of values) for(const rewrite of values) {
    assert.equal(apply(text,{rewrite,why:'Style'},prefs),rewrite);
  }
});

test('Rewrite cannot hide a protected term inside another word',()=>{
  const prefs={mode:'rewrite',dictionary:[{word:'cat',rule:'protect'}]};
  assert.throws(()=>apply('cat',{rewrite:'scatter',why:''},prefs),/protected/);
});

test('German proofreading takes priority over misplaced comma and unrelated substitutions',()=>{
  const text='Hier wachsen Bäume, äume sind imer grün. Dort stehen bäume. Wir lesen s,eine liblings filme.';
  const edits=[fix('s,eine','s, eine'),fix('liblings','Bäume'),fix('bäume','Bäume'),fix('äume','äum')];
  const prefs={mode:'proofread',language:'auto'};
  const de=require('node:fs').readFileSync(require('node:path').join(__dirname,'../extension/lexicons/de.txt'),'utf8');
  const suggestions=QuillSpell.check(text,prefs,{de});
  assert.equal(compose(text,enabled(parse(text,{edits},prefs,suggestions))),
    'Hier wachsen Bäume, Bäume sind immer grün. Dort stehen Bäume. Wir lesen seine Lieblingsfilme.');
  assert.equal(apply('m,ein m,eine d,einem s,eine',{edits:[]}), 'mein meine deinem seine');
  assert.equal(apply('m,eine',{edits:[]},{dictionary:[{word:'m,eine',rule:'protect'}]}),'m,eine');
  assert.equal(apply('Bäume äume',{edits:[fix('äume','Bäume')]}),'Bäume Bäume');
  assert.equal(apply('immer imer',{edits:[fix('imer','immer')]},{language:'en'}),'immer immer');
});

test('English checks fill model omissions without losing paragraphs or protected terms',()=>{
  const text='i press crtl + shift + k when i use the toolbar.\n\nThe chart is ready.\nThe graph is red I know it doesnt match the legend.';
  assert.equal(apply(text,{edits:[]},{language:'auto'}),
    "I press Ctrl+Shift+K when I use the toolbar.\n\nThe chart is ready.\nThe graph is red I know it doesn't match the legend.");
  assert.equal(apply('i think it doesnt work.\nNext.',{edits:[fix('work.\nNext','work.Next')]},
    {language:'en',dictionary:[{word:'doesnt',rule:'protect'}]}),'I think it doesnt work.\nNext.');
  assert.equal(apply('a + b, `i think`',{edits:[]},{language:'en'}),'a + b, `i think`');
});
