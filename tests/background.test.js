const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(__dirname+'/../extension/background.js','utf8');
const sender={id:'test',tab:{id:5},frameId:0};
const request={type:'check',wordLists:false,request:{text:'selected',mode:'proofread',instructions:''}};
function fixture(){
  function event(){
    const listeners=new Set();
    return {addListener:f=>listeners.add(f),removeListener:f=>listeners.delete(f),
      emit:(...args)=>[...listeners].map(f=>f(...args))[0]};
  }
  const sent=[],injected=[],ports=[];
  const browser={
    action:{onClicked:event(),setBadgeText:async()=>{},setTitle:async()=>{}},
    commands:{onCommand:event()},tabs:{onRemoved:event()},
    scripting:{executeScript:async d=>injected.push(d)},
    runtime:{id:'test',onMessage:event(),connectNative:()=>{
      const port={onMessage:event(),onDisconnect:event(),postMessage:req=>sent.push(req),
        disconnect(){this.closed=true;}};
      ports.push(port);return port;
    }}
  };
  vm.runInNewContext(source,{browser,AbortController,setTimeout,clearTimeout,crypto:require('node:crypto')});
  return {browser,sent,injected,ports,send:browser.runtime.onMessage.emit};
}
test('Only the configured command injects code in the active tab',async()=>{
  const {browser,injected,sent}=fixture();
  await browser.commands.onCommand.emit('other',sender.tab);
  assert.equal(injected.length,0);
  await browser.commands.onCommand.emit('check-selection',sender.tab);
  assert.equal(injected.length,1);
  assert.equal(injected[0].target.tabId,5);
  assert.equal(sent.length,0);
});
test('Reject foreign senders, subframes, invalid modes and oversized selections',async()=>{
  const {send,sent}=fixture();
  for(const s of [{...sender,id:'external'},{...sender,frameId:1},{id:'test'}])
    assert.equal(send(request,s),undefined);
  for(const part of [{mode:'other'},{text:''},{text:'x'.repeat(4001)},{instructions:'a'.repeat(2001)}])
    assert.ok((await send({...request,request:{...request.request,...part}},sender)).error);
  assert.equal(sent.length,0);
});
test('Only one model runs. Closing the tab frees the slot',async()=>{
  const {send,browser,sent,ports}=fixture();
  const first=send(request,sender);
  assert.ok((await send(request,{...sender,tab:{id:6}})).error);
  assert.equal(sent.length,1);
  browser.tabs.onRemoved.emit(5);
  assert.match((await first).error,/canceled/);
  assert.ok(ports[0].closed);
  const next=send(request,sender);
  ports[1].onMessage.emit({edits:[]});
  assert.equal((await next).edits.length,0);
  assert.ok(ports[1].closed);
});
test('Disconnect releases the native port without hanging the next check',async()=>{
  const {send,ports}=fixture();
  const first=send(request,sender);
  ports[0].onDisconnect.emit();
  assert.match((await first).error,/unavailable/);
  const retry=send(request,sender);
  send({type:'cancel'},sender);
  assert.match((await retry).error,/canceled/);
});

function connectedFixture(){
  const ctx=fixture(), {browser}=ctx;
  let stored={};
  browser.storage={local:{get:async k=>structuredClone(typeof k==='string'?stored:{...k,...stored}),
    set:async v=>{stored=structuredClone(v);}}};
  browser.permissions={contains:async()=>true};
  browser.runtime.getURL=file=>'moz-extension://unit/'+file;
  browser.runtime.sendNativeMessage=async (host,msg)=>{
    if (msg.ping) return {error:'No model'};
    if (msg.cloud.action==='connect') return {ok:true,models:['deepseek-v4-flash']};
    return {ok:true};
  };
  return {...ctx,settings:{...sender,url:browser.runtime.getURL('options.html')+'#model'},read:()=>stored};
}
const connect={type:'provider',action:'connect',provider:'deepseek',key:'unit-test-only'};
test('Only extension settings can update keys. Backing storage contains no key',async()=>{
  const {send,settings,read,browser}=connectedFixture();
  assert.equal(send(connect,{...sender,url:'https://example.org/'}),undefined);
  assert.equal(send(connect,{...settings,frameId:2}),undefined);
  assert.equal(send({...request,request:{...request.request,cloud:connect}},sender),undefined);
  browser.permissions.contains=async()=>false;
  assert.ok((await send(connect,settings)).error);
  browser.permissions.contains=async()=>true;
  assert.ok((await send(connect,settings)).ok);
  assert.equal(JSON.stringify(read()).includes(connect.key),false);
  assert.equal(read().ai.active,'deepseek');
});
test('Cloud is isolated from custom instructions and dictionary and disconnect cancels',async()=>{
  const {send,settings,read,sent,ports}=connectedFixture();
  await send(connect,settings);
  const remote={...request,provider:'deepseek',request:{...request.request,mode:'rewrite',instructions:'private notes',protected:['test-entry']}};
  const result=send(remote,sender);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(sent[0].cloud.provider,'deepseek');
  assert.equal(sent[0].cloud.request.text,'selected');
  assert.doesNotMatch(JSON.stringify(sent),/private notes|test-entry|unit-test-only/);
  const off=await send({...connect,action:'disconnect'},settings);
  assert.equal(off.ok,true);
  assert.equal(read().ai.active,'none');
  assert.ok(ports[0].closed);
  assert.match((await result).error,/canceled/);
  assert.ok((await send(remote,sender)).error);
  assert.equal(sent.length,1);
});
test('Proofreading cannot reach the connected provider, including helper failures',async()=>{
  for(const provider of ['deepseek','openai','claude','gemini','none']){
    const {send,settings,sent,ports}=connectedFixture();
    await send(connect,settings);
    const pending=send({...request,provider},sender);
    assert.equal(sent[0].proofread.text,'selected');
    assert.equal(sent[0].cloud,undefined);
    ports[0].onDisconnect.emit();
    assert.ok((await pending).error);
    assert.equal(sent.length,1);
  }
});
