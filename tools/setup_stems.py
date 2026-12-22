"""Download only the files needed by the interactive studio."""
from pathlib import Path

from separation.backends import FILES, MANIFEST, STUDIO_MODELS
from separation.fetch import get

if __name__ == '__main__':
    dest = Path(__file__).resolve().parents[1] / 'models' / 'separation'
    for model in STUDIO_MODELS:
        for name in FILES[model]:
            get(dest / name, MANIFEST[name], False)
    print('Verified SCNet and HTDemucs 6s.')
