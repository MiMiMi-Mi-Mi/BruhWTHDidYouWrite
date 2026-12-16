'use strict';
const host = 'bruhwthdidyouwrite.local';
const pending = new Map();
browser.action.onClicked.addListener(() => browser.runtime.openOptionsPage());

async function badge(tabId, label, title) {
  await browser.action.setTitle({tabId, title});
  await browser.action.setBadgeText({tabId, text:label});
}
browser.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'check-selection') return;
  const active = tab || (await browser.tabs.query({active:true,currentWindow:true}))[0];
  if (!active?.id) return;
  const tabId = active.id;
  try {
    await badge(tabId, '', 'BruhWTHDidYouWrite settings');
    await browser.scripting.executeScript({target:{tabId},
      files:['selection.js','edits.js','panel.js','review.js']});
  } catch {
    await badge(tabId, '!', 'BruhWTHDidYouWrite cannot access this page. Try a regular web page.').catch(()=>{});
  }
});

// Keep word indexes out of the page and off the main browser thread.
function spellCheck(request,signal) {
  if (request.mode !== 'proofread') return Promise.resolve([]);
  return new Promise(resolve=>{
    const worker = new Worker(browser.runtime.getURL('spell-worker.js'));
    const timer = setTimeout(()=>finish(null),5000);
    const cancel = ()=>finish(null);
    function finish(result) {
      clearTimeout(timer);
      signal.removeEventListener('abort',cancel);
      worker.terminate();
      resolve(result);
    }
    signal.addEventListener('abort',cancel,{once:true});
    worker.onmessage = event=>finish(event.data);
    worker.onerror = ()=>finish(null);
    const {text,language,explain,protected:terms} = request;
    worker.postMessage({text,language,explain,protected:terms});
  }).catch(()=>null);
}

function contextualRequest(request,candidates) {
  if (!candidates?.length) return request;
  let instructions = request.instructions;
  const header = ' Review these tentative spellings in context, keeping names and slang intact. ';
  let hints = '';
  for (const {before,after} of candidates) {
    if (before.toLowerCase()===after.toLowerCase()) continue;
    const next = before+' → '+after+'. ';
    if (instructions.length+header.length+hints.length+next.length>2000) break;
    hints+=next;
  }
  return hints ? {...request,instructions:instructions+header+hints} : request;
}

function infer(request,signal) {
  return new Promise(resolve=>{
    const port=browser.runtime.connectNative(host);
    const cancel=()=>finish({error:'Check canceled.'});
    let done=false;
    const timeout=setTimeout(()=>finish({error:'Local helper did not respond. Please retry.'}),130000);
    function finish(result) {
      if (done) return;
      done=true;
      clearTimeout(timeout);
      signal.removeEventListener('abort',cancel);
      port.onDisconnect.removeListener(disconnected);
      port.onMessage.removeListener(finish);
      try {port.disconnect();} catch { /* Already disconnected. */ }
      resolve(result);
    }
    const disconnected=()=>finish({error:'Local helper unavailable. Check the connection in Settings.'});
    port.onMessage.addListener(finish);
    port.onDisconnect.addListener(disconnected);
    signal.addEventListener('abort',cancel,{once:true});
    try {port.postMessage(request);}
    catch {finish({error:'Could not start the local helper.'});}
  }).catch(()=>({error:'Could not start the local helper.'}));
}

const providers = ['deepseek','openai','claude','gemini'];
const auth = {data_collection:['authenticationInfo']};
let changing = false;
async function credentialsAllowed() {
  return browser.permissions.contains(auth).catch(()=>false);
}
async function configure(message) {
  if (changing) return {error:'Another provider change is in progress.'};
  changing=true;
  try {
    const {provider,action,model}=message;
    if (!providers.includes(provider) && provider!=='local') return {error:'Invalid provider.'};
    const {ai}=await browser.storage.local.get({ai:{active:'local',entries:{}}});
    const existing=ai.entries[provider];
    if (action==='activate' && (existing || provider==='local')) {
      if (existing && !await credentialsAllowed()) return {error:'Allow authentication in Firefox to use this provider.'};
      ai.active=provider;
    } else if (action==='model' && existing?.models.includes(model)) {
      existing.model=model;
    } else if (action==='connect' && providers.includes(provider)) {
      if (!await credentialsAllowed()) return {error:'Firefox authentication permission is required.'};
      const profile=ai.profile || crypto.randomUUID().replaceAll('-','');
      if (!ai.profile) {
        ai.profile=profile;
        await browser.storage.local.set({ai});
      }
      const result=await browser.runtime.sendNativeMessage(host,{cloud:{action,provider,profile,key:message.key}});
      if (!result?.ok || !result.models?.length) return {error:result?.error || 'Update the BruhWTHDidYouWrite helper first.'};
      ai.entries[provider]={models:result.models,model:result.models[0]};
      ai.active=provider;
    } else if (action==='disconnect' && existing) {
      for (const cancel of pending.values()) cancel();
      const result=await browser.runtime.sendNativeMessage(host,{cloud:{action,provider,profile:ai.profile}});
      if (!result?.ok) return {error:result?.error || 'Unable to remove the key.'};
      delete ai.entries[provider];
      if (ai.active===provider) {
        const local=await browser.runtime.sendNativeMessage(host,{ping:true}).catch(()=>null);
        ai.active=local?.ok?'local':'none';
      }
    } else return {error:'That connection changed. Reopen settings.'};
    await browser.storage.local.set({ai});
    return {ok:true,ai};
  } catch {
    return {error:'Could not update the connection. Check the helper, keyring and Firefox storage.'};
  } finally {changing=false;}
}

async function remoteRequest(request, provider, signal) {
  const {ai}=await browser.storage.local.get('ai');
  const entry=ai?.entries?.[provider];
  if (!providers.includes(provider) || !entry || !await credentialsAllowed())
    return {error:'Connect a provider in Settings → AI Provider.'};
  if (signal.aborted || changing) return {error:'Check canceled.'};
  const {text,mode,language,explain,style}=request;
  return infer({cloud:{action:'check',provider,profile:ai.profile,model:entry.model,
    request:{text,mode,language,explain,style,device:'cpu',instructions:'',protected:[]}}},signal);
}

async function checkDraft(request,id,wordLists,provider='local') {
  const controller = new AbortController();
  const cancel = ()=>controller.abort();
  pending.set(id,cancel);
  try {
    const spell = wordLists ? await spellCheck(request,controller.signal) : [];
    if (controller.signal.aborted) return {error:'Check canceled.'};
    const result = provider==='local'
      ? await infer(contextualRequest(request,spell),controller.signal)
      : await remoteRequest(request,provider,controller.signal).catch(()=>({error:'Provider unavailable.'}));
    return {...result,spell:spell || [],dictionaryUnavailable:spell===null};
  } finally {
    pending.delete(id);
  }
}

browser.runtime.onMessage.addListener((message,sender) => {
  if (!message || sender.id !== browser.runtime.id) return;
  if (message.type==='provider') {
    if (sender.frameId!==0 || sender.url?.split('#')[0]!==browser.runtime.getURL('options.html')) return;
    return configure(message);
  }
  if (message.type === 'ping' && sender.url?.split('#')[0] === browser.runtime.getURL('options.html')) {
    return browser.runtime.sendNativeMessage(host,{ping:true})
      .catch(()=>({error:'Helper unavailable. Install the BruhWTHDidYouWrite native helper for this Firefox profile.'}));
  }
  if (!sender.tab || sender.frameId !== 0) return;
  if (message.type === 'settings') return browser.runtime.openOptionsPage();
  if (message.type === 'cancel') {
    pending.get(sender.tab.id)?.();
    return;
  }
  if (message.type !== 'check') return;
  const request = message.request;
  if (changing || message.provider==='none') return Promise.resolve({error:'Choose an AI provider in Settings.'});
  if (request && Object.hasOwn(request,'cloud')) return;
  if (!['proofread','rewrite'].includes(request?.mode) || typeof request.instructions!=='string' ||
      request.instructions.length>2000 || typeof request?.text !== 'string' || !request.text.trim() || request.text.length > 4000)
    return Promise.resolve({error:'Select between 1 and 4,000 characters.'});
  // Serialize inference across tabs to limit peak memory.
  if (pending.size) return Promise.resolve({error:'A check is still running. Retry in a moment.'});
  return checkDraft(request,sender.tab.id,message.wordLists!==false,message.provider);
});
browser.tabs.onRemoved.addListener(id=>pending.get(id)?.());
