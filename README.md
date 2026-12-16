# BruhWTHDidYouWrite

Proofread English and German text in Firefox on Linux. Select a passage and press **Ctrl+Shift+Space** to check spelling, grammar and punctuation or rewrite it. Review the changes, then press **Ctrl+Enter** to apply.

**[Download 1.1.2 for Linux](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/releases/download/v1.1.2-experimental/BruhWTHDidYouWrite-1.1.2-Linux-signed.zip)** · [Signed XPI only](https://github.com/MiMiMi-Mi-Mi/BruhWTHDidYouWrite/releases/download/v1.1.2-experimental/BruhWTHDidYouWrite-1.1.2.xpi)

Mozilla has signed the Firefox extension. Install it once and it stays installed after restarts. The Linux bundle includes the signed extension and the required helper.

> [!WARNING]
> BruhWTHDidYouWrite is experimental. Check suggestions before applying them.

## Install on Linux

You’ll need **Firefox 140+**, **Python 3.12+** and **x86-64 Linux**. Sandboxed browsers may need extra configuration.

### 1. Download and extract

Extract the Linux bundle above. Open a terminal in the folder containing `setup.py`.

**Moving from an earlier version?** Firefox treats 1.1.2 as a separate add-on. In the old copy, choose **Writing → Back up** and keep the file private. Disconnect saved providers and disable the old copy to avoid shortcut conflicts. After installation, use **Writing → Restore**, check the shortcut and reconnect your providers.

### 2. Install the helper

Both modes need the new helper, even if an earlier version worked. Run **one** command as your regular user.

| Choose | Command | What to expect |
| --- | --- | --- |
| Local AI (default) | `python3 -I setup.py` | Downloads the model and CPU runtime. Allow 3 GB free. Text stays on your computer. |
| Cloud AI | `python3 -I setup.py --cloud-only` | Skips the model download. Earlier model files stay in their original folder. |

### 3. Install in Firefox

1. Press **Ctrl+Shift+A** and select **Extensions**.
2. Open the gear menu and choose **Install Add-on From File…**.
3. Select `BruhWTHDidYouWrite-1.1.2.xpi` from the extracted folder and confirm. Leave the XPI intact.

### 4. Check your first selection

**Local AI** is ready after setup. Try the shortcut in a text box on a web page. Use **Copy** if the editor blocks **Apply**.

**Cloud AI** requires an unlocked Linux Secret Service keyring and `secret-tool` (`libsecret` on Arch or `libsecret-tools` on Debian). Open the extension’s settings, select **AI Provider**, pick DeepSeek, OpenAI, Claude or Gemini, enter your API key and click **Connect**. Allow Firefox’s permission request if prompted.

Cloud checks send your selection to the provider and may cost money. **Disconnect** deletes the saved key from your keyring. [Privacy details](PRIVACY.md) · [Advanced setup and removal](native/README.md)

## Build from source

Run `python3 package.py` in the project folder to create `BruhWTHDidYouWrite-unsigned.zip`. Packaging uses the Python standard library and the included word lists.
