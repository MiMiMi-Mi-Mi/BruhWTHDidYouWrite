"""Offline checks with synthetic credentials and stubbed provider transports."""
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch, Mock

import cloud
import host

PROFILE = '0' * 32
TEST_VALUE = 'unit-test-only'
REQUEST = dict(text="Hello.", mode="proofread", language="en", explain="auto", style="Natural",
               device="cpu", instructions="private style instructions", protected=["private entry"])
MODELS = dict(openai="gpt-4o-mini", deepseek="deepseek-v4-flash",
              claude="claude-haiku-4-5", gemini="gemini-2.5-flash")


def invoke(action, provider="openai", **fields):
    return host.handle({"cloud": dict(action=action, provider=provider, profile=PROFILE, **fields)})


class CloudTests(unittest.TestCase):
    def test_cloud_only_setup_and_isolated_process(self):
        with tempfile.TemporaryDirectory() as home:
            setup = Path(__file__).resolve().parents[1] / 'setup.py'
            env = dict(os.environ, HOME=home)
            subprocess.run([sys.executable, "-I", setup, "--cloud-only"], check=True,
                           env=env, stdout=subprocess.PIPE, timeout=8)
            root = Path(home) / ".local/share/bruhwthdidyouwrite"
            self.assertEqual({f.name for f in root.iterdir()}, {"host.py", "cloud.py", "proof.py", "profile.json"})
            raw = json.dumps({"cloud": {"action":"check", "provider":"invalid", "profile":PROFILE}}).encode()
            result = subprocess.run([root / "host.py"], input=struct.pack("=I", len(raw)) + raw,
                                    env=env, capture_output=True, check=True, timeout=4)
            self.assertIn("provider", json.loads(result.stdout[4:])["error"])
            self.assertEqual(result.stderr, b"")

    @patch("cloud.keyring")
    @patch("cloud.exchange")
    def test_all_routes_and_data_minimization(self, exchange, vault):
        vault.return_value=TEST_VALUE
        for provider, model in MODELS.items():
            with self.subTest(provider=provider):
                exchange.return_value=({"models":[{"name":"models/"+model,
                    "supportedGenerationMethods":["generateContent"]}]} if provider=="gemini"
                    else {"data":[{"id":model},{"id":"irrelevant"}]})
                result=invoke("connect", provider, key=TEST_VALUE)
                self.assertEqual(result, {"ok":True,"models":[model]})
                vault.assert_called_with("store",provider,PROFILE,TEST_VALUE)
                with patch("cloud.complete", side_effect=AssertionError):
                    self.assertIn("error",invoke("check",provider,model=model,request=REQUEST))
                mode="rewrite"
                expected= {"rewrite":"Welcome.","why":"Tone"}
                text=json.dumps(expected)
                exchange.return_value={"choices":[{"message":{"content":text}}],
                    "content":[{"type":"text","text":text}],
                    "candidates":[{"content":{"parts":[{"text":text}]}}]}
                with patch("host.infer",side_effect=AssertionError):
                    self.assertEqual(invoke("check",provider,model=model,request=dict(REQUEST,mode=mode)),expected)
                body=json.dumps(exchange.call_args.args[3])
                self.assertIn("Hello.",body)
                self.assertNotIn("private", body)
                self.assertNotIn(TEST_VALUE,body)
                self.assertEqual(invoke("disconnect",provider),{"ok":True})
                vault.assert_called_with("clear",provider,PROFILE)

    @patch("cloud.keyring")
    @patch("cloud.http.client.HTTPSConnection")
    def test_rejections_never_store_keys_or_echo_raw_errors(self, connection, vault):
        res=connection.return_value.getresponse.return_value
        for status in (301,307,400,401,402,403,429,500):
            res.status=status
            self.assertNotIn(TEST_VALUE,invoke("connect",key=TEST_VALUE)["error"])
        res.read.assert_not_called()
        vault.assert_not_called()
        self.assertEqual(connection.call_count,8)

    @patch("cloud.http.client.HTTPSConnection")
    def test_auth_is_only_in_headers(self, connection):
        res=connection.return_value.getresponse.return_value
        res.status=200
        res.read.return_value=b'{}'
        for provider,model in MODELS.items():
            for body in (None,{"example":"text"}):
                cloud.exchange(provider, TEST_VALUE, model, body)
                method,path,data,headers=connection.return_value.request.call_args.args
                self.assertEqual(method,"POST" if body else "GET")
                self.assertNotIn(TEST_VALUE,path+str(data))
                self.assertIn(TEST_VALUE,str(headers))
                self.assertEqual(connection.call_args.args[0],cloud.PROVIDERS[provider][0])
        res.read.return_value=json.dumps({"id":TEST_VALUE}).encode()
        with self.assertRaises(cloud.CloudError):
            cloud.exchange("openai", TEST_VALUE)

    @patch("cloud.subprocess.run")
    def test_key_only_on_stdin_and_no_plaintext_fallback(self, run):
        run.return_value=Mock(returncode=0,stdout=b"")
        cloud.keyring("store","gemini",PROFILE,TEST_VALUE)
        self.assertNotIn(TEST_VALUE,repr(run.call_args.args))
        self.assertEqual(run.call_args.kwargs["input"], TEST_VALUE.encode())
        run.side_effect=FileNotFoundError
        with self.assertRaises(cloud.CloudError):
            cloud.keyring("lookup","openai",PROFILE)

    @patch("cloud.exchange")
    def test_unknown_provider_and_control_characters(self, exchange):
        for provider,key in (("elsewhere",TEST_VALUE),("deepseek","invalid\r\nheader")):
            self.assertIn("error",invoke("connect",provider,key=key))
        self.assertFalse(cloud.supported("gemini","gemini-x/../a"))
        exchange.assert_not_called()


if __name__ == "__main__":
    unittest.main()
