# BruhWTHDidYouWrite

Proofread English and German text in Firefox on Linux. Select a passage and press **Ctrl+Shift+Space** to check spelling, grammar and punctuation or rewrite it. Review the changes, then press **Ctrl+Enter** to apply.

**Version 1.1.2 · Unsigned preview.** This build uses a new Firefox extension ID. Permanent installation requires a fresh Mozilla signature.

> [!WARNING]
> BruhWTHDidYouWrite is experimental. Check suggestions before applying them.

## Install on Linux

You’ll need **Firefox 140+**, **Python 3.12+** and **x86-64 Linux**. Sandboxed browsers may need extra configuration.

### 1. Prepare for a separate installation

If you use an earlier build, choose **Writing → Back up** before switching. Keep the backup private. Disconnect any saved providers in the old copy before uninstalling it. Disable the older extension to avoid shortcut conflicts.

Download and extract the [current source](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/archive/refs/heads/main.zip). Open a terminal in the folder containing `setup.py`.

### 2. Install the helper

Both modes need the new helper, even if an earlier version worked. Run **one** command as your regular user.

| Choose | Command | What to expect |
| --- | --- | --- |
| Local AI (default) | `python3 -I setup.py` | Downloads the model and CPU runtime. Allow 3 GB free. Text stays on your computer. |
| Cloud AI | `python3 -I setup.py --cloud-only` | Skips the model download. Earlier model files stay in their original folder. |

### 3. Test in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `extension/manifest.json` in the extracted folder.
3. Use **Writing → Restore** to import your settings and dictionary. Reconnect any providers separately. Check your shortcut after restoring.

Firefox removes temporary add-ons on restart. Back up changes before closing the browser.

### 4. Check your first selection

**Local AI** is ready after setup. Try the shortcut in a text box on a web page. Use **Copy** if the editor blocks **Apply**.

**Cloud AI** requires an unlocked Linux Secret Service keyring and `secret-tool` (`libsecret` on Arch or `libsecret-tools` on Debian). Open the extension’s settings, select **AI Provider**, pick DeepSeek, OpenAI, Claude or Gemini, enter your API key and click **Connect**. Allow Firefox’s permission request if prompted.

Cloud checks send your selection to the provider and may cost money. **Disconnect** deletes the saved key from your keyring. [Privacy details](PRIVACY.md) · [Advanced setup and removal](native/README.md)

## Build from source

Run `python3 package.py` in the project folder to create `BruhWTHDidYouWrite-unsigned.zip`. Packaging uses the Python standard library and the included word lists.
