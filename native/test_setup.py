"""Exercise the setup menu in an isolated HOME. No provider, network or real user files."""
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
import runpy
from unittest.mock import patch

SETUP = Path(__file__).resolve().parents[1] / "setup.py"


class Menu(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.home = Path(temp.name)
        self.base = self.home / ".local/share/bruhwthdidyouwrite"
        self.env = dict(os.environ, HOME=temp.name, https_proxy="http://127.0.0.1:1", no_proxy="")
        self.manifest = self.home / ".mozilla/native-messaging-hosts/bruhwthdidyouwrite.local.json"
        self.config = self.base / "profile.json"
        self.model = self.base / "models/de/model.onnx"

    def setup(self, keys, *args, fail=False):
        result = subprocess.run([sys.executable, "-I", SETUP, *args], input=keys, text=True,
                                env=self.env, capture_output=True, timeout=10)
        self.assertEqual(result.returncode == 0, not fail, result.stderr)
        return result.stdout

    def request(self, data):
        raw = json.dumps(data).encode()
        proc = subprocess.run([self.base / "host.py"], input=struct.pack("=I", len(raw)) + raw,
                              env=self.env, capture_output=True, check=True, timeout=6)
        return json.loads(proc.stdout[4:])

    def test_model_python_compatibility(self):
        module = runpy.run_path(str(SETUP))
        check = module["supports_proof_models"]
        with patch("sysconfig.get_config_var", return_value=0):
            for minor in (11, 12, 13, 14, 15):
                with patch.object(sys, "version_info", (3, minor, 0)):
                    self.assertEqual(check(), 12 <= minor <= 14)
        with patch("sysconfig.get_config_var", return_value=1):
            self.assertFalse(check())
            with patch.dict(module["install"].__globals__, BASE=self.base):
                with self.assertRaisesRegex(SystemExit, "CPython"):
                    module["install"]("full")
            self.assertFalse(self.base.exists())

    def test_exit_and_invalid_input(self):
        self.setup("bad\n0\n")
        self.assertFalse(self.base.exists())
        self.setup("", "--remove-models", fail=True)
        self.assertFalse(self.manifest.exists())

    def test_light_and_update_dont_run_cached_models(self):
        self.setup("1\n")
        self.model.parent.mkdir(parents=True)
        self.model.write_bytes(b"placeholder")
        self.setup("5\n")
        self.assertEqual(json.loads(self.config.read_text()), "light")
        self.assertFalse(self.request({"ping": True})["rewrite"])
        text = "She has cats."
        req = dict(mode="proofread", text=text, parts=[[0,text,"en"]], language="auto",
                   explain="auto", device="cpu", instructions="", protected=[], style="Natural", lists=False)
        proof = self.request({"proofread": req})["proof"]
        self.assertEqual((proof["loaded"], proof["missing"]), ([], []))
        self.assertTrue(self.model.exists())

    def test_switch_custom_rewrite_and_keep_external_files(self):
        self.setup("1\n")
        binary, model = self.home / "completion", self.home / "user.gguf"
        binary.write_text("#!/bin/sh\nexit 1\n")
        binary.chmod(0o700)
        model.write_bytes(b"GGUF")
        paths = self.base / "paths.json"
        paths.write_text(json.dumps(dict(binary=str(binary), model=str(model))))
        self.setup("4\n")
        self.assertTrue(self.request({"ping": True})["rewrite"])
        self.setup("1\n")
        self.assertIn("error", self.request({"mode":"rewrite"}))
        self.setup("6\ny\n")
        self.assertTrue(model.exists() and binary.exists() and paths.exists())
        self.setup("4\n")
        self.setup("7\n2\ny\n")
        self.assertTrue(model.exists() and binary.exists())
        self.assertFalse(paths.exists() or self.config.exists() or self.manifest.exists())

    def test_cancel_keep_then_clean(self):
        self.setup("", "--cloud-only")
        self.model.parent.mkdir(parents=True)
        self.model.write_bytes(b"placeholder")
        extra = self.model.with_name("custom.gguf")
        extra.touch()
        self.setup("7\n2\nn\n")
        self.assertTrue(self.manifest.exists() and self.model.exists())
        self.setup("7\n1\ny\n")
        self.assertFalse(self.manifest.exists() or self.config.exists())
        self.assertTrue(self.model.exists())
        self.setup("6\ny\n")
        self.assertFalse(self.model.exists())
        self.assertTrue(extra.exists())

    def test_foreign_registration_and_symlinks(self):
        self.setup("1\n")
        self.manifest.write_text('{"path":"/other/helper"}')
        self.setup("7\n2\ny\n", fail=True)
        self.assertTrue(self.config.exists())
        self.manifest.unlink()
        (self.base / "models").symlink_to(self.home)
        self.setup("", "--uninstall", "--remove-models", fail=True)
        self.assertTrue(self.config.exists())

    def test_legacy_profile_and_failed_switch(self):
        self.setup("1\n")
        self.config.unlink()
        self.assertIn("Current setup: light", self.setup("5\n"))
        (self.base / "llama-b7950").mkdir()
        self.setup("4\n", fail=True)
        self.assertEqual(json.loads(self.config.read_text()), "light")
        self.assertTrue(self.manifest.is_file())
