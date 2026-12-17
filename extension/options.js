'use strict';

const $ = id => document.getElementById(id);
const defaults = {
  spelling: true, grammar: true, punctuation: true, capitalization: true, wordLists: true, mode: 'proofread', language: 'auto', explain: 'auto',
  style: 'Natural', instructions: '', device: 'cpu', view: 'changes', dictionary: []
};
const icons = {
  pen: 'M15 5l4 4M4 20l5-1L21 7a2 2 0 000-3l-1-1a2 2 0 00-3 0L5 15z',
  book: 'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  cpu: 'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3',
  shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-5',
  search: 'M18 10.5a7.5 7.5 0 11-15 0 7.5 7.5 0 0115 0zM16 16l5 5',
  reset: 'M4 4v6h6M4 10a8.5 8.5 0 11.6 6',
  plus: 'M5 12h14M12 5v14',
  upload: 'M12 16V3M7 8l5-5 5 5M3 16v5h18v-5',
  download: 'M12 3v13M7 11l5 5 5-5M3 16v5h18v-5',
  delete: 'M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14m-8 4v6m4-6v6'
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', icons[name]);
  svg.append(path);
  const props = {viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-width': '1.7', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'};
  for (const [k,v] of Object.entries(props)) svg.setAttribute(k, v);
  return svg;
}
document.querySelectorAll('[data-icon]').forEach(el => el.prepend(icon(el.dataset.icon)));

function navigate() {
  const page = ['#dictionary', '#model'].includes(location.hash) ? location.hash : '#writing';
  document.querySelectorAll('section').forEach(el => el.hidden = '#' + el.id !== page);
  document.querySelectorAll('nav a').forEach(el => {
    if (el.hash === page) el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', navigate);
navigate();

let notice;
function notify(message, error = false) {
  clearTimeout(notice);
  const el = $('feedback');
  el.textContent = message;
  el.classList.toggle('error', error);
  el.hidden = false;
  notice = setTimeout(() => el.hidden = true, error ? 6000 : 1600);
}
const saveError = () => notify('Could not save your changes. Check Firefox extension storage.', true);

function updateLabels() {
  $('tone').hidden = $('mode').value !== 'rewrite';
  $('checks').hidden = !$('tone').hidden;
  $('count').textContent = $('instructions').value.length + ' / ' + $('instructions').maxLength;
}
function renderSetting(key, value) {
  if (key === 'dictionary') {
    dictionary = value;
    renderWords();
  } else if ($(key).type === 'checkbox') {
    $(key).checked = value;
  } else {
    $(key).value = value;
  }
}
function connectPreferences() {
  for (const control of document.querySelectorAll('[data-setting]')) {
    control.addEventListener('change', async () => {
      if (!document.querySelector('#checks input:checked') && control.type === 'checkbox') {
        control.checked = true;
        notify('Keep at least one proofreading check enabled.', true);
        return;
      }
      updateLabels();
      const value = control.type === 'checkbox' ? control.checked : control.value;
      try {
        await browser.storage.local.set({[control.id]: value});
        notify('Saved');
      } catch {
        renderSetting(control.id, (await browser.storage.local.get(defaults))[control.id]);
        updateLabels();
        saveError();
      }
    });
  }
  $('instructions').addEventListener('input', () => {
    updateLabels();
    browser.storage.local.set({instructions: $('instructions').value}).catch(saveError);
  });
  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    for (const [key, change] of Object.entries(changes)) {
      if (!Object.hasOwn(defaults, key)) continue;
      if (key === 'instructions' && document.activeElement === $('instructions')) continue;
      renderSetting(key, change.newValue ?? defaults[key]);
    }
    updateLabels();
  });
}

const commandName = 'check-selection';
let recording = false;
async function showShortcut() {
  try {
    const commands = await browser.commands.getAll();
    const shortcut = commands.find(c => c.name === commandName)?.shortcut;
    if (recording) return;
    const keys = (shortcut || 'Set shortcut').split('+').map(key => {
      const kbd = document.createElement('kbd');
      kbd.textContent = key;
      return kbd;
    });
    $('shortcut').replaceChildren(...keys);
    $('shortcut').setAttribute('aria-label', 'Change shortcut, ' + (shortcut || 'unassigned'));
  } catch {
    $('shortcut').textContent = 'Unavailable';
  }
}
async function setShortcut(shortcut) {
  recording = false;
  try {
    if (shortcut) await browser.commands.update({name: commandName, shortcut});
    else await browser.commands.reset(commandName);
    notify('Shortcut saved');
  } catch {
    notify('Firefox could not assign that shortcut. Try another combination.', true);
  }
  await showShortcut();
}
$('reset').onclick = () => setShortcut();
$('shortcut').onclick = () => {
  $('shortcut').focus();
  recording = !recording;
  if (recording) $('shortcut').textContent = 'Press keys…';
  else showShortcut();
};
$('shortcut').onblur = () => {
  recording = false;
  showShortcut();
};
$('shortcut').onkeydown = event => {
  if (!recording || event.key === 'Tab') return;
  event.preventDefault();
  if (event.key === 'Escape') {
    recording = false;
    showShortcut();
    return;
  }
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(event.key)) return;
  const key = event.key === ' ' ? 'Space' : event.key.toUpperCase();
  if (!/^(?:Space|[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(key) ||
      (!event.ctrlKey && !event.altKey && !/^F\d+$/.test(key)) || event.metaKey) {
    notify('Use Ctrl or Alt with a letter, number or Space, or use F1–F12. Esc cancels.', true);
    return;
  }
  setShortcut([event.ctrlKey && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', key].filter(Boolean).join('+'));
};
window.addEventListener('focus', showShortcut);

let dictionary = [];
let editing;
const rules = {protect: 'Never correct', prefer: 'Preferred spelling', flag: 'Always flag'};
const normalize = word => word.trim().toLowerCase();
function entryValid(entry) {
  const safe = s => typeof s === 'string' && s.length <= 80 && !/[\p{Cc}\p{Cs}]/u.test(s);
  return entry && safe(entry.word) && entry.word.trim() && typeof entry.rule === 'string' &&
    Object.hasOwn(rules, entry.rule) && safe(entry.replacement) &&
    (entry.rule !== 'prefer' || entry.replacement.trim());
}
function textElement(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function action(glyph, label, handler) {
  const button = document.createElement('button');
  button.className = 'icon ' + glyph;
  button.setAttribute('aria-label', label);
  button.title = label;
  button.append(icon(glyph));
  button.onclick = handler;
  return button;
}
function renderWords() {
  const query = normalize($('query').value);
  const list = $('entries');
  $('total').textContent = dictionary.length;
  $('export').disabled = dictionary.length === 0;
  const fragment = document.createDocumentFragment();
  for (const item of [...dictionary].sort((a,b) => a.word.localeCompare(b.word))) {
    if (!normalize(item.word + ' ' + item.replacement).includes(query)) continue;
    const row = document.createElement('div');
    row.className = 'row';
    const detail = textElement('div', item.word);
    detail.append(textElement('small', rules[item.rule] + (item.replacement ? ' → ' + item.replacement : '')));
    const actions = document.createElement('div');
    actions.className = 'actions';
    actions.append(action('pen', 'Edit ' + item.word, () => editWord(item)),
      action('delete', 'Remove ' + item.word, () => {
        if (confirm('Remove “' + item.word + '” from your dictionary?')) {
          saveWords(dictionary.filter(other => other !== item)).catch(saveError);
        }
      }));
    row.append(detail, actions);
    fragment.append(row);
  }
  if (!fragment.childElementCount) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.append(icon('book'), textElement('b', query ? 'No matching words' : 'Your dictionary is empty'),
      textElement('p', query ? 'Try another search.' : 'Add a name or technical term to keep its spelling exactly as you write it.'));
    fragment.append(empty);
  }
  list.replaceChildren(fragment);
}
async function saveWords(next) {
  await browser.storage.local.set({dictionary: next});
  dictionary = next;
  renderWords();
  notify('Dictionary saved');
}
function ruleFields() {
  $('replacementRow').hidden = $('rule').value === 'protect';
  $('replacement').required = $('rule').value === 'prefer';
  $('replacementLabel').textContent = $('rule').value === 'flag' ? 'Replacement (optional)' : 'Preferred spelling';
}
function editWord(item) {
  editing = item;
  $('editorTitle').textContent = item ? 'Edit word' : 'Add word';
  $('word').value = item?.word || '';
  $('rule').value = item?.rule || 'protect';
  $('replacement').value = item?.replacement || '';
  $('issue').textContent = '';
  ruleFields();
  $('editor').showModal();
  $('word').focus();
}
$('query').oninput = renderWords;
$('add').onclick = () => editWord();
$('cancel').onclick = () => $('editor').close();
$('rule').onchange = ruleFields;
$('form').onsubmit = async event => {
  event.preventDefault();
  const rule = $('rule').value;
  const item = {word: $('word').value.trim(), rule,
    replacement: rule === 'protect' ? '' : $('replacement').value.trim()};
  const issue = $('issue');
  if (!entryValid(item)) {
    issue.textContent = 'Enter a word and complete the rule.';
    return;
  }
  if (editing && !dictionary.includes(editing)) {
    issue.textContent = 'Dictionary changed. Close this window and try again.';
    return;
  }
  const next = dictionary.filter(other => other !== editing);
  if (next.some(other => normalize(other.word) === normalize(item.word))) {
    issue.textContent = 'This word already has a rule.';
    return;
  }
  if (next.length >= 1000) {
    issue.textContent = 'Dictionary full. Remove an entry first.';
    return;
  }
  try {
    $('query').value = '';
    await saveWords([...next, item]);
    $('editor').close();
  } catch {
    issue.textContent = 'Could not save the dictionary. Try again.';
  }
};
$('export').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(dictionary, null, 2)], {type:'application/json'}));
  link.download = 'BruhWTHDidYouWrite-dictionary.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  try {
    if (file.size > 2_000_000) throw Error();
    const entries = JSON.parse(await file.text());
    if (!Array.isArray(entries) || entries.length > 1000 || !entries.every(entryValid)) throw Error();
    const merged = new Map(dictionary.map(item => [normalize(item.word), item]));
    for (const {word, rule, replacement} of entries) {
      if (!merged.has(normalize(word))) merged.set(normalize(word), {
        word: word.trim(), rule, replacement: rule === 'protect' ? '' : replacement.trim()
      });
    }
    if (merged.size > 1000) throw Error();
    await saveWords([...merged.values()]);
  } catch {
    notify('Import failed. Use a BruhWTHDidYouWrite dictionary with up to 1,000 entries total.', true);
  }
};

$('ping').onclick = async () => {
  $('ping').disabled = true;
  $('status').textContent = 'Checking setup…';
  try {
    const result = await browser.runtime.sendMessage({type:'ping'});
    $('status').classList.toggle('error', !result?.ok);
    $('status').textContent = result?.ok ? 'Connected · ' + result.model : result?.error || 'Check the native helper installation.';
  } catch {
    $('status').textContent = 'Could not reach the native helper. Check your installation.';
    $('status').classList.add('error');
  } finally {
    $('ping').disabled = false;
  }
};
async function init() {
  const values = await browser.storage.local.get(defaults);
  for (const key of Object.keys(defaults)) renderSetting(key, values[key]);
  updateLabels();
  connectPreferences();
  await showShortcut();
}
init().catch(() => notify('Could not load preferences. Reopen this page in Firefox.', true));

// Use an allow-list so a settings archive can never introduce other storage keys.
function readBackup(data) {
  // Version 1 archives can come from older product names. Validate every field below.
  if (typeof data?.format!=='string' || !/^[a-zA-Z][a-zA-Z0-9_-]{0,63}\/1$/.test(data.format) || typeof data.shortcut!=='string' || data.shortcut.length>80 ||
      !data.settings || typeof data.settings!=='object') throw Error();
  const settings={};
  for (const [key,example] of Object.entries(defaults)) {
    const value=data.settings[key];
    if (value===undefined && ['punctuation','capitalization'].includes(key)) {
      settings[key]=data.settings[key==='capitalization'?'spelling':'grammar'];
      continue;
    }
    if (key==='dictionary') {
      if (!Array.isArray(value) || value.length>1000 || !value.every(entryValid) ||
          new Set(value.map(x=>normalize(x.word))).size!==value.length) throw Error();
      settings.dictionary=value.map(({word,rule,replacement})=>({word,rule,replacement}));
      continue;
    }
    if (typeof value!==typeof example) throw Error();
    if (key==='instructions') {
      if (value.length>$('instructions').maxLength || value.includes('\0')) throw Error();
    } else if (typeof value==='string' && !Array.from($(key).options).some(o=>o.value===value)) throw Error();
    settings[key]=value;
  }
  if (!settings.spelling && !settings.grammar && !settings.punctuation && !settings.capitalization) throw Error();
  return settings;
}
$('backup').onclick=async()=>{
  try {
    const command=(await browser.commands.getAll()).find(c=>c.name===commandName);
    const data={format:'BruhWTHDidYouWrite/1',shortcut:command.shortcut || '',settings:await browser.storage.local.get(defaults)};
    data.settings=readBackup(data);
    const link=document.createElement('a');
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
    link.download='BruhWTHDidYouWrite-backup.json';
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  } catch { notify('Could not export settings.',true); }
};
$('restore').onclick=()=>$('backupFile').click();
$('backupFile').onchange=async()=>{
  const file=$('backupFile').files[0];
  $('backupFile').value='';
  if (!file) return;
  try {
    if (file.size>2_000_000) throw Error();
    const data=JSON.parse(await file.text());
    const settings=readBackup(data);
    if (!confirm('Replace settings and dictionary with this backup ('+settings.dictionary.length+
        ' entries)? Only restore a backup you trust.')) return;
    await browser.storage.local.set(settings);
    try {
      await browser.commands.update({name:commandName,shortcut:data.shortcut});
      await showShortcut();
      notify('Settings restored');
    } catch { notify('Settings restored. Assign your shortcut manually.',true); }
  } catch { notify('Restore failed. Choose a valid BruhWTHDidYouWrite settings backup.',true); }
};
