const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const review = fs.readFileSync(path.join(__dirname,'../extension/review.js'),'utf8');

async function open(saved, text='Selected words') {
  const calls = [];
  let actions;
  const target = {addEventListener(){},append(){},querySelector(){return null;}};
  const host = {setAttribute(){},style:{setProperty(){}},attachShadow:()=>target,getBoundingClientRect:()=>({width:200,height:200})};
  const context = {
    ResizeObserver:class {observe(){} disconnect(){}},AbortController,window:target,innerWidth:1000,innerHeight:900,setTimeout(){},
    document:{...target,documentElement:target,createElement:()=>host},
    BruhSelection:{capture:()=>text?{text,rect:{left:0,top:0,bottom:40},canApply:true}:null},
    browser:{storage:{local:{get:async defaults=>({...defaults,...saved}),set:async delta=>Object.assign(saved,delta)}},
      runtime:{sendMessage:async msg=>{calls.push(msg);return {edits:[]};}}},
    BruhProof:{split:()=>[],parse:()=>[]},
    BruhEdits:{compose:t=>t,protectedWords:()=>[],parse:()=>[],validate:()=>0},
    mountBruh(root,callbacks){actions=callbacks;return ()=>{};}
  };
  await vm.runInNewContext(review,context);
  await new Promise(resolve=>setImmediate(resolve));
  return {calls,actions};
}

for (const active of ['local','deepseek','openai','claude','gemini']) {
  test('Shortcut starts saved Rewrite once with '+active,async()=>{
    const saved={mode:'rewrite',style:'Concise',ai:{active,entries:{[active]:{}}}};
    const {calls,actions}=await open(saved);
    assert.deepEqual(calls.map(m=>[m.provider,m.request.mode,m.request.text,m.request.style]),
      [[active,'rewrite','Selected words','Concise']]);
    actions.set({mode:'proofread'});
    assert.equal(calls[1].provider,'local');
    assert.equal(saved.mode,'rewrite');
  });
}
test('A one-off cloud rewrite does not change the local default',async()=>{
  const saved={mode:'proofread',ai:{active:'deepseek',entries:{deepseek:{}}}};
  const {calls,actions}=await open(saved);
  assert.equal(calls[0].provider,'local');
  actions.set({mode:'rewrite'});
  assert.equal(calls[1].provider,'deepseek');
  assert.equal((await open(saved)).calls[0].provider,'local');
});
test('No provider, invalid mode or missing selection cannot trigger cloud requests',async()=>{
  const saved={mode:'rewrite',ai:{active:'deepseek'}};
  for (const text of ['', 'a'.repeat(4001)]) assert.equal((await open(saved,text)).calls.length,0);
  for (const prefs of [{...saved,mode:'unknown'},{...saved,ai:{active:'none'}}])
    assert.equal((await open(prefs)).calls[0].provider,'local');
});
