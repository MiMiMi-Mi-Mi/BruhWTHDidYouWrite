# QuilleX · Firefox for Linux

> [!WARNING]
> **Experimental prerelease.** QuilleX can miss errors, suggest incorrect edits or change your meaning. Review every suggestion before applying it. Keep a copy of important drafts. Some editors do not support undo.

QuilleX checks English and German writing on demand in Firefox for Linux x86-64. Select a passage and press **Ctrl+Shift+Space** (customizable) to review spelling, grammar or a rewrite. Switch checks instantly and compare the suggested changes before applying them.

- **Local processing by default.** The selected text and check preferences go to a local helper running Qwen through llama.cpp. No cloud AI account or always-on model server is required.
- **Personal dictionary.** Protect names, prefer specific spellings or flag words for review.
- **Compatibility.** Firefox 140 or newer on Linux x86-64. The local AI setup downloads the runtime and model. The unsigned extension is for temporary loading in standard Firefox.

[Installation](#install-on-arch-based-linux) · [Privacy](#performance-and-privacy) · [Limitations](#limitations-and-recovery) · [Tests](#development)

## Build from this repository

Run the following command from the project root to create QuilleX-unsigned.zip for testing or Mozilla signing. The build uses the Python standard library and runs offline.

```sh
python3 package.py
```

## 1.1.0 · AI Provider

**Local AI remains the default.** Choose between the local Linux model and optional DeepSeek, OpenAI, Claude or Gemini APIs. Cloud checks send selected text to the provider and can incur charges. Read the [privacy notice](PRIVACY.md) before connecting. API access and billing are separate from chat subscriptions.

### Cloud-only setup or helper upgrade

1. Extract the source archive on Linux. Install the distribution package providing /usr/bin/secret-tool (libsecret on Arch, libsecret-tools on Debian) and enable an unlocked Secret Service keyring. QuilleX refuses plaintext storage.
2. Run the following in the project directory as your desktop user. It registers the helper without downloading llama.cpp or model weights. Existing local model configuration is preserved.

```sh
python3 -I setup.py --cloud-only
python3 package.py
```

3. Load QuilleX-unsigned.zip through about:debugging or reload the updated extension. For temporary installations, back up your dictionary and settings first. Reconnect credentials separately.
4. Open **Settings → AI Provider**. Select a service, follow **Get an API key**, paste the key and click **Connect**. Allow Firefox's authentication permission if prompted. Connection checks model-list access. It cannot verify sufficient credits or access to every listed model. Use a dedicated API key with model listing and text generation permissions.
5. The key field disappears after success. Pick a model or keep the suggested one. Choose **Use provider** to reactivate an existing connection. The popup selector switches for the current review only. **Disconnect** deletes the stored key for that service and returns to a configured local model if available. Otherwise choose a provider.

No API keys are needed for development tests. Run `python3 -B native/test_cloud.py` for offline transport and credential tests. Real service availability and desktop keyring behavior depend on your setup.

## 1.0.3 · Punctuation

Enable Grammar for periods, commas and hyphens. The on-demand rules check selected German and English prose, including common clause boundaries, spacing and compound modifiers. Switching Grammar off hides these suggestions immediately. Review fragments and ambiguous compounds before applying.

## 1.0.2 · German capitalization

Enable Spelling and local word lists in proofread mode. Choose German for short or mixed-language selections. The on-demand worker checks common noun forms locally. Sentence starts and some contextual forms also work without the list. Review ambiguous words, names and new compounds manually.

## 1.0.1 · Switching checks

Spelling covers typos, capitalization and dictionary rules. Grammar covers contractions, punctuation, sentence breaks and agreement. These switches filter the current response locally. They do not call the model again. Rewrite remains separate. Switching from Rewrite directly to Spelling or Grammar activates just that check. Protected entries remain protected in every mode.

The model can mislabel mixed edits. QuilleX separates word-level fixes from broader changes where the mapping is clear. Ambiguous replacements are treated as grammar. Known compounds, proper names and unlisted typos can still need review. Some grammar suggestions are optional clarity improvements. See tests/modes.test.js and tests/test_review.py for the regression cases.

## Release 1.1.0 · Firefox Stable

The build is unsigned. See PRUEFBERICHT.md for installation and signing. For permanent installation use the signed XPI from Mozilla instead of step 3 below. Never upload the full project or personal backups. The ZIP submitted to Mozilla is QuilleX-unsigned.zip. Personal communications and website content are declared because selected drafts may be sent outside Firefox to the local native application. Cloud processing requires an explicit connection and optional Firefox authentication permission.

## Migrate from a temporary build through 1.0.3

The model is unchanged. Refresh the helper with setup.py for the updated proofreading prompt. Replace the old QuilleX-unsigned.zip with this version at the same path and use Reload in about:debugging#/runtime/this-firefox. If you loaded the manifest directly, replace the extension folder instead. Refresh the target website after saving any draft. Once the new settings page is available, choose Writing → Back up before removing the temporary add-on. After installing the signed XPI use Writing → Restore. The backup contains your personal instructions. Export the dictionary before uninstalling any older copy.

### German technical writing in 0.2.1

German proofreading now checks common development terms, capitalization, selected indirect questions, relative clauses and sentence boundaries. Spelling and grammar switches still work separately. The grammar switch can also reposition a programming language in a subordinate clause. German rewrites receive a local review. Concise mode checks for lost attribution in simple tool descriptions. These are limited heuristics. Review suggestions before applying. TESTBERICHT.md contains the German test case and outputs.

### Hybrid proofreading

Version 0.2.0 adds offline spelling suggestions using 31,990 English and 49,339 German entries. The extension starts a worker after a proofreading request, reads bundled lists for the selected language (both for Auto), and releases the worker after matching. No dictionary service, trigger change, new permissions or extra installation is needed. Disable the feature under **Local AI → Local word lists**. Your personal dictionary remains active.

The engine looks for plausible adjacent swaps, extra or missing letters and substitutions. It skips code-like text and avoids ambiguous guesses. The words are ranked by frequency, not an exhaustive vocabulary. Informal words, specialist terms, names and German compounds may be missed or flagged in error. It checks up to 96 distinct unknown tokens and returns up to 64 spelling candidates. It gives the model tentative spellings that fit the existing instruction budget, along with the entire selected text. The model still gets a single request. Rewrite uses the model separately without word-list edits.

The preview combines validated suggestions, respects protected terms, avoids double replacements and warns about unresolved candidates. When the model fails and local suggestions exist, they are labeled as a partial check. You can review or reject them. No cloud fallback is used. See BENCHMARK.md for the model comparison and extension/lexicons/NOTES.txt for licenses.

QuilleX preserves selected paragraphs and line breaks in plain editable text. It checks every selected slice before applying changes in place. If the draft or line layout changes, use Copy or recheck. Rich formatting, tables and embedded items may still require Copy. Multi-paragraph edits use an input event with direct text updates, so undo depends on the editor. Firefox integration tests used a local ProseMirror fixture and simulated AI responses. The live ChatGPT composer was not tested. See PRUEFBERICHT.md for the additional packaged Firefox test with the real local model.

English checks cover lowercase pronouns, common missing apostrophes and keyboard shortcut notation. Grammar suggestions depend on the chosen model. The extension leaves the configured shortcut alone.

## Install on Arch-based Linux

For the local model, follow these instructions. For cloud-only use, follow the shorter setup above.

1. Extract the entire project archive. Open a terminal in the folder containing this README. Use your regular account. You need Python 3.12+, standard Firefox 140+ and about 3 GB of free disk space.
2. Run the following once. This downloads a pinned CPU build of llama.cpp from GitHub and Qwen3 4B Instruct 2507 Q4_K_M from Hugging Face, checks each SHA-256 digest and registers the local helper.

```sh
python3 -I setup.py
```

3. Open **about:debugging#/runtime/this-firefox** in Firefox. Choose **Load Temporary Add-on** and select **QuilleX-unsigned.zip** inside the extracted folder. Leave that inner ZIP intact. Alternatively select **extension/manifest.json**.
4. Open **Extensions → QuilleX** in the toolbar. Under **AI Provider → Local AI**, choose **Test connection**. This verifies the registration and paths. Leave CPU selected for the bundled setup.
5. On a regular site, select “I realy like this app. It work well.” in a text box. Press **Ctrl+Shift+Space**. Use **Ctrl+Enter** to apply or **Esc** to dismiss. The extension won't send your message. If your desktop intercepts the shortcut, click the shortcut in **Writing** and record a new one.

**After restarting Firefox**, temporary extensions must be loaded again. Firefox controls shortcut persistence. QuilleX stores preferences and dictionary entries in local extension storage. Temporary installs and removal can lose data. Back up your dictionary with Export. For a permanent install on release Firefox, submit just **QuilleX-unsigned.zip** for [unlisted signing](https://extensionworkshop.com/documentation/publish/signing-and-distribution-overview/) through your Mozilla developer account, then install the signed XPI. This sends the extension source to Mozilla. No upload or signing is performed by setup. Keep the extension ID unchanged.

## Review a selection

- **Changes** shows the selection with old and new wording inline. Choose a change to see why it was suggested. Reject and restore individual edits. **Always ignore** adds the original expression to your dictionary.
- **Corrected** shows exactly what Apply will insert. **Learn** lists the edits and explanations. Review generated explanations for accuracy.
- Spelling and grammar switches filter the same result locally. At least one stays on. Rewrite and changes to tone or language can request fresh inference. The last settings are remembered. Close and reopen the review after editing settings in another tab.
- The dictionary supports protected words, preferred spelling and flagged expressions with an optional replacement. Flag-only entries leave the text intact. Dictionary matches are case-insensitive, with whole-word boundaries. Code in backticks and recognized links take precedence.
- Choose explanation language separately from writing language. Set it explicitly for German explanations. Use custom instructions for local AI style, for example “Keep casual slang. Explain the specific rule in one sentence.” Avoid putting secrets in preferences.

## Performance and privacy

No page scripts are injected until the configured command. Only the top frame is supported. Firefox gives temporary tab access through activeTab. There are no host permissions for websites, continuous content scripts, clipboard reads or telemetry. The editor uses a closed shadow root to limit styling conflicts. The host page can still interfere with its own UI.

Form controls expose selected text via offsets into their value. QuilleX slices the value immediately and keeps only the selection. It checks field metadata to skip recognizable password, payment and one-time-code fields. Never intentionally select secrets. In local mode only the selection, matching protected strings, spelling hints, modes, language and your instructions are passed to the local process. Text is not saved by QuilleX. Copy writes to the system clipboard and may be retained by clipboard managers. Websites may save applied text.

A keyboard command injects the UI, which uses nativeMessaging to invoke the registered helper. In local mode the helper loads the model on demand and exits after responding. Dismissing a running check requests disconnection. Process shutdown can take several seconds. There is a 120-second timeout. No AI process is required while reading results. Normal OS disk caches may remain. The initial setup uses the network. The official CPU build and model are separate dependencies. Cloud mode instead sends selected text through the helper to the chosen service. See [privacy](PRIVACY.md).

## Limitations and recovery

- Up to 4,000 UTF-16 code units per check. Long selections can exceed the output budget. Use shorter passages if a response fails verification. Models can miss or misclassify errors, invent explanations or alter meaning. Always review before applying.
- Simple text fields, single-node editable text and plain ProseMirror paragraphs support replacement. Read-only text and complex editors may offer only Copy. An edited selection, a canceled beforeinput event or fields with length restrictions can block replacement. Native undo is not guaranteed. Some web apps can revert programmatic edits.
- Internal Firefox pages, restricted Mozilla sites, the address bar and cross-origin frames are unsupported. A toolbar badge signals blocked injection.
- CPU is the default to avoid taking VRAM from games. For GPU acceleration, use the CUDA build instructions in **native/README.md**, rerun the native installer pointing to that binary, then choose **Prefer GPU**. Changing the setting alone does not add CUDA support.
- **Test connection** fails if Firefox cannot locate the host. Sandboxed Firefox distributions may need additional integration. Use the same Linux account for setup and Firefox. See **native/README.md** for offline model paths and removal. The optional CPU setup also installs the engine in ~/.local/share/quillex/llama-b7950/. No system-wide files are changed.

## Development

Plain browser JavaScript and CSS, Python standard library helper, no package manager or transpilation. The extension modules separate selection handling, validation and composition, UI rendering, preferences and native transport. Run from the project directory with Node.js, Python and Playwright's Firefox browser available.

```sh
node --test tests/*.test.js
python3 -B native/test_host.py
python3 -B -m unittest discover -s tests
python3 package.py
```

The automated UI suite uses deterministic mock model responses. The native tests use a temporary executable. For a live smoke test use step 5 above. To verify startup and shutdown, observe llama-completion in your process manager before, during and after a check. No real user text is required.
