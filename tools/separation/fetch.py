"""Download the sources pinned in sources.json into a local work directory."""
from pathlib import Path
from urllib.request import Request, urlopen
import argparse
import hashlib
import json
import shutil
import time


def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()


def get(name, meta, verify):
    path=Path(name)
    expected=meta['sha256']
    if path.is_file():
        if digest(path)!=expected:
            raise ValueError(f'{name} differs from the manifest. Move it aside before retrying.')
        print('Verified',name)
        return
    if verify:
        raise FileNotFoundError(name)
    path.parent.mkdir(exist_ok=True,parents=True)
    request=Request(meta['url'],headers={'User-Agent':'Hum-2-Compose separation experiment',
                                       'Accept':'application/vnd.github.raw+json' if name.endswith('.py') else '*/*'})
    tmp=path.with_name(path.name+'.download')
    for i in range(3):
        try:
            with urlopen(request,timeout=180) as response, tmp.open('wb') as out:
                shutil.copyfileobj(response,out)
            if digest(tmp)!=expected:
                raise ValueError(f'{name} failed SHA-256 verification')
            tmp.replace(path)
            print('Downloaded and verified',name)
            return
        except OSError:
            if i==2:
                raise
            time.sleep(4*(i+1))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--verify',action='store_true',help='no network, verify existing files')
    p.add_argument('--extra',action='store_true',help='include MedleyDB Sample')
    options=p.parse_args()
    sources=json.loads(Path('sources.json').read_text(encoding='utf8'))
    for name,meta in sources.items():
        if name=='supplement.tar.gz' and not options.extra:
            continue
        get(name,meta,options.verify)
