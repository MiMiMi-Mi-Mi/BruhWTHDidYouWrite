"""Rebuild de-case.txt from german_nouns-1.2.5-py3-none-any.whl without installing it."""
import csv
import ctypes
import tempfile
import hashlib
import io
from pathlib import Path
import re
import sys
import zipfile

DIGEST = '0f113c59ea331aae750bc03c7b6c7217bae975c6677b4df8d8932093093f509f'
DATA = Path(__file__).resolve().parents[1] / 'extension' / 'lexicons'

def validate(words, directory):
    # Build-only spell check. Exclude words valid in lowercase, such as
    # "gehen" and "liebe". No Hunspell dictionaries are bundled.
    aff,dic=[directory/('de_DE.'+x) for x in ('aff','dic')]
    for file,digest in [(aff,'646bf3333ac69c23e9d794533ee5241d6f755c359e8fe10a648f87613743d594'),
                        (dic,'4ca3c958b0e5545910999bc246f668840bf8ede3df8e5e6790d05edd5a586c38')]:
        if hashlib.sha256(file.read_bytes()).hexdigest()!=digest:
            raise ValueError('Unexpected German spelling validator')
    lib=ctypes.CDLL('libhunspell-1.7.so.0')
    lib.Hunspell_create.argtypes=[ctypes.c_char_p,ctypes.c_char_p]
    lib.Hunspell_create.restype=ctypes.c_void_p
    lib.Hunspell_spell.argtypes=[ctypes.c_void_p,ctypes.c_char_p]
    lib.Hunspell_spell.restype=ctypes.c_int
    lib.Hunspell_destroy.argtypes=[ctypes.c_void_p]
    lib.Hunspell_destroy.restype=None
    # Only use simple words and inflections for validation. Avoid recursive compound splitting.
    with tempfile.TemporaryDirectory() as tmp:
        validator=Path(tmp)/'validator.aff'
        validator.write_bytes(b''.join(line for line in aff.read_bytes().splitlines(True)
                                     if not line.startswith(b'COMPOUND')))
        handle=lib.Hunspell_create(bytes(validator),bytes(dic))
    if not handle:
        raise ValueError('Could not open German spelling validator')
    try:
        return sorted(w for w in words if not lib.Hunspell_spell(handle,w.encode('latin1')))
    finally:
        lib.Hunspell_destroy(handle)


def build(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != DIGEST:
        raise ValueError('Unexpected german-nouns wheel checksum')
    words = set()
    with zipfile.ZipFile(path) as archive, archive.open('german_nouns/nouns.csv') as src:
        for row in csv.reader(io.TextIOWrapper(src, encoding='utf-8')):
            if 'Substantiv' not in row[1].split(','):
                continue
            for form in [row[0], *row[7:]]:
                if re.fullmatch('[A-ZÄÖÜ][a-zäöüß]{2,44}', form):
                    words.add(form.lower())
    (DATA/'de-case.txt').write_text(''.join(w+'\n' for w in validate(words,path.parent)), encoding='utf-8')

if __name__ == '__main__':
    build(Path(sys.argv[1]))
