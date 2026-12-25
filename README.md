# BruhWTHDidYouWrite

Select German or English text in Firefox, press **Ctrl+Shift+Space**, review the changes and press **Ctrl+Enter** to apply. The shortcut is customizable. Suggestions are experimental and can be wrong.

**[Signed Firefox extension](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/releases/download/v1.2.3/BruhWTHDidYouWrite-1.2.3.xpi)** · **[Linux setup](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/releases/download/v1.2.3/BruhWTHDidYouWrite-1.2.3-Linux-setup.zip)**

For a new installation, download both files. The helper is shared by your Firefox profiles.

## New in 1.2.3

**Check your saved mode before updating.** Under Writing → Shortcut mode, Proofread stays local. If Rewrite is saved and a cloud provider is active, pressing the shortcut immediately sends the selection to that provider and may incur charges. This also applies to existing Rewrite settings. Popup mode switches affect only the current selection. Review changes before applying them.

The Linux setup wizard now checks Python compatibility for Proofread and Full. Standard CPython 3.14 is recommended. The existing 1.2.2 helper still works.

## Proofread and Rewrite

- Proofread catches more English run-ons, including multiple missing sentence breaks in one selection.
- Proofreading stays on your computer, even with DeepSeek connected. Only choosing cloud **Rewrite** sends selected text to the provider. [Privacy](PRIVACY.md)
- German and English models switch by sentence. Local dictionaries and rules handle typos, grammar and Denglish phrases like “den Bug gefixt”.
- **Proofread** checks spelling, grammar, capitalization and punctuation together. Reject individual suggestions or choose **Rewrite** to rephrase.

## Install or update 1.2.3

Use Firefox 140+ on x86-64 Linux and Python 3.12–3.14 with venv. Extract the Linux setup ZIP. Leave the XPI intact. In the folder containing setup.py, run as your regular user.

```sh
python3 -I setup.py
```

| Choose | Local proofreading | Offline Rewrite | Allow |
| --- | --- | --- | --- |
| 1 · Light | Rules and dictionaries | — | No model downloads |
| 2 · Proofread | Rules, dictionaries and Proofbird DE + EN | — | 2 GB |
| 3 · Full | Same as Proofread | Qwen | 5 GB |
| 4 · Rewrite | Rules and dictionaries | Qwen | 3 GB |

**Using DeepSeek?** Choose **2** for local proofreading. Every setup supports optional cloud Rewrite. Install secret-tool, unlock your Linux keyring and connect under **AI Provider**. API charges may apply. The Linux setup ZIP includes German and English dictionaries for Hunspell 1.7. Without Hunspell, the built-in word lists still work.

**Switch or update** by running the same command again. Choose **1–4** to switch, **5** to refresh the current setup from the extracted files or **6** to delete unused downloads. Switching keeps cached models and Firefox settings.

**In Firefox**, open **Ctrl+Shift+A → Extensions → gear → Install Add-on From File…** and select the signed 1.2.3 XPI. When upgrading, back up under **Writing → Back up** before you start. Keep the existing add-on installed.

## Uninstall

1. Under **AI Provider**, disconnect each saved provider in each profile to remove its key.
2. Run `python3 -I setup.py` and choose **7**. Keep the downloads or delete the bundled models and runtimes.
3. In Firefox, open **Ctrl+Shift+A → Extensions → … → Remove**. [Removal details](native/README.md#removal)
