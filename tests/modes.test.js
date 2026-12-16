const test=require('node:test');
const assert=require('node:assert/strict');
require('../extension/edits.js');

function modes(text,model=[],prefs={}) {
  const edits=QuillEdits.parse(text,{edits:model},{language:'en',...prefs});
  const apply=k=>QuillEdits.compose(text,edits.map(e=>({...e,enabled:!k || k===e.kind})));
  return [apply('spelling'),apply('grammar'),apply()];
}
const fix=(before,after,kind='spelling')=>({before,after,kind,why:'Model response.'});

test('A mixed phrase uses independent offsets for typos, agreement and punctuation',()=>{
  const text='It realy work';
  for(const kind of ['spelling','grammar']) {
    assert.deepEqual(modes(text,[fix(text,'It really works.',kind)]),
      ['It really work','It realy works.','It really works.']);
  }
});
test('Grammar stays out of spelling even if the model labels it incorrectly',()=>{
  for (const [before,after] of [['runs','run'],['he go','he goes'],['its',"it's"],['well','we’ll'],
      ['the choice','a choice'],['to','too'],['form','from'],['I walk','I walk.']]) {
    assert.deepEqual(modes(before,[fix(before,after)]),[before,after,after]);
  }
});
test('Preserve possessives, protected names and literal text',()=>{
  const text="Its tail has its own color. The team chose its new name. Read `its still good` or https://example.org/hes.";
  assert.deepEqual(modes(text),[text,text,text]);
  const literal='hes already here';
  assert.deepEqual(modes(literal,[],{dictionary:[{word:'hes',rule:'protect'}]}),[literal,literal,literal]);
});
test('Adverbs, contractions and boundaries remain grammatical suggestions on new sentences',()=>{
  const text='We tried it nevertheless she stayed even though it was expensive we still agreed';
  const after='We tried it. Nevertheless, she stayed. Even though it was expensive, we still agreed.';
  assert.deepEqual(modes(text),[text,after,after]);
  assert.deepEqual(modes(after),[after,after,after]);
});
test('Hyphenate a compound modifier without changing literal physical levels',()=>{
  const text='The surface level rose. A surface level analysis missed that.';
  const after='The surface level rose. A surface-level analysis missed that.';
  assert.deepEqual(modes(text),[text,after,after]);
});
test('Punctuation stays in Grammar and is stable after Apply',()=>{
  for (const [language,input,expected] of [
    ['de','Ich hoffe dass du kommst','Ich hoffe, dass du kommst.'],
    ['de','Wir bleiben hier weil es regnet','Wir bleiben hier, weil es regnet.'],
    ['de','Ich lese die E Mail und die PDF Datei','Ich lese die E-Mail und die PDF-Datei.'],
    ['en','However we need a long term plan','However, we need a long-term plan.'],
    ['en','It is late ,we know.It is a full - time job','It is late, we know. It is a full-time job.'],
    ['en','We like tea,coffee and water .','We like tea, coffee and water.'],
    ['de','Wir gehen nach Hause\nIch bin müde','Wir gehen nach Hause.\nIch bin müde.']
  ]) {
    assert.deepEqual(modes(input,[],{language}),[input,expected,expected]);
    assert.deepEqual(modes(expected,[],{language}),[expected,expected,expected]);
  }
});
test('Punctuation preserves literals, fragments and protected terms',()=>{
  for (const text of ['3.14 and 1,23.','The long term','Do we know why','Open example.com or https://example.org/a,b',
    'Read \x60a,b\x60 and a@b.com.','A well known fact?','We saw the full quality report.','Version 1.0.3','A,B']) {
    assert.deepEqual(modes(text,[],{dictionary:[{word:'A,B',rule:'protect'}]}),[text,text,text]);
  }
});
test('No duplicated punctuation when the model also supplies it',()=>{
  const text='Ich hoffe dass du kommst';
  const after='Ich hoffe, dass du kommst.';
  assert.deepEqual(modes(text,[fix('hoffe','hoffe,'),fix('kommst','kommst.')],{language:'de'}),[text,after,after]);
});
