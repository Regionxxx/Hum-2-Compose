"""Serve the studio and local inference on IPv4 loopback."""
import argparse
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Lock
from urllib.request import urlopen
import webbrowser

import numpy as np
import onnxruntime as ort
from humtrans.infer import analyze
from stem_inference import StemService, LIMIT, ORDER
from instrument_tags import InstrumentService, MIN_FRAMES, MAX_FRAMES

ROOT = Path(__file__).resolve().parents[1]
SPEC = json.loads((ROOT / 'tools/humtrans/models.json').read_text())['swift']
FILES = {p.name: p for p in (ROOT / 'studio').iterdir()
         if p.suffix in {'.js', '.html', '.css', '.png'} and not p.is_symlink()}
TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png'}
LOCK = Lock()


def load_model(path, download):
    if not path.exists() and download:
        with urlopen(SPEC['url'], timeout=45) as response:
            data = response.read(2_000_000)
        if sha256(data).hexdigest().upper() != SPEC['sha256']:
            raise ValueError('Unexpected SwiftF0 download')
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_bytes(data)
    model = path.read_bytes()
    if sha256(model).hexdigest().upper() != SPEC['sha256']:
        raise ValueError('SwiftF0 checksum mismatch')
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    return ort.InferenceSession(model, options, providers=['CPUExecutionProvider'])


class Studio(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def valid_host(self):
        return self.headers.get('Host') == self.server.host

    def reply(self, data, mime):
        self.send_response(200)
        self.send_header('Content-Type', mime if mime.startswith('application/octet') else mime + '; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass  # The user cancelled the current chunk.

    def do_GET(self):
        path = FILES.get('index.html' if self.path == '/' else self.path[1:])
        if not path or not self.valid_host():
            return self.send_error(404)
        data = path.read_bytes()
        if path.name == 'index.html':
            installed = ' '.join(m for m in ORDER if self.server.stems.installed(m))
            tagging = self.server.tags.path.is_file()
            main = f'<main data-swift="local" data-stems="{installed}" data-openmic="{int(tagging)}">'
            data = data.replace(b'<main>', main.encode(), 1)
        self.reply(data, TYPES[path.suffix])

    def do_POST(self):
        if (not self.valid_host() or
                self.headers.get('Origin') != 'http://' + self.server.host or
                self.headers.get('Content-Type') != 'application/octet-stream'):
            return self.send_error(403)
        try:
            size = int(self.headers.get('Content-Length', '0'))
        except ValueError:
            return self.send_error(400)
        if self.path == '/instruments':
            if size % 8 or not MIN_FRAMES * 8 <= size <= MAX_FRAMES * 8:
                return self.send_error(400)
            if not self.server.tags.path.is_file():
                return self.send_error(503)
            chunk = self.rfile.read(size)
            if len(chunk) != size:
                return self.send_error(400)
            try:
                result = self.server.tags.infer(chunk)
                data = json.dumps(result, allow_nan=False).encode()
            except (ImportError, FileNotFoundError):
                return self.send_error(503)
            except ValueError:
                return self.send_error(422)
            except Exception:
                self.log_error('Instrument tagging failed')
                return self.send_error(500)
            return self.reply(data, 'application/json')
        if self.path.startswith('/stems/'):
            model = self.path[len('/stems/'):]
            if model not in ORDER:
                return self.send_error(404)
            if not self.server.stems.installed(model):
                return self.send_error(503)
            if size % 8 or not 22050 * 8 <= size <= LIMIT * 8:
                return self.send_error(400)
            chunk = self.rfile.read(size)
            if len(chunk) != size:
                return self.send_error(400)
            try:
                result = self.server.stems.infer(model, chunk)
            except (ImportError, FileNotFoundError):
                return self.send_error(503)
            except ValueError:
                return self.send_error(422)
            except Exception:
                self.log_error('Separation failed for %s', model)
                return self.send_error(500)
            return self.reply(result, 'application/octet-stream')
        if self.path != '/swift':
            return self.send_error(404)
        if size % 4 or not 4410 * 4 <= size <= 1323044 * 4:
            return self.send_error(400)
        data = self.rfile.read(size)
        samples = np.frombuffer(data, dtype='<f4')
        if len(data) != size or not np.isfinite(samples).all():
            return self.send_error(400)
        with LOCK:
            rows = analyze('swift', self.server.model, samples, 44100, 16000)
        output = json.dumps(rows.astype(float).round(5).tolist(), allow_nan=False)
        self.reply(output.encode(), 'application/json')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', type=Path, default=ROOT / 'models/swift.onnx')
    parser.add_argument('--download', action='store_true', help='Download missing pinned weights')
    parser.add_argument('--open', action='store_true', help='Open the default browser')
    parser.add_argument('--port', type=int, default=8765)
    args = parser.parse_args()
    if args.open and args.port:
        url = f'http://127.0.0.1:{args.port}/'
        try:
            with urlopen(url, timeout=2) as existing:
                if b'id="songEditor"' in existing.read(100_000):
                    webbrowser.open(url)
                    return
        except OSError:
            pass
    model = load_model(args.model, args.download)
    with ThreadingHTTPServer(('127.0.0.1', args.port), Studio) as server:
        server.host = '127.0.0.1:' + str(server.server_port)
        server.model = model
        server.stems = StemService()
        server.tags = InstrumentService(server.stems.root)
        url = 'http://' + server.host + '/'
        print('Hum 2 Compose  ' + url + '  (Ctrl+C to stop)', flush=True)
        if args.open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
