(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const names={local:'Local AI',none:'No provider',openai:'OpenAI',deepseek:'DeepSeek',claude:'Claude',gemini:'Gemini'};
  const links={
    openai:['https://platform.openai.com/api-keys','https://developers.openai.com/api/docs/guides/your-data','OpenAI API billing is separate from ChatGPT Plus.'],
    deepseek:['https://platform.deepseek.com/api_keys','https://cdn.deepseek.com/policies/en-US/deepseek-open-platform-terms-of-service.html'],
    claude:['https://platform.claude.com/settings/keys','https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data'],
    gemini:['https://aistudio.google.com/apikey','https://ai.google.dev/gemini-api/terms','For eligible professional or business use only, age 18+. Paid services required for clients offered in the EEA, UK and Switzerland.']
  };
  const chooser=byId('provider'), credential=byId('credential'), menu=byId('modelId');
  let ai={active:'local',entries:{}}, busy=false;
  function report(message='',error=false) {
    const status=byId('providerResult');
    status.hidden=!message;
    status.textContent=message;
    status.classList.toggle('error',error);
  }
  function forgetInput() {
    const input=byId('apiKey');
    if (input) input.value='';
    credential.replaceChildren();
  }
  function keyField() {
    const label=document.createElement('label');
    label.htmlFor='apiKey';
    label.textContent='API key';
    const input=document.createElement('input');
    input.type='password';
    input.id='apiKey';
    input.autocomplete='off';
    input.spellcheck=false;
    input.maxLength=1024;
    input.placeholder='Paste your API key';
    input.setAttribute('aria-describedby','warningText');
    const actions=document.createElement('div');
    actions.className='actions';
    const button=document.createElement('button');
    button.type='button';
    button.className='primary';
    button.textContent='Connect';
    button.onclick=()=>run('connect');
    input.onkeydown=e=>{
      if (e.key==='Enter' && !e.isComposing) { e.preventDefault();button.click(); }
    };
    actions.append(input,button);
    credential.append(label,actions);
  }
  function render() {
    forgetInput();
    const id=chooser.value, entry=ai.entries[id], local=id==='local';
    byId('activeProvider').textContent='Active · '+names[ai.active];
    byId('localControls').hidden=!local;
    byId('cloudNotice').hidden=local || Boolean(entry);
    byId('linked').hidden=byId('chooseModel').hidden=!entry;
    byId('privacyLink').hidden=local;
    byId('enableRow').hidden=id===ai.active || (!local && !entry);
    byId('enablePrompt').textContent='Use '+names[id]+' for rewrites';
    menu.replaceChildren();
    if (local) return;
    const [create,privacy,billing]=links[id];
    byId('privacyLink').href=privacy;
    byId('getKey').href=create;
    byId('warningText').textContent='Connecting activates '+names[id]+'. With Rewrite set as your shortcut mode, the shortcut immediately sends your selection to '+names[id]+'. This is less private than local AI. Avoid sensitive text. API charges may apply.';
    byId('billing').textContent=billing || '';
    if (!entry) {keyField();return;}
    byId('connectedTo').textContent='Connected to '+names[id];
    for (const model of entry.models) menu.add(new Option(model,model));
    menu.value=entry.model;
  }
  async function run(action) {
    if (busy) return;
    const provider=chooser.value;
    const message={type:'provider',provider,action,model:menu.value};
    if (action==='connect') {
      message.key=byId('apiKey').value.trim();
      byId('apiKey').value='';
      if (!/^[!-~]{8,1024}$/.test(message.key)) return report('Enter a valid API key without spaces.',true);
    }
    busy=true;
    byId('connections').setAttribute('aria-busy','true');
    const controls=byId('connections').querySelectorAll('input,button,select');
    controls.forEach(el=>el.disabled=true);
    report(action==='connect'?'Checking credentials…':action==='disconnect'?'Removing key…':'Saving…');
    try {
      if ((action==='connect' || (action==='activate' && provider!=='local')) &&
          !await browser.permissions.request({data_collection:['authenticationInfo']})) {
        report('Firefox authentication permission was declined. No request sent.',true);
        return;
      }
      const pending=browser.runtime.sendMessage(message);
      delete message.key;
      const result=await pending;
      if (!result?.ok) return report(result?.error || 'Check your helper installation.',true);
      ai=result.ai;
      report(action==='disconnect' ? (ai.active==='none'?'Disconnected. No local model found. Choose a provider.':'Key removed.') : '');
    } catch {
      report('Could not update the connection. Check your Firefox permissions and helper.',true);
    } finally {
      delete message.key;
      busy=false;
      controls.forEach(el=>el.disabled=false);
      byId('connections').setAttribute('aria-busy','false');
      render();
    }
  }
  chooser.onchange=()=>{report();render();};
  menu.onchange=()=>run('model');
  byId('disconnect').onclick=()=>run('disconnect');
  byId('activate').onclick=()=>run('activate');
  window.addEventListener('pagehide',forgetInput);
  window.addEventListener('hashchange',()=>{if(location.hash!=='#model' && byId('apiKey')) byId('apiKey').value='';});
  browser.storage.onChanged.addListener((changes,area)=>{
    if (area==='local' && changes.ai?.newValue) {
      ai=changes.ai.newValue;
      if (!busy) render();
    }
  });
  browser.storage.local.get({ai}).then(data=>{
    ai=data.ai;
    chooser.value=ai.active==='none'?'local':ai.active;
    render();
  }).catch(()=>report('Unable to read connection settings.',true));
})();
