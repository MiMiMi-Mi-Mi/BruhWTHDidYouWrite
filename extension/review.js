(async () => {
  'use strict';
  if (globalThis.bruhDismiss) {
    globalThis.bruhDismiss();
    return;
  }
  const selection = BruhSelection.capture();
  const host = document.createElement('div');
  host.style.cssText = 'all:initial!important;position:fixed!important;z-index:2147483647!important;display:block!important;isolation:isolate!important;top:12px!important;left:12px!important;color-scheme:dark!important';
  const root = host.attachShadow({mode:'closed'});
  document.documentElement.append(host);
  const lifecycle = new AbortController();
  const signal = lifecycle.signal;
  let alive = true, busy = false;
  function close(restore = true) {
    if (!alive) return;
    alive = false;
    if (busy) browser.runtime.sendMessage({type:'cancel'}).catch(()=>{});
    lifecycle.abort();
    host.remove();
    delete globalThis.bruhDismiss;
    if (restore) selection?.restore();
    selection?.cleanup();
  }
  globalThis.bruhDismiss = close;
  window.addEventListener('pagehide',()=>close(false),{signal});
  if (!selection || selection.text.length > 4000) {
    const hint = document.createElement('div');
    hint.textContent = selection ? 'BruhWTHDidYouWrite · Select up to 4,000 characters.' : 'BruhWTHDidYouWrite · Select text in a supported field first.';
    hint.style.cssText = 'position:fixed;top:22px;left:50%;transform:translateX(-50%);background:#202224;border:1px solid #444;color:white;font:14px system-ui;padding:12px 18px;border-radius:12px;box-shadow:0 6px 24px #0004';
    hint.setAttribute('role','status');
    root.append(hint);
    setTimeout(()=>close(false),2300);
    return;
  }
  const prefs = await browser.storage.local.get({spelling:true,grammar:true,capitalization:true,punctuation:true,wordLists:true,mode:'proofread',
    ai:{active:'local',entries:{}},view:'changes',language:'auto',explain:'auto',style:'Natural',instructions:'',device:'cpu',dictionary:[]});
  if (!alive) return;
  prefs.provider=prefs.ai.active;
  // A remembered cloud choice must never upload a new selection on the shortcut.
  if (prefs.provider!=='local') prefs.mode='proofread';
  const {text,rect} = selection;
  const state = {text,prefs,edits:[],corrected:text,error:'',notice:'',loading:false};
  const cache = new Map();
  const checks = new Map();
  let current = '';
  function place() {
    const {width,height} = host.getBoundingClientRect();
    const x = Math.max(12,Math.min(innerWidth-width-12,rect.left));
    const below = rect.bottom+10, above = rect.top-height-10;
    const y = below+height < innerHeight-12 ? below : above>=12 ? above : (innerHeight-height)/2;
    host.style.setProperty('top',Math.max(12,y)+'px','important');
    host.style.setProperty('left',x+'px','important');
  }
  function draw() {
    if (!alive) return;
    for (const edit of state.edits) {
      if (edit.secondary) {
        const parent=state.edits.find(other=>other.id===edit.secondary);
        edit.enabled = prefs[edit.kind] && !prefs[parent.kind] && !edit.rejected && !parent?.rejected;
        edit.hidden = !prefs[edit.kind] || prefs[parent.kind];
        continue;
      }
      if (edit.unpatched!==undefined) {
        edit.patched ??= edit.after;
        edit.after=prefs[edit.depends || 'spelling']?edit.patched:edit.unpatched;
      }
      edit.hidden = edit.kind!=='rewrite' && !prefs[edit.kind==='dictionary'?'spelling':edit.kind];
      edit.enabled = !edit.hidden && !edit.rejected;
    }
    state.corrected = BruhEdits.compose(text,state.edits);
    const originalLines=text.split('\n'), revisedLines=state.corrected.split('\n');
    const changedLayout=originalLines.length!==revisedLines.length ||
      originalLines.some((line,i)=>Boolean(line.trim())!==Boolean(revisedLines[i].trim()));
    state.canApply = selection.canApply && !changedLayout;
    if (changedLayout) {
      render({...state,notice:'Copy only · This suggestion changes the line layout. Reject it or use proofreading.'});
      place();
      return;
    }
    const audit=checks.get(current);
    const missed = audit && prefs.spelling && prefs.mode==='proofread'
      ? BruhEdits.validate(text,state.corrected,state.edits,audit.spell) : 0;
    const warning = missed ? 'Review '+missed+' possible remaining spelling '+(missed===1?'issue.':'issues.') : '';
    const info = [!state.canApply && 'Copy only · '+selection.reason, audit?.message,warning,state.notice].filter(Boolean);
    render({...state,notice:info.join(' ')});
    place();
  }
  function apply() {
    if (state.loading || state.error || state.corrected===text) return;
    if (!state.canApply || !selection.canApply) { draw(); return; }
    if (selection.apply(state.corrected)) close(false);
    else {state.notice='Could not safely replace this selection. Copy the preview instead.';draw();}
  }
  async function copy() {
    try {await navigator.clipboard.writeText(state.corrected);state.notice='Copied to clipboard.';}
    catch {state.notice='Clipboard unavailable. Select and copy the preview manually.';}
    draw();
  }
  async function save(change) {
    Object.assign(prefs,change);
    try {await browser.storage.local.set(change);}
    catch {state.notice='Settings could not be saved.';draw();return false;}
    return true;
  }
  function key() {return JSON.stringify([prefs.provider,prefs.mode,prefs.language,prefs.mode==='rewrite'?prefs.style:'']);}
  async function check() {
    current = key();
    state.error='';state.notice='';
    state.edits = cache.get(current) || [];
    state.loading = !cache.has(current);
    draw();
    if (!state.loading || busy) return;
    busy=true;
    const requested = current;
    const snapshot = {...prefs};
    const {mode,language,explain,style,instructions,device} = snapshot;
    try {
      const parts=mode==='proofread'?BruhProof.split(text,language):undefined;
      const result = await browser.runtime.sendMessage({type:'check',provider:parts?'local':snapshot.provider,wordLists:snapshot.wordLists,request:{text,mode,language,explain,style,parts,
        instructions: instructions + ' Read the whole draft before editing. Use context across sentences and paragraphs to resolve references and intended meaning. Preserve the writer’s tone and every paragraph break.' + (mode==='proofread'
          ? ' Check each sentence for run-ons, missing or misplaced commas, periods and hyphens, missing sentence boundaries, capitalization and apostrophes. Keep edits short and within one line. Preserve slang and shortcut names.'
          : ' Keep every line break and blank line in its original position.' + ({
              Concise:' Write fewer words. Keep who did what, when, and with which tools. Use active voice. Preserve technical names.',
              Casual:' Use conversational everyday wording and short active sentences. Keep the facts, technical names and correct punctuation.'
            }[style] || '')),
        device,protected:BruhEdits.protectedWords(text,snapshot.dictionary)}});
      if (!alive) return;
      const spell = result?.spell || [];
      let message = result?.dictionaryUnavailable ? 'Local word lists unavailable.' : '';
      if (result?.proof?.missing?.length)
        message+=' Local checks unavailable: '+result.proof.missing.join(', ')+'.';
      let edits;
      try {
        if (result?.error) throw new Error(result.error);
        edits=parts && !result.edits?.length ? BruhProof.parse(text,result,snapshot,spell,parts)
          : BruhEdits.parse(text,result,snapshot,spell);
      } catch (problem) {
        if (mode!=='proofread') throw problem;
        edits=BruhProof.parse(text,{},snapshot,spell,parts);
        message='Local rules only. Update the helper for model suggestions.';
      }
      // Preserve a standalone spelling option when a wider grammar
      // suggestion is disabled. Only one version is active at a time.
      let id=edits.length;
      edits=edits.flatMap(edit=>edit.parts
        ? [edit,...edit.parts.map(part=>({...part,id:++id,secondary:edit.id}))]
        : [edit]);
      // Invalidated word-list candidates (including protected terms) are not missed edits.
      checks.set(requested,{spell:result?.proof ? [] : spell,message});
      cache.set(requested,edits);
      if (requested===current) state.edits=cache.get(current);
    } catch (e) {
      if (requested===current) state.error=e.message || 'Check failed. Please retry.';
    } finally {
      busy=false;
      if (alive && requested!==current) check();
      else {state.loading=false;draw();}
    }
  }
  async function ignore(id) {
    const word=state.edits.find(e=>e.id===id)?.before;
    if (!word?.trim() || word.length>80 || /[\x00-\x1f\x7f]/.test(word)) return;
    const dict=(await browser.storage.local.get({dictionary:[]})).dictionary;
    if (!alive) return;
    const next=dict.filter(entry=>entry.word.toLowerCase()!==word.toLowerCase());
    if (next.length>=1000) {state.notice='Dictionary full. Remove an entry in Settings.';draw();return;}
    if (!await save({dictionary:[...next,{word,rule:'protect',replacement:''}]})) return;
    for (const edits of cache.values()) {
      for (const edit of edits) if (edit.before.toLowerCase()===word.toLowerCase()) edit.rejected=true;
    }
    state.notice='Added to your protected words.';
    draw();
  }
  const render = mountBruh(root,{
    close:()=>close(),apply,copy,ignore,retry:check,
    settings(){close();browser.runtime.sendMessage({type:'settings'});},
    toggle(id){const edit=state.edits.find(e=>e.id===id);edit.rejected=!edit.rejected;draw();},
    provider(value){
      if (busy) return;
      prefs.provider=value;
      check();
    },
    set(change){
      if (!['spelling','grammar','capitalization','punctuation'].some(k=>change[k] ?? prefs[k])) {
        state.notice='Keep at least one proofreading check enabled.';
        draw();
        return;
      }
      state.notice='';
      save(change);
      if (key()!==current) check();
      else draw();
    }
  });
  const sizeObserver = new ResizeObserver(place);
  sizeObserver.observe(host);
  signal.addEventListener('abort',()=>sizeObserver.disconnect(),{once:true});
  window.addEventListener('resize',place,{signal});
  document.addEventListener('pointerdown',event=>{
    if (event.isTrusted && event.target!==host) close(false);
  },{capture:true,signal});
  window.addEventListener('keydown',event=>{
    if (!event.isTrusted || event.isComposing) return;
    if (event.key==='Escape' || (event.ctrlKey && event.key==='Enter')) {
      event.preventDefault();event.stopImmediatePropagation();
      if (event.key==='Escape') close();else apply();
    }
  },{capture:true,signal});
  root.addEventListener('keydown',event=>event.stopPropagation(),{signal});
  check();
  root.querySelector('[role=dialog]')?.focus({preventScroll:true});
})();
