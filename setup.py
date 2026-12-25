#!/usr/bin/env python3
"""Manage the per-user Linux helper and its optional offline models."""
import argparse
import ctypes
import hashlib
import json
import shutil
import venv
import os
from pathlib import Path
import platform
import subprocess
import sys
import sysconfig
import tarfile
import tempfile
import urllib.request

URL = "https://github.com/ggml-org/llama.cpp/releases/download/b7950/llama-b7950-bin-ubuntu-x64.tar.gz"
DIGEST = "a163f7fbfed56b46c0a91f03b0bcf6b1fd14fbe70f36f1d2edd89a2c33e14c2d"
BASE = Path.home() / ".local/share/bruhwthdidyouwrite"
ENGINE = BASE / "llama-b7950"


def install_engine():
    if ENGINE.exists():
        if not (ENGINE / "llama-completion").is_file():
            raise SystemExit(f"Engine directory incomplete. Move {ENGINE} aside and retry.")
        return
    print("Downloading llama.cpp b7950 for Linux x86-64 (CPU)…", flush=True)
    with tempfile.TemporaryDirectory(dir=BASE) as folder:
        with urllib.request.urlopen(URL, timeout=90) as response:
            if not response.url.startswith("https://"):
                raise SystemExit("Insecure engine URL.")
            data = response.read(32 * 1024**2)
        if hashlib.sha256(data).hexdigest() != DIGEST:
            raise SystemExit("Engine checksum mismatch. No executable installed.")
        archive = Path(folder) / "runtime.tgz"
        archive.write_bytes(data)
        with tarfile.open(archive, "r:gz") as source:
            needed = [f for f in source if Path(f.name).name in ("LICENSE","llama-completion")
                      or (Path(f.name).name.startswith(("libggml","libllama")) and "rpc" not in f.name)]
            source.extractall(folder, members=needed, filter="data")
        (Path(folder) / ENGINE.name).rename(ENGINE)


SOURCE = Path(__file__).resolve().parent / "native"


def install_proof():
    lock = json.loads((SOURCE / "models.json").read_text())
    for lang, spec in lock.items():
        dest = BASE / "models" / lang
        dest.mkdir(parents=True, exist_ok=True)
        for name, digest in spec["files"].items():
            path = dest / name
            if path.exists():
                with path.open("rb") as current:
                    if hashlib.file_digest(current, "sha256").hexdigest() == digest:
                        continue
            url = f"https://huggingface.co/proofbird/gector-bert-{lang}/resolve/{spec['revision']}/{name}"
            print(f"Downloading Proofbird {lang.upper()} {name}…", flush=True)
            with tempfile.TemporaryDirectory(dir=dest) as folder:
                tmp = Path(folder) / name
                with urllib.request.urlopen(url, timeout=120) as response, tmp.open("wb") as stream:
                    if not response.url.startswith("https://"):
                        raise SystemExit("Insecure model URL.")
                    while chunk := response.read(1024**2):
                        stream.write(chunk)
                        if stream.tell() > 450_000_000:
                            raise SystemExit("Unexpected model size.")
                with tmp.open("rb") as stream:
                    if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
                        raise SystemExit("Model file failed verification. Please retry.")
                tmp.replace(path)
    env = BASE / "proof-env"
    venv.create(env, with_pip=True)
    python = env / "bin/python"
    subprocess.run([python, "-I", "-m", "pip", "--isolated", "install", "--only-binary=:all:",
                    "--no-deps", "--require-hashes", "-r", SOURCE / "inference.txt"], check=True)
    subprocess.run([python, "-I", "-c", "import onnxruntime, tokenizers"], check=True)


def show_dictionary_status():
    try:
        ctypes.CDLL("libhunspell-1.7.so.0")
    except OSError:
        print("Using built-in lists. Install Hunspell 1.7 for additional dictionary checks.")
        return
    for name in ("de_DE", "en_US"):
        for folder in (Path("/usr/share/hunspell"), BASE / "dictionaries"):
            if all((folder / (name + suffix)).is_file() for suffix in (".aff", ".dic")):
                print(f"{name} dictionary available.")
                break
        else:
            print(f"Using built-in lists for {name}. The Linux bundle includes additional dictionaries.")


PROFILES = {
    "light": "Light       Local rules and dictionaries only (no model download)",
    "proof": "Proofread   German + English Proofbird models (allow 2 GB)",
    "full": "Full        Proofbird and offline Qwen Rewrite (allow 5 GB)",
    "rewrite": "Rewrite     Local rules and offline Qwen Rewrite (allow 3 GB)",
}
QWEN = BASE / "Qwen3-4B-Instruct-2507-Q4_K_M.gguf"
MANIFEST = Path.home() / ".mozilla/native-messaging-hosts/bruhwthdidyouwrite.local.json"


def current_profile():
    if not MANIFEST.is_file():
        return None
    if os.path.normpath(json.loads(MANIFEST.read_text()).get("path", "")) != os.path.normpath(BASE / "host.py"):
        raise SystemExit("Another helper owns this registration. Nothing changed.")
    path = BASE / "profile.json"
    if path.exists():
        try:
            profile = json.loads(path.read_text())
            if profile in PROFILES:
                return profile
        except (ValueError, TypeError):
            pass
        print("Profile damaged. Select a setup to repair it.")
        return None
    # Infer the active components of a pre-menu installation.
    proof = (BASE / "proof-env/bin/python").is_file()
    rewrite = (BASE / "paths.json").is_file()
    return ("full" if rewrite else "proof") if proof else ("rewrite" if rewrite else "light")


def native(*args):
    subprocess.run([sys.executable, "-I", SOURCE / "install.py", *args], check=True)


def supports_proof_models():
    # The pinned inference wheels target standard CPython builds only.
    return (sys.implementation.name == "cpython"
            and (3, 12) <= sys.version_info[:2] <= (3, 14)
            and not sysconfig.get_config_var("Py_GIL_DISABLED"))


def install(profile):
    needs_proof = profile in ("proof", "full")
    if needs_proof and not supports_proof_models():
        raise SystemExit("Proofread and Full require standard CPython 3.12–3.14. "
                         "If installed, run python3.14 -I setup.py with the same options. "
                         "Light also supports cloud Rewrite without model downloads.")
    BASE.mkdir(parents=True, exist_ok=True)
    if needs_proof:
        install_proof()
    if profile in ("rewrite", "full"):
        config = BASE / "paths.json"
        if config.is_file():
            paths = json.loads(config.read_text())
            if paths.get("model") != str(QWEN) or paths.get("binary") != str(ENGINE / "llama-completion"):
                # Never replace or execute a user-configured external engine on update.
                if not all(Path(paths.get(k, "")).is_file() for k in ("binary", "model")):
                    raise SystemExit("Custom Rewrite files missing. Repair the custom setup first.")
                native("--cloud-only", "--profile", profile)
                print("Keeping your custom local Rewrite engine.")
                return
        install_engine()
        native("--binary", ENGINE / "llama-completion", "--download-model", "--profile", profile)
    else:
        native("--cloud-only", "--profile", profile)


def prune(profile):
    """Delete only the inactive managed components, never paths from a user's config."""
    if profile not in ("proof", "full"):
        env = BASE / "proof-env"
        if env.is_dir():
            shutil.rmtree(env)
        for lang, spec in json.loads((SOURCE / "models.json").read_text()).items():
            for name in spec["files"]:
                (BASE / "models" / lang / name).unlink(missing_ok=True)
    if profile not in ("rewrite", "full"):
        if ENGINE.is_dir():
            shutil.rmtree(ENGINE)
        QWEN.unlink(missing_ok=True)


def menu(current):
    print("\nBruhWTHDidYouWrite 1.2.3  ·  Linux setup")
    print("Python:", platform.python_version())
    if not supports_proof_models():
        print("Options 2 and 3 need standard CPython 3.12–3.14. Prefer 3.14.")
    print("Current setup:", current or "not configured")
    print("All setups proofread locally. Cloud Rewrite is optional in every setup.")
    print("Switching keeps downloads for reuse. Firefox settings and API keys stay separate.\n")
    for number, (key, label) in enumerate(PROFILES.items(), 1):
        print(f"  {number}  {label}" + ("  [active]" if current == key else ""))
    print("\n  5  Update or repair the current setup from this folder")
    print("  6  Remove inactive model downloads and runtimes")
    print("  7  Uninstall the Linux helper")
    print("  0  Exit\n")
    while True:
        choice = input("Choose [0-7]: ").strip()
        if choice in ("", "0"):
            return None, False
        if choice in ("1", "2", "3", "4"):
            return list(PROFILES)[int(choice)-1], False
        if choice == "5" and current:
            return current, False
        if choice == "6":
            if not current and MANIFEST.exists():
                print("Choose a setup first.")
                continue
            items = []
            if current not in ("proof", "full"):
                items.append("Proofbird and its Python environment")
            if current not in ("rewrite", "full"):
                items.append("Qwen and llama.cpp")
            if not items:
                print("All model components are active.")
                continue
            if input("Delete " + ", ".join(items) + " if present? [y/N] ").lower() == "y":
                return "prune", False
            return None, False
        if choice == "7":
            print("This affects all Firefox profiles for this Linux user.")
            print("Disconnect API keys in each profile first. Remove the extension in Firefox separately.")
            print("  1  Uninstall helper and keep downloads\n  2  Uninstall helper and delete bundled models and runtimes")
            answer = input("Choose [1/2, Enter to cancel]: ").strip()
            if answer in ("1", "2") and input("Confirm uninstall [y/N]: ").lower() == "y":
                return "uninstall", answer == "2"
            return None, False
        print("Select an available setup first." if choice == "5" else "Choose a listed number.")


def main():
    parser = argparse.ArgumentParser(description=__doc__, epilog="Run without options for the setup menu.")
    action = parser.add_mutually_exclusive_group()
    action.add_argument("--profile", choices=PROFILES)
    action.add_argument("--cloud-only", dest="profile", action="store_const", const="light")
    action.add_argument("--with-rewrite", dest="profile", action="store_const", const="full")
    action.add_argument("--update", action="store_true", help="Refresh the active setup from this folder")
    action.add_argument("--uninstall", action="store_true")
    parser.add_argument("--remove-models", action="store_true", help="Delete managed models and runtimes on uninstall")
    args = parser.parse_args()
    if args.remove_models and not args.uninstall:
        parser.error("--remove-models requires --uninstall")
    if sys.platform != "linux" or platform.machine() != "x86_64" or os.getuid() == 0:
        raise SystemExit("Run as a regular Linux x86-64 desktop user.")
    if sys.version_info < (3, 11) or not hasattr(tarfile, "data_filter"):
        raise SystemExit("Use Python 3.12 or newer.")
    os.umask(0o077)
    for path in (BASE, BASE / "models", BASE / "models/de", BASE / "models/en", BASE / "proof-env", ENGINE, QWEN):
        if path.is_symlink():
            raise SystemExit(f"Refusing to modify a linked location: {path.name}")
    current = current_profile()
    choice, remove = args.profile, args.remove_models
    if args.uninstall:
        choice = "uninstall"
    elif args.update:
        if not current:
            parser.error("No current setup. Run setup.py without options to choose one.")
        choice = current
    elif not choice:
        choice, remove = menu(current)
    if not choice:
        print("No changes made.")
        return
    if choice == "uninstall":
        native("--uninstall")
        if remove:
            prune(None)
            print("Removed bundled downloads.")
        print("Remove the add-on in Firefox under Ctrl+Shift+A if you no longer need it.")
    elif choice == "prune":
        prune(current)
        print("Inactive bundled downloads removed.")
    else:
        install(choice)
        show_dictionary_status()
        print(f"Active setup: {choice}. Compatible with Firefox extension versions 1.2.2 and 1.2.3.")
        print("Run this installer again to switch, update or uninstall.")


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (EOFError, KeyboardInterrupt):
        sys.exit("\nSetup canceled.")
    except (OSError, ValueError, tarfile.TarError, subprocess.SubprocessError) as exc:
        sys.exit(f"Setup failed: {exc}")
