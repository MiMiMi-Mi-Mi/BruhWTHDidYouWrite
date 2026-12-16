# QuilleX

Proofread English and German text in Firefox on Linux. Select a passage and press **Ctrl+Shift+Space** to check spelling, grammar and punctuation or rewrite it. Review the changes, then press **Ctrl+Enter** to apply.

**[Download QuilleX 1.1.0 for Linux](https://github.com/MiMiMi-Mi-Mi/QuilleX/releases/download/v1.1.0-experimental/QuilleX-1.1.0-Linux-signed.zip)** · [Signed XPI only](https://github.com/MiMiMi-Mi-Mi/QuilleX/releases/download/v1.1.0-experimental/QuilleX-1.1.0.xpi)

Mozilla has signed the Firefox extension. **Install it once and it stays installed after restarts.** Both local and cloud checks require the Linux helper.

> [!WARNING]
> QuilleX is experimental. Check suggestions before applying them.

## Install on Linux

You’ll need **Firefox 140+**, **Python 3.12+** and **x86-64 Linux**. Sandboxed browsers may need extra configuration.

### 1. Download and extract

Extract the Linux ZIP linked above. Open a terminal in the folder containing `setup.py`.

**Switching from a temporary install?** In QuilleX, select **Writing → Back up** before removing the temporary copy in `about:debugging`. Restore your backup after installation. You may need to reconnect your provider. Backups exclude API keys.

### 2. Install the helper

If the 1.1.0 helper is already working, skip to step 3 and use the signed XPI alone. Otherwise, run **one** command as your regular user.

| Choose | Command | What to expect |
| --- | --- | --- |
| Local AI (default) | `python3 -I setup.py` | Downloads the model and CPU runtime. Allow 3 GB free. Text stays on your computer. |
| Cloud AI or helper upgrade | `python3 -I setup.py --cloud-only` | Skips the model download and keeps any existing local model. |

If **Connect** reports a 4,000-character limit, upgrade the old helper with the second command and reopen settings.

### 3. Install in Firefox

1. Press **Ctrl+Shift+A** and select **Extensions**.
2. Click the gear icon and choose **Install Add-on From File…**.
3. Select **QuilleX-1.1.0.xpi** from the extracted folder and confirm. Leave the XPI intact.

### 4. Check your first selection

**Local AI** is ready after setup. Try the shortcut in a text box on a web page. Use **Copy** if the editor blocks **Apply**.

**Cloud AI** requires an unlocked Linux Secret Service keyring and `secret-tool` (`libsecret` on Arch or `libsecret-tools` on Debian). Open **QuilleX → AI Provider**, pick DeepSeek, OpenAI, Claude or Gemini, enter your API key and click **Connect**. Allow Firefox’s permission request if prompted.

Cloud checks send your selection to the provider and may cost money. **Disconnect** deletes the saved key from your keyring. [Privacy details](PRIVACY.md) · [Advanced setup and removal](native/README.md)
