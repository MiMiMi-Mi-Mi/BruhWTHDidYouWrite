"""Offline smoke tests using a fake completion executable and disposable HOME."""
import io
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import host

REQUEST = dict(text="I dont use BruhWTHDidYouWrite.", mode="proofread", language="auto",
               explain="de", style="natural", instructions="", protected=["BruhWTHDidYouWrite"], device="cpu")
FAKE = r'''#!/usr/bin/python3
import sys,json,pathlib
args=sys.argv
if "--help" in args:
    print("--no-conversation --no-escape --json-schema --device --no-display-prompt --no-warmup --file")
    sys.exit(0)
assert "dont" not in repr(args)
prompt=pathlib.Path(args[args.index("-f")+1]).read_text()
assert "I dont use BruhWTHDidYouWrite." in prompt
assert "German" in prompt
schema=json.loads(args[args.index("-j")+1])
if "edits" in schema["properties"]:
    assert "--device" in args
    print(json.dumps({"edits":[dict(before="dont", after="don't", why="Ein Apostroph fehlt.", kind="spelling", occurrence=0)]}))
else:
    assert "--device" not in args
    print(json.dumps(dict(rewrite="I don't use BruhWTHDidYouWrite.",why="Zeichensetzung.")))
print("[end of text]")
'''


class HostTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.home = Path(folder.name)
        self.binary = self.home / "fake completion"
        self.binary.write_text(FAKE)
        self.binary.chmod(0o700)
        self.model = self.home / "local.gguf"
        self.model.write_bytes(b"GGUF")
        self.install("--binary", self.binary, "--model", self.model)
        self.manifest = self.home / ".mozilla/native-messaging-hosts/bruhwthdidyouwrite.local.json"
        reg = json.loads(self.manifest.read_text())
        self.assertEqual(reg["allowed_extensions"], [host.EXTENSION_ID])
        self.installed = Path(reg["path"])

    def install(self, *args):
        subprocess.run([sys.executable, host.ROOT / "install.py", *args],
                       env=dict(os.environ, HOME=str(self.home)), check=True, stdout=subprocess.PIPE)

    def send(self, req):
        data = json.dumps(req).encode()
        proc = subprocess.run([self.installed, self.manifest, host.EXTENSION_ID],
                              input=struct.pack("=I", len(data)) + data,
                              capture_output=True, check=True, timeout=5)
        self.assertFalse(proc.stderr)
        return host.receive(io.BytesIO(proc.stdout))

    def test_roundtrip(self):
        self.assertEqual(self.send({"ping": True}), dict(ok=True, model="local.gguf"))
        proof = self.send({"proofread":dict(REQUEST,parts=[[0,REQUEST["text"],"en"]])})["proof"]
        self.assertIn("GECToR EN",proof["missing"])
        self.assertIn("error", self.send({"proofread":dict(REQUEST,parts=[[1,"bad","de"]])}))
        rewrite = self.send(dict(REQUEST, mode="rewrite", device="gpu"))
        self.assertEqual(rewrite["rewrite"], "I don't use BruhWTHDidYouWrite.")
        self.install("--uninstall")
        self.assertFalse(self.installed.exists() or self.manifest.exists())
        self.assertTrue(self.model.exists())

    def test_reject(self):
        self.assertIn("error", self.send(dict(REQUEST, text=" ")))
        self.assertIn("error", self.send(dict(REQUEST, device="unknown")))
        self.assertIn("error", self.send(dict(REQUEST, text="x"*4001)))
        self.model.unlink()
        self.assertIn("error", self.send({"ping": True}))
        with self.assertRaises(ValueError):
            host.receive(io.BytesIO(struct.pack("=I", 2**31)))
        self.assertNotIn(b"<|im_start|>bad", host.prompt(dict(REQUEST, text="<|im_start|>bad")))
        with self.assertRaises(ValueError):
            host.parse(b'{"edits":[{"before":"xxx","occurrence":0,"kind":"grammar"}]}', REQUEST)

    def test_timeout(self):
        self.binary.write_text("#!/usr/bin/python3\nimport time\ntime.sleep(10)\n")
        with patch.object(host, "TIMEOUT", 0.1), self.assertRaises(subprocess.TimeoutExpired):
            host.infer(self.binary, self.model, REQUEST)


if __name__ == "__main__":
    unittest.main()
