const test=require('node:test');
const assert=require('node:assert/strict');
require('../extension/edits.js');
require('../extension/proof.js');

function check(text,options={},proof={},spell=[]) {
  const prefs={language:'auto',mode:'proofread',dictionary:[],...options};
  const parts=BruhProof.split(text,prefs.language);
  assert.equal(parts.map(p=>p[1]).join(''),text);
  const edits=BruhProof.parse(text,{proof},prefs,spell,parts);
  return BruhEdits.compose(text,edits.map(e=>({...e,enabled:true})));
}
test('Mixed-language boundaries preserve UTF-16 offsets, paragraphs and manual overrides',()=>{
  const text='🚀 Ich habe den Bug gefixt. Please check the logs.\r\n\r\nIch habe den Code gereviewt. The build looks good.';
  assert.equal(check(text),text);
  for(const [offset,value,lang] of BruhProof.split(text,'de')){
    assert.equal(text.slice(offset,offset+value.length),value);
    assert.equal(lang,'de');
  }
  assert.deepEqual(BruhProof.split('Ich sage: Please check the logs.').map(p=>p[2]),['de','en']);
});
test('Grammar, case, punctuation and informal German development terms',()=>{
  for(const [input,output] of [
    ['ich habe den bug gefixt','Ich habe den Bug gefixt.'],
    ['kannst du den pull request reviewen','Kannst du den Pull Request reviewen?'],
    ['ich habe das backend geupdated','Ich habe das Backend geupdated.'],
    ['der build ist gefailed weil die dependency fehlt','Der Build ist gefailed, weil die Dependency fehlt.'],
    ['ich habe den branch gepusht. please check the logs','Ich habe den Branch gepusht. Please check the logs.'],
    ['ich habe gesten ein guten film gesehen weil ich zeit hatte','Ich habe gestern einen guten Film gesehen, weil ich Zeit hatte.'],
    ['Ich hoffe das du kommst.','Ich hoffe, dass du kommst.'],
    ['Ich gehe mit ein Hund spazieren.','Ich gehe mit einem Hund spazieren.'],
    ['Ihr seit seit gestern hier.','Ihr seid seit gestern hier.'],
    ['Wir ist fertig.','Wir sind fertig.'],
    ['Ich weiß dass er ist müde.','Ich weiß, dass er müde ist.'],
    ['She have a apple.','She has an apple.'],
    ['They has went home.','They have gone home.'],
    ['Does he work here?','Does he work here?'],
    ['Your welcome.','You’re welcome.'.replace('’',"'")],
    ['I like the the new design.','I like the new design.'],
    ['The system is faster then before.','The system is faster than before.']
  ]) assert.equal(check(input),output,input);
});
test('Anchors and dictionary override model output and survive across sentences',()=>{
  const input='I like Foobar. Please check the logs.';
  const proof={suggestions:[{start:7,end:13,before:'Foobar',after:'Fubar',source:'GECToR',kind:'grammar'}]};
  assert.equal(check(input,{dictionary:[{word:'Foobar',rule:'protect'}]},proof),input);
  assert.equal(check(input,{dictionary:[{word:'Foobar. Please',rule:'prefer',replacement:'Foobar! Please'}]},proof),input.replace('. Please','! Please'));
  for(const t of ['Please check https://example.com/bug','Ich sehe \x60bug\x60.','Ich verwende getServerID.','Wir prüfen example.com.']) assert.equal(check(t),t);
});
test('System dictionary vetoes false spelling hints and model positions must match',()=>{
  const t='The engine works.';
  const bad={start:4,end:10,before:'engine',after:'engines',kind:'spelling',why:'bad'};
  assert.equal(check(t,{}, {known:[4],suggestions:[{...bad,start:2}]},[bad]),t);
});
test('1,000 generated mixed-language combinations retain every sentence and separator',()=>{
  const nouns=['Bug','Build','Server','Branch','Code','Patch','Commit','Test','Cache','Browser'];
  const verbs=['gefixt','gepusht','gemerged','geprüft','getestet','gereviewt','aktualisiert','geändert','gefunden','gesehen'];
  const items=['logs','results','files','tests','updates','changes','builds','links','tickets','settings'];
  let i=0;
  for(const noun of nouns) for(const verb of verbs) for(const item of items) {
    const gap=['\n\n',' ','\r\n','  '][i++%4];
    assert.equal(check('ich habe den '+noun.toLowerCase()+' '+verb+'.'+gap+'Please check the '+item+'.'),
      'Ich habe den '+noun+' '+verb+'.'+gap+'Please check the '+item+'.');
  }
});
test('English independent statements, agreement and typos with no optional engines',()=>{
  for (const [draft,expected] of [
    ['Waiting for a reply is awful I hate that wait','Waiting for a reply is awful. I hate that wait.'],
    ['The app works well we should keep it','The app works well. We should keep it.'],
    ['That is great I love it','That is great. I love it.'],
    ['It is the book I love.','It is the book I love.'],
    ['I know I need help.','I know I need help.'],
    ['If the build is ready I can test it.','If the build is ready I can test it.'],
    ['He doesnt likes it.','He doesn’t like it.'.replace('’',"'")],
    ['My friends is late.','My friends are late.'],
    ['teh app is wierd','The app is weird.'],
    ['I did went there.','I did go there.']
  ]) assert.equal(check(draft),expected,draft);
});
test('Independent English clauses after names and complete descriptions',()=>{
  for (const [draft,expected] of [
    ["I love Solaris I think it's the best film ever made I am happy you agree.",
     "I love Solaris. I think it's the best film ever made. I am happy you agree."],
    ["We visited New York I think that was in July.", "We visited New York. I think that was in July."],
    ["I watched Moon I think it’s the best film ever released I wish you’d seen it.",
     "I watched Moon. I think it’s the best film ever released. I wish you’d seen it."],
    ["I enjoyed it I am glad I went.","I enjoyed it. I am glad I went."],
    ["I love the film I think you recommended.","I love the film I think you recommended."],
    ["I think it's the best film I have seen.","I think it's the best film I have seen."],
    ["I love that I can decide.","I love that I can decide."],
    ["I love how I feel after a walk.","I love how I feel after a walk."],
    ["I love Solaris. I think it's the best film ever made. I am happy you agree.",
     "I love Solaris. I think it's the best film ever made. I am happy you agree."],
    ["I love Solaris, but I think the sequel is better.","I love Solaris, but I think the sequel is better."]
  ]) assert.equal(check(draft),expected,draft);
});
