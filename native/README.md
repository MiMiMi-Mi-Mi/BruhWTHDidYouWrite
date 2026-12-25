# BruhWTHDidYouWrite helper

Start with [installation and updates](../README.md#install-or-update-123). Disconnect keys before uninstalling. Read [privacy](../PRIVACY.md).

## Installer

Run `python3 -I setup.py` for the menu. Option 5 refreshes your installed components using this copy of the project. It does not fetch another release or install the Firefox add-on. If you have a custom GGUF and runtime configured, the Rewrite options reuse them in place of Qwen.

For unattended installs use `--profile light`, `--profile proof`, `--profile full` or `--profile rewrite`. The older flags `--cloud-only` and `--with-rewrite` select Light and Full. Use `--update` to keep the current setup. For an older installation without a saved choice, the installer infers it from the proofing environment and local Rewrite configuration.

## Local proofreading

Proofread and Full fetch [Proofbird German](https://huggingface.co/proofbird/gector-bert-de) and [Proofbird English](https://huggingface.co/proofbird/gector-bert-en) ONNX models by Patrick Andrew Hartnett. Revisions and SHA-256 digests are in models.json. The installer keeps each model's LICENSE and NOTICE beside the weights. Only local inference runs during a check. No remote scripts are loaded. The helper uses a private Python environment with hash-pinned wheels for CPU inference.

The checker reads system Hunspell 1.7 dictionaries from /usr/share/hunspell (de_DE and en_US, .dic and .aff). If system dictionaries are missing, the Linux bundle installs verified fallback data alongside the helper. These are the German LibreOffice de_DE_frami and US English SCOWL files from the reviewer inputs. The Linux bundle includes license texts in native/dictionaries. Source-only installs use the system dictionaries. Missing Hunspell or models leave the built-in checks available. The model suggests single-word changes. Rules handle punctuation and longer changes. Ambiguous phrases and slang can still produce mistakes.

## Optional local Rewrite engine

For the standard Linux desktop Firefox package and Python 3.11+ at `/usr/bin/python3`. Run the following from the extracted project root as your desktop user. The installer targets the regular Firefox profile location. Sandboxed Firefox builds, including Flatpak and Snap, may need additional host integration.

## 1. Locate a trusted llama.cpp build

Use a current [llama.cpp](https://github.com/ggml-org/llama.cpp) installation that includes [llama-completion](https://github.com/ggml-org/llama.cpp/blob/master/tools/completion/README.md). Check with

```sh
command -v llama-completion
```

If missing, one alternative is to build the completion tool from upstream. This example needs Git, CMake, Make or Ninja and a C++ compiler. It uses a CPU build by default. For NVIDIA acceleration with a compatible CUDA toolkit and host compiler, append `-DGGML_CUDA=ON` to the configure command before building. See the [upstream build guide](https://github.com/ggml-org/llama.cpp/blob/master/docs/build.md). Do not enable a server.

```sh
git clone --depth 1 https://github.com/ggml-org/llama.cpp.git "$HOME/.local/src/bruhwthdidyouwrite-llama"
cmake -S "$HOME/.local/src/bruhwthdidyouwrite-llama" -B "$HOME/.local/src/bruhwthdidyouwrite-llama/build" -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF
cmake --build "$HOME/.local/src/bruhwthdidyouwrite-llama/build" --target llama-completion --parallel 4
```

## 2. Register the native app and choose a model

For an installed executable on PATH, use

```sh
python3 native/install.py --download-model
```

For the build above, use

```sh
python3 native/install.py --download-model --binary "$HOME/.local/src/bruhwthdidyouwrite-llama/build/bin/llama-completion"
```

This one-time action checks the binary's help flags, fetches [Unsloth's Qwen3 4B Instruct 2507 Q4_K_M quantization](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/blob/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf) (~2.5 GB, Apache 2.0) over HTTPS and verifies its published SHA-256 digest before registration. The weights and inference binary are separate downloads. To use your own trusted, non-thinking ChatML instruction model instead, replace `--download-model` with `--model "/path/to/model.gguf"`. Keep the model and binary in place. Rerunning the installer refreshes the registration.

Registration writes only to `~/.local/share/bruhwthdidyouwrite/` and `~/.mozilla/native-messaging-hosts/bruhwthdidyouwrite.local.json`. Firefox starts a fresh process for each check. No startup task, network listener, browser login or daemon is needed. The helper uses a Linux anonymous in-memory file for the prompt and does not log the selected text. The executable receives no user text in its command line. Normal OS memory management can include swap and filesystem caches.

## 3. Check operation

Open BruhWTHDidYouWrite settings in Firefox and test the connection. This checks registration and file availability without loading the model. Select the CPU device for a CPU build. To test inference, select a short sentence such as “She dont remember.” on an ordinary web page and use the extension shortcut. Verify the proposed changes before applying. Generated text and explanations may contain mistakes. A device with insufficient VRAM can use CPU mode. GPU selection requests offload, but actual acceleration depends on the local backend.

Each Qwen job has a 120-second limit and a 2,048-token generation budget. Selecting fewer than 4,000 characters is advisable for heavily edited or multilingual text. Complex results can exhaust the context or output budget. Invalid responses trigger an error. Dismissing a review can leave a check running until its completion or timeout. The helper serializes concurrent checks and exits after responding. Run these offline tests for protocol, prompt handling, timeout and installer coverage using a simulated executable.

```sh
python3 -B native/test_host.py
```

## Removal

Disconnect each key before removing Firefox profiles or the helper. Disconnect does not revoke a key at the provider. If you already removed the extension, delete only its saved credentials in the Linux keyring.

For interactive removal, run `python3 -I setup.py` and select **7**. For unattended removal, run `python3 -I setup.py --uninstall` as your normal user. This removes the Firefox registration, helper scripts and configuration. It keeps downloads. To remove the installed Proofbird weights, Python environment, bundled llama.cpp runtime and default Qwen file as well, use `python3 -I setup.py --uninstall --remove-models`. Check for custom files in ~/.local/share/bruhwthdidyouwrite/ first. Remove your downloaded archives or backups separately if desired.
