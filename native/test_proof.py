"""Offline tests. Set BRUHWTH_MODELS to a verified models directory for real inference."""
import os
from pathlib import Path
import unittest
from unittest.mock import patch

import proof


class ProofTest(unittest.TestCase):
    def test_transform(self):
        for label, word, expected in [
            ("$TRANSFORM_DIA_1ü", "mude", "müde"),
            ("$TRANSFORM_DIA_2ä", "hat", "hat"),
            ("$TRANSFORM_SUF_e_en", "gute", "guten"),
            ("$TRANSFORM_VERB_VB_VBZ", "go", "goes"),
            ("$TRANSFORM_CASE_CAPITAL", "haus", "Haus"),
            ("$DELETE", "nicht", "nicht"),
            ("$APPEND_word", "keep", "keep"),
        ]:
            self.assertEqual(proof.transform(label, word, {("go","VB_VBZ"): "goes"})[0], expected)

    def test_utf16(self):
        text = "🚀 She go"
        edit = proof.candidate(text, list(proof.WORD.finditer(text))[-1], 9, "goes", "grammar", "GECToR", .95)
        self.assertEqual((edit["start"], edit["end"]), (16,18))

    @patch("proof.analyze")
    def test_group_and_recover(self, analyze):
        parts = [(0,"I work. ","en"), (8,"Ich arbeite. ","de"), (21,"I play.","en")]
        analyze.side_effect = [OSError(), None]
        result = proof.run(parts, Path("models"), False)
        self.assertEqual(result["loaded"], ["en"])
        self.assertEqual(result["missing"], ["GECToR DE"])
        self.assertEqual(analyze.call_count, 2)
        self.assertEqual(analyze.call_args.args[1], [parts[0],parts[2]])

    @unittest.skipUnless(os.environ.get("BRUHWTH_MODELS"), "Optional local model test")
    def test_both_models(self):
        parts = [(0,"Meine Schwester sind sehr mude. ","de"), (32,"She have two cats.","en")]
        result = proof.run(parts, Path(os.environ["BRUHWTH_MODELS"]), False)
        self.assertEqual(result["loaded"], ["de","en"])
        self.assertEqual([(e["start"],e["after"]) for e in result["suggestions"]],
                         [(16,"ist"),(26,"müde"),(36,"has")])
