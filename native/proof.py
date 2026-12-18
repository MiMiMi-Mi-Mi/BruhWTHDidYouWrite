"""One-shot offline proofreading. All offsets returned to Firefox count UTF-16 units."""
import ctypes as c
import json
from pathlib import Path
import re
import sys
import unicodedata

ROOT = Path(__file__).resolve().parent
WORD = re.compile(r"\w+(?:['’]\w+)?|[^\w\s]")


def units(text):
    return len(text.encode("utf-16-le")) // 2


def candidate(text, match, offset, after, kind, source, confidence):
    before = match[0]
    if before == after or not after.isalpha() or len(after) > 48:
        return None
    if before.lower() == after.lower():
        kind = "capitalization"
    start = offset + units(text[:match.start()])
    return dict(start=start, end=start + units(before), before=before, after=after,
                kind=kind, source=source, confidence=round(confidence, 4))


class Dictionary:
    """Hunspell C API. Use system or verified bundled dictionaries and handle their declared encoding."""
    def __init__(self, base):
        lib = self.lib = c.CDLL("libhunspell-1.7.so.0")
        ptr, string, vector = c.c_void_p, c.c_char_p, c.POINTER(c.c_char_p)
        for name, result, args in [
            ("create", ptr, [string, string]), ("destroy", None, [ptr]),
            ("get_dic_encoding", string, [ptr]), ("spell", c.c_int, [ptr, string]),
            ("suggest", c.c_int, [ptr, c.POINTER(vector), string]),
            ("free_list", None, [ptr, c.POINTER(vector), c.c_int])
        ]:
            fn = getattr(lib, "Hunspell_" + name)
            fn.restype, fn.argtypes = result, args
        files = [base.with_suffix(ext) for ext in (".aff", ".dic")]
        if not all(p.is_file() for p in files):
            raise FileNotFoundError
        self.handle = lib.Hunspell_create(*(bytes(p) for p in files))
        if not self.handle:
            raise OSError
        self.encoding = lib.Hunspell_get_dic_encoding(self.handle).decode("ascii")

    def valid(self, word):
        try:
            return bool(self.lib.Hunspell_spell(self.handle, word.encode(self.encoding)))
        except UnicodeError:
            return False

    def first(self, word):
        choices = c.POINTER(c.c_char_p)()
        try:
            count = self.lib.Hunspell_suggest(self.handle, c.byref(choices), word.encode(self.encoding))
        except UnicodeError:
            return ""
        if count <= 0:
            return ""
        try:
            return choices[0].decode(self.encoding)
        finally:
            self.lib.Hunspell_free_list(self.handle, c.byref(choices), count)

    def close(self):
        self.lib.Hunspell_destroy(self.handle)


def spelling(parts, result, folder=Path("/usr/share/hunspell")):
    from difflib import SequenceMatcher
    dictionaries = {}
    try:
        for language, name in (("de", "de_DE"), ("en", "en_US")):
            for location in (folder, ROOT / "dictionaries"):
                try:
                    dictionaries[language] = Dictionary(location / name)
                    break
                except (OSError, AttributeError):
                    continue
            else:
                if any(part[2] == language for part in parts):
                    result["missing"].append(name)
        cache = {}
        for offset, text, lang in parts:
            if lang not in dictionaries:
                continue
            for match in re.finditer(r"(?<![\w'’/-])[a-zA-ZäöüÄÖÜß][a-zäöüß]{2,23}(?![\w'’/-])", text):
                word = match[0]
                if any(d.valid(word) or d.valid(word.lower()) for d in dictionaries.values()):
                    result["known"].append(offset + units(text[:match.start()]))
                    continue
                if word.istitle() or len(word) < 5:
                    continue
                key = (word, lang)
                if key not in cache and len(cache) < 40:
                    cache[key] = dictionaries[lang].first(word)
                new = cache.get(key, "")
                ratio = SequenceMatcher(None, word, new.lower()).ratio()
                if ratio >= .83:
                    result["suggestions"].append(candidate(text, match, offset, new, "spelling", "Hunspell", ratio))
    finally:
        for dictionary in dictionaries.values():
            dictionary.close()


def transform(label, word, verbs):
    if label.startswith("$REPLACE_"):
        value = label[9:]
        # Limit substitutions to inflections and common function words.
        if word[:2].lower() == value[:2].lower() or max(len(word), len(value)) <= 5:
            return value, "grammar"
    if label.startswith("$TRANSFORM_VERB_"):
        return verbs.get((word, label[16:]), word), "grammar"
    if label.startswith("$TRANSFORM_SUF_"):
        old, _, new = label[15:].partition("_")
        if word.endswith(old):
            return word[:len(word)-len(old)] + new, "grammar"
    if label.startswith("$TRANSFORM_DIA_"):
        chars = list(word)
        for number, letter in re.findall(r"(\d+)(\D)", label[15:]):
            base = unicodedata.normalize("NFD", letter.lower())[0]
            hits = [i for i, ch in enumerate(chars) if unicodedata.normalize("NFD", ch.lower())[0] == base]
            if not 0 < int(number) <= len(hits):
                return word, "spelling"
            i = hits[int(number)-1]
            chars[i] = letter.upper() if chars[i].isupper() else letter
        return "".join(chars), "spelling"
    if label == "$TRANSFORM_CASE_CAPITAL":
        return word.capitalize(), "capitalization"
    if label == "$TRANSFORM_CASE_LOWER":
        return word.lower(), "capitalization"
    return word, "grammar"


def analyze(folder, parts, result):
    import numpy as np
    import onnxruntime as ort
    from tokenizers import Tokenizer
    config = json.loads((folder / "config.json").read_text())
    labels = config["id2label"]
    wrong = next(int(i) for i, name in config["d_id2label"].items() if name == "$INCORRECT")
    tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
    options = ort.SessionOptions()
    options.intra_op_num_threads = 3
    options.inter_op_num_threads = 1
    options.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
    session = ort.InferenceSession(str(folder / "model.onnx"), options, providers=["CPUExecutionProvider"])
    vocabulary = {m[0] for _, text, _ in parts for m in WORD.finditer(text)}
    verbs = {}
    with (folder / "verb-form-vocab.txt").open(encoding="utf-8") as file:
        for line in file:
            word, _, rest = line.strip().partition("_")
            if word in vocabulary:
                new, _, tag = rest.partition(":")
                verbs[word, tag] = new

    def probability(row, i):
        return float(1 / np.exp(row - row[i]).sum()) if row.argmax() == i else 0

    def predict(matches, text, offset):
        enc = tokenizer.encode([m[0] for m in matches], is_pretokenized=True)
        if len(enc.ids) > 256:
            middle = len(matches) // 2
            if middle:
                predict(matches[:middle], text, offset)
                predict(matches[middle:], text, offset)
            return
        ids = np.array([enc.ids], dtype=np.int64)
        tags, errors = session.run(["logits_labels", "logits_d"],
                                   {"input_ids": ids, "attention_mask": np.ones_like(ids)})
        for i, index in enumerate(enc.word_ids):
            if index is None or index == enc.word_ids[i-1]:
                continue
            match = matches[index]
            word = match[0]
            if not word.isalpha() or not (word.islower() or word.istitle()):
                continue
            row = tags[0, i]
            best = int(row.argmax())
            label = labels[str(best)]
            if label == "$KEEP":
                continue
            score = min(probability(row, best), probability(errors[0, i], wrong))
            if score < .9:
                continue
            after, kind = transform(label, word, verbs)
            edit = candidate(text, match, offset, after, kind, "GECToR", score)
            if edit:
                result["suggestions"].append(edit)

    for offset, text, _ in parts:
        matches = list(WORD.finditer(text))
        if len(matches) >= 2:
            predict(matches, text, offset)


def run(parts, models, use_lists=True):
    result = dict(known=[], suggestions=[], missing=[], loaded=[])
    if use_lists:
        spelling(parts, result)
    for lang in (("de", "en") if models is not None else ()):
        group = [part for part in parts if part[2] == lang and re.search(r"\w+\s+\w+", part[1])]
        if group:
            try:
                analyze(models / lang, group, result)
                result["loaded"].append(lang)
            except Exception:
                # A missing runtime or damaged file must never trigger cloud fallback.
                result["missing"].append("GECToR " + lang.upper())
    result["suggestions"] = [s for s in result["suggestions"] if s][:128]
    return result


if __name__ == "__main__":
    data = json.load(sys.stdin)
    print(json.dumps(run(data["parts"], ROOT / "models" if data["models"] else None, data["lists"])))
