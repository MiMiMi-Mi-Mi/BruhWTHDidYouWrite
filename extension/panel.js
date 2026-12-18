/* BruhWTHDidYouWrite selection panel. Model output always travels through text nodes. */
(() => {
  "use strict";
  const css = `
  *,*::before,*::after{box-sizing:border-box}
  .bruh{
    color-scheme:dark;--a:#83ebc7;--muted:#adafb3;--edge:#36373a;
    display:flex;flex-direction:column;isolation:isolate;text-align:left;direction:ltr;
    font:400 14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;
    color:#f5f6f7;background:#1c1d1f;border:1px solid #404144;
    width:min(440px,calc(100vw - 24px));max-height:calc(100vh - 24px);
    border-radius:20px;box-shadow:0 12px 42px #0005,0 2px 6px #0003;
    overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#55565a transparent;
    letter-spacing:normal;word-spacing:normal;text-transform:none;white-space:normal;
    user-select:text;cursor:default;
  }
  .row,button,.tag,header,footer,.tablist,.pillset{display:flex;align-items:center}
  .row,button,.pillset{gap:7px}
  button,select{
    font:500 13px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;
    color:inherit;background:none;border:0;cursor:pointer;margin:0;
    padding:7px 10px;border-radius:8px;white-space:nowrap;letter-spacing:normal;
  }
  button{justify-content:center;transition:background .12s,color .12s}
  select{padding:5px;color:#cccdd0;font-size:12px}
  option{background:#242528;color:#fff}
  button:enabled:hover,select:hover{background:#ffffff10;color:white}
  button:focus-visible,select:focus-visible{outline:2px solid var(--a);outline-offset:1px}
  button:disabled{opacity:.42;cursor:default}
  svg,img{display:block;flex:none}
  header{padding:16px 16px 12px 19px;gap:6px;flex-wrap:wrap}
  .wordmark em{color:#83ebc7;font-style:normal}
  .brand{gap:7px;line-height:1.04;font-size:13px;font-weight:650;letter-spacing:-.55px;margin-right:auto}
  .icon{color:var(--muted);padding:6px}
  .line{height:15px;width:1px;background:var(--edge);margin:0 2px}
  .pillset{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:4px;margin:1px 16px 12px;
    background:#151617;border:1px solid #323537;border-radius:13px}
  .pillset .pill{height:34px;border-radius:9px;font-size:13px;font-weight:600;gap:7px;color:var(--muted)}
  .pillset .pill[aria-pressed=true]{color:var(--a);background:#263933;box-shadow:inset 0 0 0 1px #83ebc729}
  .style{justify-content:space-between;margin:0 18px 10px;color:var(--muted);font-size:12px}
  .tablist{padding:0 19px;gap:22px;border-bottom:1px solid var(--edge);flex-wrap:wrap}
  .tab{position:relative;padding:6px 0 11px;color:var(--muted);border-radius:0;font-size:13px;font-weight:550}
  .tab[aria-pressed=true]{color:#fff}
  .tab:enabled:hover{background:none}
  .tab[aria-pressed=true]::after{content:"";position:absolute;height:2px;inset:auto 0 -1px;background:var(--a)}
  .badge{font-size:11px;font-weight:650;color:var(--a);background:#83ebc718;border-radius:5px;line-height:18px;min-width:18px;padding:0 4px}
  .body{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#515255 transparent;min-height:min(110px,25vh)}
  .text{padding:16px 20px 19px;font-size:16px;letter-spacing:-.12px;line-height:1.75;color:#f0f1f2;overflow-wrap:anywhere;white-space:pre-wrap;cursor:text}
  .diff{font:inherit;cursor:pointer;display:inline;white-space:inherit;overflow-wrap:anywhere;border-radius:4px;padding:2px 0;box-decoration-break:clone}
  .diff:focus-visible{outline:2px solid var(--a)}
  .flag{color:#ffd59c;text-decoration:underline dotted;text-underline-offset:3px}
  .del,.ins{padding:1px 3px;border-radius:4px;box-decoration-break:clone}
  .del{text-decoration:line-through;color:#f6a398;background:#ff807514;text-decoration-thickness:1px}
  .ins{color:#8eebc8;background:#83ebc717;text-decoration:none}
  .diff:hover .ins,.diff[aria-current=true] .ins{background:#83ebc72a;box-shadow:0 1px var(--a)}
  .card{margin:0 15px 14px;padding:12px 14px 10px;border:1px solid #38393c;background:#27282b;border-radius:13px;overflow-wrap:anywhere}
  .card .row{flex-wrap:wrap}
  .tag{font-size:12px;gap:6px;color:var(--a);font-weight:550;margin-right:auto}
  .tag::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}
  .count{font-size:12px;color:var(--muted);font-variant-numeric:tabular-nums}
  .card .icon{padding:3px}
  .example{margin:6px 0;font-size:14px;font-weight:550}
  .example span{max-width:100%;overflow-wrap:anywhere;white-space:pre-wrap}
  .example span:first-child{color:#efa399;text-decoration:line-through}
  .example span:last-child{color:var(--a)}
  .why{font-size:13px;color:#d0d1d4;line-height:1.55;margin:5px 0 8px;white-space:pre-wrap}
  .card .actions{gap:8px;margin-left:-6px}
  .actions button{padding:5px 6px;color:#c3c4c8;font-size:12px}
  .message{padding:14px 20px;overflow-wrap:anywhere;font-size:13px;color:#c2c5ca}
  .message.error{color:#ffb5a9}
  .message .row{flex-wrap:wrap;margin-top:8px}
  .message button{background:#ffffff0b}
  .spin{animation:bruh-spin 1.1s linear infinite;color:var(--a)}
  @keyframes bruh-spin{to{transform:rotate(360deg)}}
  @media(prefers-reduced-motion:reduce){.spin{animation:none}}
  .notice{font-size:12px;color:var(--a);padding:0 19px 10px;overflow-wrap:anywhere}
  footer{padding:13px 18px;border-top:1px solid var(--edge);justify-content:space-between;gap:10px;flex-wrap:wrap}
  footer button{font-weight:550;font-size:13px;padding:10px 12px;color:#d5d6d8;border-radius:10px}
  .apply{color:#102d25;background:var(--a);padding:10px 14px;gap:12px;font-weight:650}
  .apply:enabled:hover{color:#0a211b;background:#a5f4d9}
  kbd{font:500 11px/1 system-ui,sans-serif;opacity:.78}
  @media(max-width:390px){.tablist{gap:13px}kbd,.line{display:none}.pill{padding:6px 7px}.pillset{margin-inline:12px}}
  `;
  const paths = {
    settings:"M10 2h4l.7 2.8 2 .9 2.5-1.3 2.2 3.8-2 2 .1 2.6 2 2-2.2 3.8-2.6-1.1-2 .9L14 22h-4l-.7-3.1-2-.9-2.6 1.1-2.2-3.8 2-2v-2.6l-2-2 2.2-3.8 2.6 1.3 2-.9z M15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0",
    close:"M6 6l12 12M6 18 18 6", check:"m4 12 5 5L20 6",
    plus:"M12 5v14M5 12h14",back:"m14 6-6 6 6 6",next:"m10 6 6 6-6 6",
    arrow:"M4 12h16m-6-6 6 6-6 6",spin:"M21 12a9 9 0 1 1-9-9",
    wand:"M14 5 3 16v5h5L19 10zM11 8l5 5M6 2v5M3.5 4.5h5M19 15v6M16 18h6",
    copy:"M10 8h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM15 5V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v9a1 1 0 0 0 1 1h1",
    undo:"M3 10h11a6 6 0 1 1 0 12h-2M3 10l6-6M3 10l6 6"
  };
  function icon(name, size = 16) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    for (const [k,v] of Object.entries({width:size,height:size,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":1.8,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"})) svg.setAttribute(k,v);
    const path = document.createElementNS(svg.namespaceURI,"path");
    path.setAttribute("d",paths[name]);
    svg.append(path);
    return svg;
  }
  function bruhLogo() {
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    function add(parent, name, attrs) {
      const node = document.createElementNS(svg.namespaceURI,name);
      for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
      parent.append(node);
      return node;
    }
    svg.setAttribute("viewBox","0 0 64 64");
    svg.setAttribute("width","26");
    svg.setAttribute("height","26");
    svg.setAttribute("aria-hidden","true");
    add(svg,"rect",{width:64,height:64,rx:18,fill:"#83ebc7"});
    add(svg,"path",{d:"M13 47c2-9 5-18 10-24 7-8 17-11 30-12-1 7-3 13-6 18l-11 4 8-1c-6 9-14 11-22 11l-8 10-4-2 8-10c8-9 16-16 25-22-11 5-21 14-30 28Z M30 46c5 0 9-2 12-4 3 4 6 6 11 6l-2 5c-10 0-13-6-21-7Z",fill:"#102622"});
    return svg;
  }
  function el(tag, classes, ...items) {
    const node = document.createElement(tag);
    node.className = classes;
    node.append(...items);
    return node;
  }
  function btn(label, classes, action, ...content) {
    const button = el("button",classes,...content);
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label",label);
    button.addEventListener("click", () => action());
    return button;
  }
  function select(label, entries, value, change) {
    const field = el("select","");
    field.setAttribute("aria-label",label);
    field.title = label;
    for (const [key,name] of Object.entries(entries)) {
      const o = el("option","",name);
      o.value = key;
      field.append(o);
    }
    field.value = value;
    field.addEventListener("change", () => change(field.value));
    return field;
  }
  function press(button, on) {
    button.setAttribute("aria-pressed",String(on));
    return button;
  }
  const cap = s => s[0].toUpperCase()+s.slice(1);
  const styles = ["Natural","Professional","Casual","Concise","Formal"];
  const active = e => e.enabled && !e.rejected;
  const word = s => s === "" ? "∅" : /^\s+$/.test(s) ? "␣" : s;
  globalThis.mountBruh = (root, cb) => {
    let selected, lastView;
    const style = el("style","",css);
    const panel = el("section","bruh");
    panel.setAttribute("role","dialog");
    panel.tabIndex = -1;
    panel.style.outline = "none";
    panel.setAttribute("aria-label","BruhWTHDidYouWrite writing assistant");
    panel.lang = "en";
    root.replaceChildren(style,panel);
    return function render(state) {
      const {prefs:p, edits, text, corrected, loading, error, notice, canApply} = state;
      const rewrite = p.mode === "rewrite";
      const chosen = edits.filter(active).sort((a,b) => a.start-b.start);
      const review = edits.filter(e => !e.hidden && (e.enabled || e.rejected));
      const focus = root.activeElement?.getAttribute("aria-label");
      const focusCard = root.activeElement?.closest(".card")?.dataset.edit;
      const scroll = p.view === lastView ? panel.querySelector(".body")?.scrollTop : 0;
      lastView = p.view;
      const logo = bruhLogo();
      const header = el("header","",el("div","row brand",logo,el("span","wordmark", "Bruh",el("em","","WTH"),el("br",""),"DidYouWrite")),
        select("Text language",{auto:"Auto",en:"English",de:"Deutsch"},p.language,language=>cb.set({language})),
        el("span","line"),btn("Settings","icon",cb.settings,icon("settings",18)),btn("Close (Esc)","icon",cb.close,icon("close",18)));
      const names={local:'Local',openai:'OpenAI',deepseek:'DeepSeek',claude:'Claude',gemini:'Gemini',none:'No AI'};
      const choices={local:names.local};
      for (const id of Object.keys(p.ai?.entries || {})) choices[id]=names[id];
      if (p.provider==='none') choices.none=names.none;
      const provider=select('AI provider for this selection',choices,p.provider || 'local',value=>cb.provider(value));
      provider.disabled=loading;
      provider.style.color=p.provider && p.provider!=='local'?'#ffcd91':'#83ebc7';
      provider.style.maxWidth='100px';
      if (rewrite) header.insertBefore(provider,header.children[1]);
      else header.insertBefore(el('span','tag','Local'),header.children[1]);
      function modeButton(label,mode,symbol) {
        const selected=p.mode===mode;
        const button=btn(label,"pill",()=>{if (!selected) cb.set({mode});},icon(symbol,16),label);
        if (mode==="rewrite" && !selected && p.provider && !["none","local"].includes(p.provider))
          button.title="Send this selection to "+names[p.provider]+" for Rewrite";
        return press(button,selected);
      }
      const modes=el("div","pillset",modeButton("Proofread","proofread","check"),
        modeButton("Rewrite","rewrite","wand"));
      modes.setAttribute("role","group");
      modes.setAttribute("aria-label","Writing mode");
      const styleRow=rewrite ? [el("label","row style","Rewrite style",
        select("Rewrite style",Object.fromEntries(styles.map(s=>[s,s])),p.style,style=>cb.set({style})))] : [];
      const tabs = el("div","tablist");
      for (const view of ["changes","corrected","learn"]) {
        const tab = press(btn(cap(view),"tab",()=>cb.set({view}),cap(view)),p.view===view);
        if (view === "changes" && !loading && !error) tab.append(el("span","badge",String(chosen.length)));
        tabs.append(tab);
      }
      const body = el("div","body");
      const preview = el("div","text");
      preview.dir = "auto";
      const details = el("div","");
      const links = new Map();
      function card(edit, carousel) {
        const box = el("article","card");
        const top = el("div","row",el("span","tag",cap(edit.kind)+(edit.source==="lexicon"?" · Word list":edit.source?" · "+edit.source:"")+(edit.rejected?" · Rejected":"")));
        if (carousel && review.length > 1) {
          const index = review.indexOf(edit);
          const step = n => show(review[(index+review.length+n)%review.length],n);
          top.append(el("span","count",(index+1)+" / "+review.length),
            btn("Previous suggestion","icon",()=>step(-1),icon("back")),btn("Next suggestion","icon",()=>step(1),icon("next")));
        }
        box.append(top);
        box.dataset.edit = String(edit.id);
        if (edit.before === edit.after) box.append(el("div","row example",el("strong","flag",edit.before)));
        else if (!edit.before && /^[.,!?]$/u.test(edit.after)) {
          const left=text.slice(0,edit.start).match(/\S+$/u)?.[0] || "";
          const right=text.slice(edit.end).match(/^ +\S+/u)?.[0] || "";
          box.append(el("div","row example",el("span","",left+right),icon("arrow",14),
            el("span","",left+edit.after+right)));
        }
        else if (edit.before.length + edit.after.length < 150) {
          box.append(el("div","row example",el("span","",word(edit.before)),icon("arrow",14),el("span","",word(edit.after))));
        }
        let explanation = edit.why;
        if (edit.kind === "spelling" && edit.after.length === edit.before.length + 1) {
          // Derive the exact doubled letter from the pair even when the AI
          // only says "correct spelling". Avoid guessing a grammar rule.
          for (let i=1; i<edit.after.length; i++) {
            const c=edit.after[i];
            if (c!==edit.after[i-1] || !/\p{L}/u.test(c) ||
                edit.after.slice(0,i)+edit.after.slice(i+1)!==edit.before) continue;
            const german = p.explain==="de" || (p.explain==="auto" && p.language==="de");
            if (german) explanation = "„"+edit.after+"“ schreibt man mit doppeltem „"+c+"“.";
            else if (p.explain==="en" || p.language==="en" || /spell|letter|correctly/i.test(edit.why))
              explanation = "Use a double “"+c+"” in “"+edit.after+"”.";
            break;
          }
        }
        if (explanation) box.append(el("p","why",explanation));
        const reject = edit.rejected ? "Restore" : "Reject";
        const actions = el("div","row actions",btn(reject,"",()=>cb.toggle(edit.id),icon(edit.rejected?"undo":"close",14),reject));
        if (edit.before.trim() && edit.before.length <= 80 && !edit.before.includes("\n") && edit.kind !== "rewrite" && edit.kind !== "dictionary")
          actions.append(btn("Always ignore","",()=>cb.ignore(edit.id),icon("plus",14),"Always ignore"));
        box.append(actions);
        return box;
      }
      function show(edit, step) {
        selected = edit.id;
        for (const [id,node] of links) node.setAttribute("aria-current",String(id===selected));
        details.replaceChildren(card(edit,true));
        if (step) details.querySelectorAll(".icon")[step===1?1:0]?.focus({preventScroll:true});
      }
      if (loading || error) {
        const msg = el("div","message"+(error?" error":""),error || ((rewrite?"Rewriting":"Checking") + (rewrite && p.provider && p.provider!=="local"?" with "+names[p.provider]+"…":" locally…")));
        msg.setAttribute("role",error?"alert":"status");
        if (error) msg.append(el("div","row",btn("Retry","",cb.retry,"Retry"),btn("Open settings","",cb.settings,"Settings")));
        else {
          msg.classList.add("row");
          const spinner = icon("spin");
          spinner.classList.add("spin");
          msg.prepend(spinner);
        }
        body.append(msg,el("div","text",text));
      } else {
        if (p.view==="corrected") preview.append(corrected);
        else {
          let offset = 0;
          for (const edit of chosen) {
            preview.append(text.slice(offset,edit.start));
            const diff = el("span","diff");
            diff.setAttribute("role","button");
            diff.setAttribute("aria-label","Review "+edit.kind+" suggestion "+edit.id+" "+edit.before+" → "+edit.after);
            diff.tabIndex = 0;
            diff.addEventListener("keydown",event=>{
              if (event.key === " " || event.key === "Enter" && !event.ctrlKey && !event.metaKey) {
                event.preventDefault();
                diff.click();
              }
            });
            diff.addEventListener("click",()=>{
              if (p.view==="learn") {
                const target = details.children[review.indexOf(edit)];
                if (target) body.scrollTop += target.getBoundingClientRect().top-body.getBoundingClientRect().top;
              } else {
                show(edit);
                const overflow = details.getBoundingClientRect().bottom-body.getBoundingClientRect().bottom;
                if (overflow>0) body.scrollTop += overflow;
              }
            });
            if (edit.before === edit.after) diff.append(el("span","flag",edit.before));
            else {
              if (edit.before) diff.append(el("del","del",word(edit.before)));
              if (edit.before && edit.after) diff.append(" ");
              if (edit.after) diff.append(el("ins","ins",word(edit.after)));
            }
            links.set(edit.id,diff);
            preview.append(diff);
            offset = edit.end;
          }
          preview.append(text.slice(offset));
        }
        body.append(preview,details);
        if (!review.length) details.append(el("div","notice",edits.length?"No suggestions enabled":"No changes suggested"));
        else if (p.view==="learn") details.append(...review.map(e=>card(e,false)));
        else if (p.view==="changes") show(review.find(e=>e.id===selected) || review[0]);
      }
      const copy = btn("Copy","",cb.copy,icon("copy"),"Copy");
      copy.disabled = Boolean(error || loading || !corrected);
      const apply = btn("Apply (Ctrl+Enter)","apply",cb.apply,"Apply",el("kbd","","Ctrl ↵"));
      apply.disabled = Boolean(error || loading || !canApply || text===corrected);
      const footer = el("footer","",copy,apply);
      const status = el("div","notice",notice || "");
      status.setAttribute("role","status");
      status.hidden = !notice;
      panel.replaceChildren(header,modes,...styleRow,tabs,body,status,footer);
      if (scroll) body.scrollTop = scroll;
      if (focus) {
        const scope = focusCard ? Array.from(panel.querySelectorAll(".card")).find(n => n.dataset.edit===focusCard) : panel;
        const key = focus==="Restore" ? "Reject" : focus==="Reject" ? "Restore" : focus;
        const candidates = Array.from(scope?.querySelectorAll('button,select,[role="button"]') || []);
        const target = candidates.find(n=>n.getAttribute("aria-label")===focus) ||
                       candidates.find(n=>n.getAttribute("aria-label")===key) ||
                       panel.querySelector(".tab[aria-pressed=true]");
        target?.focus({preventScroll:true});
      }
    };
  };
})();
