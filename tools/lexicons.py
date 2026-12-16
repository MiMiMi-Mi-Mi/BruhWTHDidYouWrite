"""Maintainers only. Build local frequency lists without shipping a runtime dependency.

Use python3 tools/lexicons.py [directory-with-original-en_50k.txt-and-de_50k.txt].
Without that directory it fetches two pinned, hash-checked data files.
Requires Linux libhunspell 1.7 and the matching en_US SCOWL dictionaries.
"""
import ctypes
import hashlib
from pathlib import Path
import re
import sys
import unicodedata
import urllib.request

OUT = Path(__file__).resolve().parents[1] / 'extension' / 'lexicons'
REV = '525f9b560de45753a5ea01069454e72e9aa541c6'
URL = f'https://raw.githubusercontent.com/hermitdave/FrequencyWords/{REV}/content/2018'
DIGEST = {
    'en': '5351ff405b1126ef555791dd4d9798a48e3e9a501a9fc481a9da957752cfb458',
    'de': 'd9e50546fd7e8b6fe6542a2b33c51d1331092b2a3916ec09f80d97856068705b',
    'aff': '70fe5778717d097ce2f3326baaa5c1e4d2206d81a5a81d3ea8e11c4770806dd5',
    'dic': '829a043cf078d1e80e886289a13823454977f442a239a859d2133ea61944aa60',
}


def verify(key, data):
    if hashlib.sha256(data).hexdigest() != DIGEST[key]:
        raise SystemExit(f'Unexpected SHA-256 for {key}. Review the data before updating.')


def source(language):
    name = f'{language}_50k.txt'
    if len(sys.argv) > 1:
        data = (Path(sys.argv[1]) / name).read_bytes()
    else:
        with urllib.request.urlopen(f'{URL}/{language}/{name}', timeout=60) as response:
            data = response.read(1000000)
    verify(language, data)
    return data.decode('utf-8').splitlines()


def words(language, accept):
    counts = {}
    letters = re.compile('[a-zäöüß]+' if language == 'de' else '[a-z]+')
    for line in source(language):
        word, count = line.rsplit(' ', 1)
        word = unicodedata.normalize('NFC', word)
        if letters.fullmatch(word) and accept(word):
            counts[word] = counts.get(word, 0) + int(count)
    return sorted(counts, key=counts.get, reverse=True)


def main():
    aff, dic = [Path(f'/usr/share/hunspell/en_US.{ext}') for ext in ('aff', 'dic')]
    for path in (aff, dic):
        verify(path.suffix[1:], path.read_bytes())
    hunspell = ctypes.CDLL('libhunspell-1.7.so.0')
    hunspell.Hunspell_create.argtypes = [ctypes.c_char_p, ctypes.c_char_p]
    hunspell.Hunspell_create.restype = ctypes.c_void_p
    hunspell.Hunspell_spell.argtypes = [ctypes.c_void_p, ctypes.c_char_p]
    hunspell.Hunspell_spell.restype = ctypes.c_int
    hunspell.Hunspell_destroy.argtypes = [ctypes.c_void_p]
    hunspell.Hunspell_destroy.restype = None
    handle = hunspell.Hunspell_create(bytes(aff), bytes(dic))
    if not handle:
        raise SystemExit('Could not open SCOWL spelling validator.')
    try:
        en = words('en', lambda word: word == 'i' or hunspell.Hunspell_spell(handle, word.encode()))
    finally:
        hunspell.Hunspell_destroy(handle)
    de = words('de', lambda _: True)
    assert {'persistent', 'really', 'correction', 'keyboard', 'spelling'} <= set(en)
    assert not {'presistent', 'realy', 'teh', 'doesnt'} & set(en)
    assert {'bären', 'immer', 'liebe', 'meine', 'tiere'} <= set(de)
    OUT.mkdir(exist_ok=True, parents=True)
    for lang, entries in [('en', en), ('de', de)]:
        path = OUT / (lang + '.txt')
        path.write_text(''.join(f'{word}\n' for word in entries), encoding='utf-8')
        print(lang, len(entries), path.stat().st_size)


if __name__ == '__main__':
    main()
