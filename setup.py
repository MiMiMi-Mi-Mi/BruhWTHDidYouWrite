#!/usr/bin/env python3
"""Install the verified Linux x64 CPU runtime and model for this user only."""
import hashlib
import json
import shutil
import venv
import os
from pathlib import Path
import platform
import subprocess
import sys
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
    for name in ("de_DE", "en_US"):
        if not Path(f"/usr/share/hunspell/{name}.dic").is_file():
            print(f"Optional Hunspell dictionary {name} missing. Built-in word lists remain available.")


def main():
    if sys.platform != "linux" or platform.machine() != "x86_64" or os.getuid() == 0:
        raise SystemExit("Run as a regular Linux x86-64 desktop user.")
    if sys.version_info < (3, 11) or not hasattr(tarfile, "data_filter"):
        raise SystemExit("Use Python 3.12 or newer.")
    os.umask(0o077)
    args = sys.argv[1:]
    if args in (["--uninstall"], ["--uninstall", "--remove-models"]):
        subprocess.run([sys.executable, "-I", SOURCE / "install.py", "--uninstall"], check=True)
        if "--remove-models" in args:
            for path in (BASE / "proof-env", ENGINE):
                if path.is_dir() and not path.is_symlink():
                    shutil.rmtree(path)
            for lang, spec in json.loads((SOURCE / "models.json").read_text()).items():
                for name in spec["files"]:
                    (BASE / "models" / lang / name).unlink(missing_ok=True)
            (BASE / "Qwen3-4B-Instruct-2507-Q4_K_M.gguf").unlink(missing_ok=True)
            print("Removed bundled runtimes and models.")
        return 0
    if args not in ([], ["--update"], ["--with-rewrite"], ["--cloud-only"]):
        raise SystemExit("Usage: setup.py [--update | --with-rewrite | --cloud-only | --uninstall [--remove-models]]")
    BASE.mkdir(parents=True, exist_ok=True)
    if args != ["--cloud-only"]:
        if not (3, 12) <= sys.version_info[:2] <= (3, 14):
            raise SystemExit("Use Python 3.12–3.14 for the local models.")
        install_proof()
    if args != ["--with-rewrite"]:
        installer = Path(__file__).resolve().parent / "native/install.py"
        return subprocess.call([sys.executable, "-I", installer, "--cloud-only"])
    install_engine()
    installer = Path(__file__).resolve().parent / "native/install.py"
    return subprocess.call([sys.executable, "-I", installer, "--binary", ENGINE / "llama-completion", "--download-model"])


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, tarfile.TarError, subprocess.SubprocessError) as exc:
        sys.exit(f"Setup failed: {exc}")
