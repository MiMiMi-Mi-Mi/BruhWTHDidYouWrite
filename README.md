# BruhWTHDidYouWrite

Select German or English text in Firefox, press **Ctrl+Shift+Space**, review the changes and press **Ctrl+Enter** to apply. The shortcut is customizable. Suggestions are experimental and can be wrong.

**[Install signed 1.1.2 for Linux](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/releases/tag/v1.1.2-experimental)** · [1.1.2 instructions](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/blob/v1.1.2-experimental/README.md)

> **1.2.0 is unsigned development code.** The signed 1.1.2 release still uses the selected provider for ordinary checks. Choose Local AI in 1.1.2 to keep proofreading offline.

## New in 1.2.0

- Proofreading stays on your computer, even with DeepSeek connected. Only choosing cloud **Rewrite** sends selected text to the provider. [Privacy](PRIVACY.md)
- German and English models switch by sentence. Local dictionaries and rules handle typos, grammar and mixed phrases like “den Bug gefixt”.
- Toggle **Spelling**, **Grammar**, **Capitalization** and **Punctuation** independently. The preview updates without making another request.

## Install or update 1.2.0

Use Firefox 140+ on x86-64 Linux, Python 3.12–3.14 with venv and about 2 GB free. Extract the matching source or Linux bundle. Run one command in the folder containing setup.py as your regular user.

| Setup | Command |
| --- | --- |
| Local proofreading with both CPU models | `python3 -I setup.py` |
| Update the helper and models, keep existing Qwen | `python3 -I setup.py --update` |
| Also install Qwen for offline Rewrite (3 GB extra) | `python3 -I setup.py --with-rewrite` |
| Skip model downloads, use local rules and optional cloud Rewrite | `python3 -I setup.py --cloud-only` |

For extra spelling coverage install Hunspell 1.7 and the de_DE and en_US dictionaries. Cloud Rewrite requires secret-tool and an unlocked Linux keyring. Choose **AI Provider → Connect** in settings. API charges may apply.

**Updating from 1.1.2?** Use **Writing → Back up** first. Keep the extension installed. Once the signed 1.2.0 XPI is available, use **Ctrl+Shift+A → Extensions → gear → Install Add-on From File…** and select it. Check the version and your shortcut. For older IDs [migrate to 1.1.2 first](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/releases/tag/v1.1.2-experimental).

**Testing before signing?** Run `python3 package.py` and load the unsigned ZIP temporarily via about:debugging in a separate Firefox profile. The helper is shared by profiles. Update the helper and extension together.

## Uninstall

1. Back up your settings if wanted. Under **AI Provider**, select each connected service and **Disconnect** before removing the extension. This deletes stored keys for that profile.
2. Open **Ctrl+Shift+A → Extensions → … → Remove**.
3. When no other profile needs the helper, run `python3 -I setup.py --uninstall` from the 1.2.0 folder. Append `--remove-models` to also delete the bundled models and runtimes. With 1.1.2 use `python3 -I native/install.py --uninstall` instead. [Details](native/README.md#removal)
