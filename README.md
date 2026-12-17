# BruhWTHDidYouWrite

Select German or English text in Firefox, press **Ctrl+Shift+Space**, review the changes and press **Ctrl+Enter** to apply. The shortcut is customizable. Suggestions are experimental and can be wrong.

**[Install signed 1.1.2 for Linux](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/releases/tag/v1.1.2-experimental)** · [1.1.2 instructions](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/blob/v1.1.2-experimental/README.md)

> **1.2.0 is unsigned development code.** The signed 1.1.2 release still uses the selected provider for ordinary checks. Choose Local AI in 1.1.2 to keep proofreading offline.

## New in 1.2.0

- Proofreading stays on your computer, even with DeepSeek connected. Only choosing cloud **Rewrite** sends selected text to the provider. [Privacy](PRIVACY.md)
- German and English models switch by sentence. Local dictionaries and rules handle typos, grammar and mixed phrases like “den Bug gefixt”.
- Toggle **Spelling**, **Grammar**, **Capitalization** and **Punctuation** independently. The preview updates without making another request.

## Install or update 1.2.0

Use Firefox 140+ on x86-64 Linux and Python 3.12–3.14 with venv. Extract the matching 1.2.0 bundle or source. In the folder containing setup.py, run as your regular user.

```sh
python3 -I setup.py
```

| Choose | Local proofreading | Offline Rewrite | Allow |
| --- | --- | --- | --- |
| 1 · Light | Rules and dictionaries | — | No model downloads |
| 2 · Proofread | Rules, dictionaries and Proofbird DE + EN | — | 2 GB |
| 3 · Full | Same as Proofread | Qwen | 5 GB |
| 4 · Rewrite | Rules and dictionaries | Qwen | 3 GB |

**Using DeepSeek?** Choose **2** for local proofreading. Every setup supports optional cloud Rewrite. Install secret-tool, unlock your Linux keyring and connect under **AI Provider**. API charges may apply. Hunspell 1.7 with de_DE and en_US adds spelling coverage.

**Switch or update** by running the same command again. Choose **1–4** to switch, **5** to refresh the current setup from the extracted files or **6** to delete unused downloads. Switching keeps cached models and Firefox settings. The helper is shared by all Firefox profiles for your Linux user.

**Firefox installation is separate.** Back up under **Writing → Back up**. Keep 1.1.2 installed when upgrading. Once signed, choose **Ctrl+Shift+A → Extensions → gear → Install Add-on From File…** and select the 1.2.0 XPI. Update the helper and extension together. For temporary testing, run `python3 package.py` and load the ZIP via about:debugging.

## Uninstall

1. Under **AI Provider**, disconnect each saved provider in each profile to remove its key.
2. Run `python3 -I setup.py` and choose **7**. Keep the downloads or delete the bundled models and runtimes.
3. In Firefox, open **Ctrl+Shift+A → Extensions → … → Remove**. [Removal details](native/README.md#removal)
