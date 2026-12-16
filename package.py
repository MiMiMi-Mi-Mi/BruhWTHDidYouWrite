"""Reproducibly package the extension without helper, model or development files."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
root = Path(__file__).resolve().parent
with ZipFile(root / 'BruhWTHDidYouWrite-unsigned.zip', 'w') as archive:
    for file in sorted((root / 'extension').iterdir()):
        if file.suffix in {'.html', '.js', '.css', '.svg'} or file.name == 'manifest.json':
            archive.writestr(ZipInfo(file.name), file.read_bytes(), compress_type=ZIP_DEFLATED)

    for name in ['de.txt','de-case.txt','en.txt','CC-BY-SA-4.0.txt','SCOWL.txt','NOTES.txt']:
        file = root / 'extension' / 'lexicons' / name
        archive.writestr(ZipInfo('lexicons/'+name),file.read_bytes(),compress_type=ZIP_DEFLATED)
