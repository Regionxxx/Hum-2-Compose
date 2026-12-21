"""Offline checks for the project's fixed demonstration assets."""
import re
import unittest
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / 'docs'
AB = DOCS / 'examples' / 'arrangement-ab'


def melody_chunk(filename):
    data = (AB / filename).read_bytes()
    assert data[:4] == b'MThd'
    # The demo writer places conductor events first and melody second.
    start = 14
    for _ in range(2):
        assert data[start:start + 4] == b'MTrk'
        size = int.from_bytes(data[start + 4:start + 8], 'big')
        payload = data[start + 8:start + 8 + size]
        start += 8 + size
    return payload


class Examples(unittest.TestCase):
    def test_arrangement_preserves_melody(self):
        melody = melody_chunk('a.mid')
        self.assertIn(b'Melody', melody)
        self.assertEqual(melody, melody_chunk('b.mid'))

    def test_arrangement_changes_after_four_bars(self):
        with wave.open(str(AB / 'a.wav')) as a, wave.open(str(AB / 'b.wav')) as b:
            self.assertEqual(a.getparams(), b.getparams())
            self.assertEqual(a.getframerate(), 44100)
            self.assertEqual(a.readframes(441000), b.readframes(441000))
            self.assertNotEqual(a.readframes(441000), b.readframes(441000))

    def test_stem_alignment(self):
        for name in ['electric-piano', 'nylon-guitar', 'electric-bass', 'drums']:
            with wave.open(str(AB / 'stems' / (name + '.wav'))) as stem:
                self.assertEqual(stem.getparams()[:4], (2, 2, 44100, 981225))
                if name == 'drums':
                    self.assertFalse(any(stem.readframes(441000)))
                    self.assertTrue(any(stem.readframes(441000)))

    def test_project_media(self):
        for project in DOCS.rglob('*.ustx'):
            refs = re.findall(r'(?m)^\s*relative_path: (.+)$', project.read_text(encoding='utf8'))
            self.assertEqual(len(refs), 2, project)
            for ref in refs:
                with wave.open(str(project.parent / ref)) as audio:
                    self.assertEqual(audio.getnframes(), audio.getframerate() * 8)

    def test_local_links(self):
        for folder in [DOCS, ROOT / 'experiments', ROOT / 'README.md']:
            files = [folder] if folder.is_file() else folder.rglob('*.md')
            for doc in files:
                for ref in re.findall(r'\]\(([^)]+)\)', doc.read_text(encoding='utf8')):
                    if not ref.startswith(('https:', 'http:', '#')):
                        self.assertTrue((doc.parent / ref.split('#')[0]).exists(), (doc, ref))


if __name__ == '__main__':
    unittest.main()
