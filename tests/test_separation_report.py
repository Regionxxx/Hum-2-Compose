"""Sanity checks for the published benchmark. No weights or recordings needed."""
import csv
import json
import math
import statistics as st
import unittest
from pathlib import Path

REPORT = Path(__file__).resolve().parents[1] / 'tools' / 'separation' / 'report'
KEYS = ('vocals', 'drums', 'bass', 'other')
MODELS = {'htdemucs','htdemucs_6s','scnet','umxhq','spleeter5'}


class SeparationReport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with (REPORT / 'scores.csv').open(encoding='utf8') as f:
            cls.rows = list(csv.DictReader(f))
        cls.summary = json.loads((REPORT / 'summary.json').read_text(encoding='utf8'))

    def test_all_models_share_complete_test_set(self):
        self.assertEqual(len(self.rows), 250)
        for i in range(1, 51):
            group = [r for r in self.rows if r['song'] == f'{i:02d}']
            self.assertEqual({r['model'] for r in group}, MODELS)
            self.assertEqual(len({(r['title'], r['frames'], r['mix_sum_sdr_db']) for r in group}), 1)
            self.assertTrue(all(math.isfinite(float(r[k])) for r in group for k in (*KEYS, 'backing')))

    def test_macro_and_sensitivity(self):
        for key, omit in [('all', None), ('without_29', '29')]:
            for m in MODELS:
                rows = [r for r in self.rows if r['model']==m and r['song']!=omit]
                scores = self.summary[key][m]
                for k in (*KEYS,'backing'):
                    self.assertAlmostEqual(scores[k], st.median(float(r[k]) for r in rows), delta=6e-6)
                self.assertAlmostEqual(scores['macro'], st.mean(scores[k] for k in KEYS))

    def test_winner_counts_are_paired(self):
        for k in KEYS:
            for m in MODELS:
                groups = [[r for r in self.rows if r['song']==f'{j:02d}'] for j in range(1,51)]
                wins = sum(max(group, key=lambda r:float(r[k]))['model']==m for group in groups)
                self.assertEqual(self.summary['all'][m]['wins'][k], wins)

    def test_timing_disjoint_from_warmup(self):
        speed = json.loads((REPORT/'speed.json').read_text(encoding='utf8'))
        self.assertNotIn(speed['warmup'], speed['timed'])
        self.assertEqual(set(speed['results']), MODELS)
        for result in speed['results'].values():
            self.assertEqual(len(speed['timed']), len(result['seconds']))
            self.assertAlmostEqual(st.median(result['seconds']), result['median_s'])
            self.assertGreater(result['rtf'], 0)
