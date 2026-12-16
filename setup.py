#!/usr/bin/env python3
"""Install the verified Linux x64 CPU runtime and model for this user only."""
import hashlib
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


def main():
    if sys.platform != "linux" or platform.machine() != "x86_64" or os.getuid() == 0:
        raise SystemExit("Run as a regular Linux x86-64 desktop user.")
    if sys.version_info < (3, 11) or not hasattr(tarfile, "data_filter"):
        raise SystemExit("Use Python 3.12 or newer.")
    os.umask(0o077)
    if sys.argv[1:] == ["--cloud-only"]:
        installer = Path(__file__).resolve().parent / "native/install.py"
        return subprocess.call([sys.executable, "-I", installer, "--cloud-only"])
    if len(sys.argv) != 1:
        raise SystemExit("Usage: python3 -I setup.py [--cloud-only]")
    BASE.mkdir(parents=True, exist_ok=True)
    install_engine()
    installer = Path(__file__).resolve().parent / "native/install.py"
    return subprocess.call([sys.executable, "-I", installer, "--binary", ENGINE / "llama-completion", "--download-model"])


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, tarfile.TarError) as exc:
        sys.exit(f"Setup failed: {exc}")
