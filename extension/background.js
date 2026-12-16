'use strict';
const host = 'qu_illex.local';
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
    await badge(tabId, '', 'QuilleX settings');
    await browser.scripting.executeScript({target:{tabId},
      files:['selection.js','edits.js','panel.js','review.js']});
  } catch {
    await badge(tabId, '!', 'QuilleX cannot access this page. Try a regular web page.').catch(()=>{});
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

async function checkDraft(request,id,wordLists) {
  const controller = new AbortController();
  const cancel = ()=>controller.abort();
  pending.set(id,cancel);
  try {
    const spell = wordLists ? await spellCheck(request,controller.signal) : [];
    if (controller.signal.aborted) return {error:'Check canceled.'};
    const result = await infer(contextualRequest(request,spell),controller.signal);
    return {...result,spell:spell || [],dictionaryUnavailable:spell===null};
  } finally {
    pending.delete(id);
  }
}

browser.runtime.onMessage.addListener((message,sender) => {
  if (!message || sender.id !== browser.runtime.id) return;
  if (message.type === 'ping' && sender.url?.split('#')[0] === browser.runtime.getURL('options.html')) {
    return browser.runtime.sendNativeMessage(host,{ping:true})
      .catch(()=>({error:'Helper unavailable. Install the QuilleX native helper for this Firefox profile.'}));
  }
  if (!sender.tab || sender.frameId !== 0) return;
  if (message.type === 'settings') return browser.runtime.openOptionsPage();
  if (message.type === 'cancel') {
    pending.get(sender.tab.id)?.();
    return;
  }
  if (message.type !== 'check') return;
  const request = message.request;
  if (!['proofread','rewrite'].includes(request?.mode) || typeof request.instructions!=='string' ||
      request.instructions.length>2000 || typeof request?.text !== 'string' || !request.text.trim() || request.text.length > 4000)
    return Promise.resolve({error:'Select between 1 and 4,000 characters.'});
  // Serialize inference across tabs to limit peak memory.
  if (pending.size) return Promise.resolve({error:'A local check is still running. Retry in a moment.'});
  return checkDraft(request,sender.tab.id,message.wordLists!==false);
});
browser.tabs.onRemoved.addListener(id=>pending.get(id)?.());
