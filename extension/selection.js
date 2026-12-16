(() => {
  "use strict";

  // These are guardrails for recognizable sensitive fields, not content scanning.
  const sensitiveName = /pass(?:word|code|phrase)|passwd|(?:^|[^a-z])(?:pwd|otp|pin|cvc|cvv|cc|iban|2fa|mfa)(?:[^a-z]|$)|onetime(?:code|password)|card(?:holder|number|expiry|code|no)|securitycode|verificationcode|creditcard|cc(?:num|exp|csc)|api(?:key|token)/i;
  function sensitive(element) {
    for (let node = element; node; node = node.parentElement || node.getRootNode().host) {
      if (node.matches('input[type="password" i], [data-private], [data-sensitive]')) return true;
      if (/(?:^|\s)(?:cc-\S+|current-password|new-password|one-time-code)(?:\s|$)/i.test(node.getAttribute("autocomplete") || "")) return true;
      for (const attr of ["id", "name", "aria-label", "placeholder"]) {
        const name = node.getAttribute(attr) || "";
        if (sensitiveName.test(name) || sensitiveName.test(name.replace(/[\s_-]/g, ""))) return true;
      }
    }
    return false;
  }

  const complex = element => !!element.closest(
    '.monaco-editor,.CodeMirror,.cm-editor'
  );

  function capture() {
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    if (active && sensitive(active)) return null;

    if (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) {
      if (active instanceof HTMLInputElement && !["text", "search", "url"].includes(active.type)) return null;
      const start = active.selectionStart, end = active.selectionEnd;
      if (start == null || end == null || start === end) return null;
      // Firefox has no selectedText API for form controls. Keep only the selected slice.
      const text = active.value.slice(start, end);
      if (!text.trim()) return null;
      const direction = active.selectionDirection;
      const editable = !active.readOnly && !active.disabled && !complex(active);
      return session(active, text, active.getBoundingClientRect(), editable, {
        valid: () => !active.disabled && !active.readOnly &&
          active.selectionStart === start && active.selectionEnd === end &&
          active.value.slice(start, end) === text,
        select: () => active.setSelectionRange(start, end, direction),
        accepts: value => !(active instanceof HTMLInputElement && /[\r\n]/.test(value)) &&
          (active.maxLength < 0 || active.textLength - (end - start) + value.length <= active.maxLength),
        replace: value => active.setRangeText(value, start, end, "end")
      });
    }

    const selection = window.getSelection();
    if (!selection || selection.rangeCount !== 1 || selection.isCollapsed) return null;
    const range = selection.getRangeAt(0).cloneRange();
    const node = range.startContainer;
    const startElement = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    const last = range.endContainer;
    const endElement = last.nodeType === Node.ELEMENT_NODE ? last : last.parentElement;
    if (!startElement || !endElement || sensitive(startElement) || sensitive(endElement)) return null;
    // Validate the entire selected subtree before reading text, including
    // read-only selections and early returns for unsupported formatting.
    const tree = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_ELEMENT, {
      acceptNode: child => range.intersectsNode(child) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
    });
    for (let child=tree.nextNode(); child; child=tree.nextNode()) {
      if (sensitive(child) || child.matches('script,style,noscript,[hidden]')) return null;
    }
    let text = range.toString();
    if (!text.trim()) return null;
    const rect = range.getBoundingClientRect();
    // Locate the editing host from the selected range. A page may move
    // focus to a wrapper or toolbar before Firefox delivers the command.
    let editor = startElement;
    while (editor.parentElement?.isContentEditable) editor = editor.parentElement;
    const copyOnly = reason => ({
      text, rect, reason, canApply:false, apply:()=>false, restore:()=>false, cleanup() {}
    });
    if (!startElement.isContentEditable || !endElement.isContentEditable ||
        !editor.contains(last) || !editor.isContentEditable)
      return copyOnly('Select text inside a single editable field.');
    if (complex(editor)) return copyOnly('Code editors manage their own document.');
    if (editor.closest('[aria-readonly="true"],[aria-disabled="true"]'))
      return copyOnly('The editor is marked read-only.');
    if (text.length>4000) return copyOnly('Select up to 4,000 characters.');

    // Ctrl+A often leaves the endpoints on the surrounding DIV, not
    // the text. Narrow to the *selected* characters, excluding trailing
    // placeholder BRs and empty wrappers. Never inspect unselected values.
    const walker = document.createTreeWalker(editor,NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,{
      acceptNode(n) {
        return range.intersectsNode(n) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    let firstText, lastText, block, breaks = 0, pendingParagraphs = 0;
    const lines = [[]];
    const paragraph = 'p,div,li,blockquote,pre,h1,h2,h3,h4,h5,h6,td,th';
    for (let n=walker.nextNode(); n; n=walker.nextNode()) {
      if (n.nodeType===Node.ELEMENT_NODE) {
        if (n.matches('[contenteditable="false"],img,video,audio,svg,button,input,textarea,iframe,[data-mention]'))
          return copyOnly('The selection includes an embedded item. Select just the text.');
        if (firstText && n.matches('p,div,li,blockquote,pre,h1,h2,h3,h4,h5,h6,td,th')) pendingParagraphs++;
        if (n.matches('br:not(.ProseMirror-trailingBreak)') && firstText && block.contains(n)) breaks++;
        continue;
      }
      const from = n===node ? range.startOffset : 0;
      const to = n===last ? range.endOffset : n.length;
      if (from>=to) continue;
      const parent = n.parentElement;
      if (!parent.isContentEditable || sensitive(parent)) return null;
      const line = parent.closest(paragraph) || editor;
      if (block && block!==line) {
        if (!block.matches('p,div') || !line.matches('p,div'))
          return copyOnly('Select plain paragraphs without lists or tables.');
        breaks += Math.max(1,pendingParagraphs);
      }
      while (breaks>0) {lines.push([]);breaks--;}
      pendingParagraphs = 0;
      const parts = n.substringData(from,to-from).split('\n');
      let offset = from;
      for (const [i,part] of parts.entries()) {
        if (i) lines.push([]);
        if (part.length) lines.at(-1).push({n,offset,part});
        offset += part.length+1;
      }
      block = line;
      firstText ??= {n,from};
      lastText = {n,to};
    }
    if (!firstText || !lastText) return copyOnly('No editable characters in this selection.');
    const saved = document.createRange();
    saved.setStart(firstText.n,firstText.from);
    saved.setEnd(lastText.n,lastText.to);
    if (saved.toString()!==text) return copyOnly('Selection boundaries could not be verified.');
    const raw = text;
    if (lines.length>1) text = lines.map(row=>row.map(piece=>piece.part).join('')).join('\n');
    if (firstText.n!==lastText.n) {
      const fragment = saved.cloneContents();
      if (fragment.querySelector(':not(span,p,div,br),span[style],[contenteditable="false"]') ||
          firstText.n.parentElement.closest('b,strong,i,em,a,code,u,s,mark') !==
          lastText.n.parentElement.closest('b,strong,i,em,a,code,u,s,mark'))
        return copyOnly('Select one formatting style at a time.');
    }
    if (lines.length>1) return multiSession(editor,saved,raw,text,rect,selection,lines);
    return editorSession(editor,saved,text,rect,selection);
  }

  // Keep the existing block and BR nodes. A single insertText command across
  // blocks merges paragraphs in Firefox. Preflight every slice, then change
  // only the selected characters in reverse order in one synchronous edit.
  function multiSession(editor,range,raw,text,rect,selection,lines) {
    const original = selection.getRangeAt(0).cloneRange();
    const same = (a,b) => a.startContainer===b.startContainer && a.startOffset===b.startOffset &&
      a.endContainer===b.endContainer && a.endOffset===b.endOffset;
    const source = text.split('\n');
    return session(editor,text,rect,true,{
      valid() {
        if (!editor.isContentEditable || editor.closest('[aria-readonly="true"],[aria-disabled="true"]') ||
            range.toString()!==raw) return false;
        if (selection.rangeCount && !selection.isCollapsed && editor.contains(selection.anchorNode)) {
          const live=selection.getRangeAt(0);
          if (!same(live,range) && !same(live,original)) return false;
        }
        return lines.every(row=>row.every(({n,offset,part})=>editor.contains(n) &&
          n.parentElement.isContentEditable && !sensitive(n.parentElement) &&
          n.substringData(offset,part.length)===part));
      },
      select() {
        selection.removeAllRanges();
        selection.addRange(range.cloneRange());
      },
      accepts(value) {
        const updated=value.split('\n');
        return updated.length===lines.length && updated.every((line,i)=>
          Boolean(line.trim())===Boolean(source[i].trim()) && (lines[i].length || !line));
      },
      replace(value) {
        const updated=value.split('\n');
        for (let i=lines.length-1;i>=0;i--) {
          if (updated[i]===source[i]) continue;
          for (let j=lines[i].length-1;j>=0;j--) {
            const {n,offset,part}=lines[i][j];
            n.replaceData(offset,part.length,j===0 ? updated[i] : '');
          }
        }
        selection.collapseToEnd();
      }
    });
  }

  // Use native editing so Firefox notifies the page and its undo manager.
  function editorSession(editor, range, text, rect, selection) {
    const start = range.startContainer, end = range.endContainer;
    const from = range.startOffset, to = range.endOffset;
    const same = r => r.startContainer===start && r.endContainer===end &&
      r.startOffset===from && r.endOffset===to;
    const original = selection.getRangeAt(0).cloneRange();
    const unchanged = r => r.startContainer===original.startContainer &&
      r.endContainer===original.endContainer && r.startOffset===original.startOffset &&
      r.endOffset===original.endOffset;
    return session(editor,text,rect,true,{
      valid() {
        if (!editor.isContentEditable || !editor.contains(start) || !editor.contains(end) ||
            !start.parentElement?.isContentEditable || !end.parentElement?.isContentEditable ||
            sensitive(start.parentElement) || sensitive(end.parentElement) ||
            editor.closest('[aria-readonly="true"],[aria-disabled="true"]') ||
            !same(range) || range.toString()!==text) return false;
        if (selection.rangeCount && editor.contains(selection.anchorNode) && !selection.isCollapsed) {
          const live = selection.getRangeAt(0);
          return same(live) || unchanged(live);
        }
        return true;
      },
      select() {
        selection.removeAllRanges();
        selection.addRange(range.cloneRange());
      },
      accepts: value => !/[\r\n]/.test(value),
      insert(value) {
        if (selection.rangeCount!==1 || !same(selection.getRangeAt(0)) ||
            selection.getRangeAt(0).toString()!==text || !editor.matches(':focus')) return false;
        let inserted = false;
        const onInput = () => { inserted = true; };
        editor.addEventListener('input',onInput,true);
        // Firefox can coalesce spaces outside a selection while replacing
        // a complete inline span in a whitespace-collapsing editor.
        const style = editor.style;
        const old = style.getPropertyValue('white-space');
        const priority = style.getPropertyPriority('white-space');
        const preserve = ['normal','nowrap'].includes(getComputedStyle(start.parentElement).whiteSpace);
        try {
          if (preserve) style.setProperty('white-space','pre-wrap','important');
          return document.execCommand('insertText',false,value) && inserted;
        } catch { return false; }
        finally {
          editor.removeEventListener('input',onInput,true);
          if (preserve && style.getPropertyValue('white-space')==='pre-wrap')
            style.setProperty('white-space',old,priority);
        }
      }
    });
  }

  function session(element, text, rect, editable, adapter) {
    let stale = false, disposed = false;
    const invalidate = () => { stale = true; };
    // Only the active editor is observed, without retrieving old text.
    const observer = editable && element.isContentEditable ? new MutationObserver(invalidate) : null;
    observer?.observe(element, { childList: true, characterData: true, subtree: true,
      attributeFilter: ['data-private','data-sensitive','aria-readonly','aria-disabled','contenteditable',
        'autocomplete','hidden','id','name','aria-label','placeholder'] });
    if (editable) element.addEventListener("input", invalidate, true);
    function cleanup() {
      disposed = true;
      observer?.disconnect();
      if (editable) element.removeEventListener("input", invalidate, true);
    }
    function valid() {
      if (observer?.takeRecords().length) stale = true;
      return editable && !disposed && !stale && element.isConnected &&
        !sensitive(element) && !complex(element) && adapter.valid();
    }
    function restore() {
      if (!valid()) return false;
      element.focus({ preventScroll: true });
      if (!valid() || !element.matches(":focus")) return false;
      adapter.select();
      return valid();
    }
    function apply(value) {
      if (typeof value !== "string" || value === text || !value.trim() ||
          !adapter.accepts(value) || !restore()) return false;
      if (adapter.insert) {
        if (!adapter.insert(value)) return false;
        cleanup();
        return true;
      }
      const details = { bubbles: true, composed: true, inputType: "insertReplacementText", data: value };
      // A host may cancel or change its own contents while handling beforeinput.
      if (!element.dispatchEvent(new InputEvent("beforeinput", { ...details, cancelable: true })) ||
          !valid() || !adapter.accepts(value)) return false;
      adapter.replace(value);
      cleanup();
      element.dispatchEvent(new InputEvent("input", details));
      return true;
    }
    return { text, rect,
      get reason() {
        if (editable) return 'The draft or selection changed. Select it again to recheck.';
        if (complex(element)) return 'Code editors manage their own document.';
        if (!element.isContentEditable && !element.matches('input,textarea') || element.readOnly)
          return 'Select text in an editable field to use Apply.';
        return 'This field is disabled.';
      },
      get canApply() { return valid(); }, apply, restore, cleanup };
  }

  globalThis.QuillSelection = Object.freeze({ capture });
})();
