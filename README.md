# QuilleX

Select English or German text in Firefox and press **Ctrl+Shift+Space** to check spelling, grammar and punctuation or rewrite a passage. Review the changes, then press **Ctrl+Enter** to apply them.

> [!WARNING]
> QuilleX is experimental. Suggestions can change your meaning. We’re working on Mozilla signing so you can install QuilleX normally. Until then, Firefox removes the temporary extension on restart.

## Install on Linux

You’ll need **Firefox 140+**, **Python 3.12+** and **x86-64 Linux**. Sandboxed browsers may need extra configuration.

### 1. Download and extract

Download [QuilleX-1.1.0-Linux.zip](https://github.com/MiMiMi-Mi-Mi/QuilleX/releases/download/v1.1.0-experimental/QuilleX-1.1.0-Linux.zip). Extract it to a folder you’ll keep. Open a terminal in the folder containing `setup.py`.

### 2. Install the helper

Run **one** command as your regular user. Both modes need the helper.

| Choose | Command | What you need |
| --- | --- | --- |
| Local AI (default) | `python3 -I setup.py` | About 3 GB free for the model and CPU runtime. Text stays on your computer. |
| Cloud AI or helper upgrade | `python3 -I setup.py --cloud-only` | No model download. Keeps existing local models. |

**Upgrading from 1.0.x?** Back up your settings and dictionary first. Run the helper upgrade even if the extension already opens. An old helper can show a misleading “4,000 characters” error when you click **Connect**.

### 3. Load QuilleX in Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on** and select `extension/manifest.json` in the extracted folder.
3. After restarting Firefox, repeat this step only. You can also load the separate unsigned ZIP directly if the helper is already installed.

### 4. Choose how to check text

**Local AI** is ready after the model download. Try the shortcut in a text box on a normal web page. Use **Copy** if the editor blocks **Apply**.

**Cloud AI** requires an unlocked Linux Secret Service keyring and `secret-tool` (`libsecret` on Arch or `libsecret-tools` on Debian). Open **QuilleX → AI Provider**, pick DeepSeek, OpenAI, Claude or Gemini, enter your API key and click **Connect**. Allow Firefox’s permission request if prompted.

Cloud checks send your selection to the provider and may cost money. **Disconnect** deletes the saved key from your keyring. [Privacy details](PRIVACY.md) · [Advanced setup and removal](native/README.md)
