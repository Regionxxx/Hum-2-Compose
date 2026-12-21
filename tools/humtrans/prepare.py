"""Prepare TEST or a reproducible subset of VALID from local HumTrans files."""
import argparse
import collections
import json
import random
import re
import struct
import zipfile
from pathlib import Path


def parse_midi(data, with_bpm=False):
    if data[:4] != b'MThd':
        raise ValueError('Missing MIDI header')
    fmt, count, ppq = struct.unpack('>HHH', data[8:14])
    if fmt not in (0, 1) or not 0 < ppq < 32768:
        raise ValueError('Unsupported MIDI format')
    tempo = []
    notes = []
    start = 8 + int.from_bytes(data[4:8], 'big')
    for _ in range(count):
        if data[start:start+4] != b'MTrk':
            raise ValueError('Missing track')
        pos = start + 8
        start = pos + int.from_bytes(data[pos-4:pos], 'big')
        tick = 0
        running = None
        active = collections.defaultdict(collections.deque)

        def varint():
            nonlocal pos
            n = 0
            for _ in range(4):
                byte = data[pos]
                pos += 1
                n = n * 128 + (byte & 127)
                if byte < 128:
                    return n
            raise ValueError('Invalid variable length')

        while pos < start:
            tick += varint()
            if data[pos] >= 128:
                running = data[pos]
                pos += 1
            if running == 255:
                meta = data[pos]
                pos += 1
                size = varint()
                if meta == 81:
                    tempo.append((tick, int.from_bytes(data[pos:pos+size], 'big')))
                pos += size
                running = None
            elif running in (240, 247):
                size = varint()
                pos += size
                running = None
            else:
                op = running >> 4
                if op in (8, 9):
                    p, v = data[pos:pos+2]
                    key = (running & 15, p)
                    if op == 9 and v:
                        active[key].append(tick)
                    else:
                        onset = active[key].popleft()
                        notes.append((onset, tick, p))
                pos += 1 if op in (12, 13) else 2
        if any(active.values()):
            raise ValueError('Unclosed note')
    if len(tempo) != 1 or tempo[0][0] != 0 or not notes:
        raise ValueError('Expected constant tempo and nonempty label')
    scale = tempo[0][1] / 1e6 / ppq
    events = [dict(start=a*scale, end=b*scale, pitch=p) for a, b, p in sorted(notes)]
    return (events, 60e6 / tempo[0][1]) if with_bpm else events


def prepare(root, valid=False):
    split = json.loads((root/'train_valid_test_keys.json').read_text())
    keys = split['TEST']
    if valid:
        keys = list(split['VALID'])
        random.Random(20261221).shuffle(keys)
        groups = collections.defaultdict(list)
        for key in keys:
            groups[tuple(key.split('_')[1:3])].append(key)
        if len(groups) != 50 or any(tuple(k.split('_')[1:3]) in groups for k in split['TEST']):
            raise ValueError('Unexpected validation segments or test overlap')
        keys = [group[i] for i in range(3) for group in groups.values()]
    if len(keys) != (150 if valid else 769) or len(set(keys)) != len(keys):
        raise ValueError('Unexpected split')
    scores, tempos = {}, {}
    with zipfile.ZipFile(root/'all_midi.zip') as archive:
        for key in keys:
            if not re.fullmatch(r'[FM]\d{2}_\d{4}_\d{4}_\d+(?:_[UD]+)?', key):
                raise ValueError('Invalid key')
            scores[key], tempos[key] = parse_midi(archive.read('midi_data/'+key+'.mid'), True)
    (root/('valid-bpm.json' if valid else 'bpm.json')).write_text(json.dumps(tempos), encoding='utf8')
    (root/('valid.json' if valid else 'scores.json')).write_text(json.dumps(scores), encoding='utf8')
    print(len(scores), 'scores,', sum(map(len, scores.values())), 'notes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('root', type=Path)
    parser.add_argument('--valid', action='store_true')
    args = parser.parse_args()
    prepare(args.root, args.valid)
