# Dictionary maintenance

The extension ships with English and German word lists. Normal builds use the checked-in files. Run `python3 package.py` from the project root to package them without network access.

## Regenerate the data

Use Linux with Python 3.12 and Hunspell 1.7. See [dictionary credits and input versions](../extension/lexicons/NOTES.txt). Run the following from the project root only when maintaining the lists.

- **Frequency lists.** Install matching SCOWL dictionaries in `/usr/share/hunspell/`. Run `python3 tools/lexicons.py` to fetch the pinned frequency data, or pass a folder containing `en_50k.txt` and `de_50k.txt` to use local files.
- **German capitalization.** Place `de_DE.aff` and `de_DE.dic` alongside the german-nouns 1.2.5 wheel. Run `python3 tools/nouns.py /path/to/german_nouns-1.2.5-py3-none-any.whl`. The script reads the CSV without installing the wheel.

Both tools verify input hashes. Review changes with `git diff -- extension/lexicons` before packaging.
