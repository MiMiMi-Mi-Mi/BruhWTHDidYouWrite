#!/usr/bin/python3
"""Per-user native messaging installer for standard Firefox on Linux."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.request

HOST = "bruhwthdidyouwrite.local"
BASE = Path.home() / ".local/share/bruhwthdidyouwrite"
MANIFEST = Path.home() / ".mozilla/native-messaging-hosts" / (HOST + ".json")
NAME = "Qwen3-4B-Instruct-2507-Q4_K_M.gguf"
URL = "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/" + NAME
HASH = "3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597"


def put(path, data, mode=0o600):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as tmp:
        tmp.write(data)
    try:
        os.chmod(tmp.name, mode)
        os.replace(tmp.name, path)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


def get_model():
    path = BASE / NAME
    if path.exists():
        with path.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != HASH:
                raise SystemExit(f"Unexpected checksum. Move {path} aside first.")
        return path
    if shutil.disk_usage(BASE).free < 2_600_000_000:
        raise SystemExit("At least 2.6 GB of free storage is needed.")
    print("Downloading Unsloth Qwen3 4B Instruct 2507 Q4_K_M (2.5 GB)…", flush=True)
    digest = hashlib.sha256()
    with tempfile.NamedTemporaryFile(dir=BASE, delete=False) as tmp:
        try:
            with urllib.request.urlopen(URL, timeout=90) as response:
                if not response.url.startswith("https://"):
                    raise SystemExit("Insecure model URL.")
                while chunk := response.read(1024 * 1024):
                    tmp.write(chunk)
                    digest.update(chunk)
                    if tmp.tell() > 2_600_000_000:
                        raise SystemExit("Unexpected model size.")
                    if tmp.tell() % (100 * 1024**2) == 0:
                        print(f"{tmp.tell() // 1024**2} MiB", flush=True)
            if digest.hexdigest() != HASH:
                raise SystemExit("Checksum failed. Model discarded.")
            tmp.flush()
            os.replace(tmp.name, path)
        finally:
            Path(tmp.name).unlink(missing_ok=True)
    return path


# The Linux download can carry the same offline dictionaries as the reviewer kit.
DICTIONARY_FILES = {
    "de_DE.aff": "646bf3333ac69c23e9d794533ee5241d6f755c359e8fe10a648f87613743d594",
    "de_DE.dic": "4ca3c958b0e5545910999bc246f668840bf8ede3df8e5e6790d05edd5a586c38",
    "en_US.aff": "70fe5778717d097ce2f3326baaa5c1e4d2206d81a5a81d3ea8e11c4770806dd5",
    "en_US.dic": "829a043cf078d1e80e886289a13823454977f442a239a859d2133ea61944aa60",
    "GPL-2": "edaef632cbb643e4e7a221717a6c441a4c1a7c918e6e4d56debc3d8739b233f6",
    "GPL-3": "3972dc9744f6499f0f9b2dbf76696f2ae7ad8af9b23dde66d6af86c9dfb36986",
    "SCOWL.txt": "1d7c0128f6c72d2270bf1b271b37a3a21267f759161b68c4dc6c501574c0892e"
}


def install_dictionaries():
    source = Path(__file__).with_name("dictionaries")
    if not source.is_dir():
        return
    target = BASE / "dictionaries"
    if target.is_symlink():
        raise SystemExit("Cannot install dictionaries into a linked folder.")
    for name, digest in DICTIONARY_FILES.items():
        data = (source / name).read_bytes()
        if hashlib.sha256(data).hexdigest() != digest:
            raise SystemExit("Dictionary verification failed. Extract the Linux bundle again.")
    for name in DICTIONARY_FILES:
        put(target / name, (source / name).read_bytes())


def register(profile=None):
    install_dictionaries()
    put(BASE / "proof.py", Path(__file__).with_name("proof.py").read_bytes())
    put(BASE / "cloud.py", Path(__file__).with_name("cloud.py").read_bytes())
    reg = {"name": HOST, "description": "BruhWTHDidYouWrite writing assistant", "path": str(BASE / "host.py"),
           "type": "stdio", "allowed_extensions": ["bruhwthdidyouwrite@local.invalid"]}
    put(BASE / "host.py", Path(__file__).with_name("host.py").read_bytes(), 0o700)
    if profile:
        put(BASE / "profile.json", json.dumps(profile).encode())
    put(MANIFEST, json.dumps(reg, indent=2).encode())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    choices = parser.add_mutually_exclusive_group(required=True)
    choices.add_argument("--cloud-only", action="store_true", help="Register the helper without downloading a model")
    choices.add_argument("--model", type=Path, help="Local ChatML Instruct GGUF")
    choices.add_argument("--download-model", action="store_true", help="Fetch and verify Qwen3 4B")
    choices.add_argument("--uninstall", action="store_true", help="Keep model and Firefox preferences")
    parser.add_argument("--binary", default="llama-completion")
    parser.add_argument("--profile", choices=["light", "proof", "full", "rewrite"])
    args = parser.parse_args()
    if sys.platform != "linux" or sys.version_info < (3, 11) or os.getuid() == 0:
        raise SystemExit("Run as your regular Linux user with Python 3.11+.")
    os.umask(0o077)
    if MANIFEST.exists() and os.path.normpath(json.loads(MANIFEST.read_text()).get("path", "")) != os.path.normpath(BASE / "host.py"):
        raise SystemExit("A different native registration already exists.")
    if args.uninstall:
        target = BASE / "dictionaries"
        if target.is_dir() and not target.is_symlink():
            for name in DICTIONARY_FILES:
                (target / name).unlink(missing_ok=True)
            if not any(target.iterdir()):
                target.rmdir()
        for path in (MANIFEST, BASE / "profile.json", BASE / "proof.py", BASE / "host.py", BASE / "cloud.py", BASE / "paths.json"):
            path.unlink(missing_ok=True)
        print("Helper registration removed.")
        return
    if args.cloud_only:
        register(args.profile)
        print("Helper registered.")
        if not Path("/usr/bin/secret-tool").is_file():
            print("Install secret-tool (libsecret) and enable a Secret Service keyring before connecting.")
        return
    binary = shutil.which(os.path.expanduser(args.binary))
    if not binary:
        raise SystemExit("Install llama-completion first or pass --binary PATH. See native/README.md.")
    binary = Path(binary).resolve()
    help_text = subprocess.run([binary, "--help"], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                               timeout=15, check=True).stdout
    for flag in (b"--no-conversation", b"--no-escape", b"--json-schema", b"--device",
                 b"--no-display-prompt", b"--no-warmup", b"--file"):
        if flag not in help_text:
            raise SystemExit(f"Incompatible llama-completion. Missing {flag.decode()}.")
    BASE.mkdir(mode=0o700, parents=True, exist_ok=True)
    model = get_model() if args.download_model else args.model.expanduser().resolve()
    with model.open("rb") as f:
        if f.read(4) != b"GGUF":
            raise SystemExit("Expected a GGUF model.")
    put(BASE / "paths.json", json.dumps(dict(model=str(model), binary=str(binary))).encode())
    profile = args.profile
    # Advanced installs with a custom GGUF should activate local Rewrite too.
    if not profile and (BASE / "profile.json").is_file():
        old = json.loads((BASE / "profile.json").read_text())
        profile = "full" if old in ("proof", "full") else "rewrite"
    register(profile)
    print(f"Registered {HOST} for Firefox. Model: {model.name}")


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        raise SystemExit(f"Installation failed: {error}")
