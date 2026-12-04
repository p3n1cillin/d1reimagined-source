# SPDX-License-Identifier: GPL-2.0-or-later
"""The raids' script blocks and phase-opened encounters (raids.json), against the raid scripts.

- Each raid with an authored script (ps4/scripts/56578) carries its `@phase` rows, in order.
- Every encounter the generator pairs with a phase opens on that phase, and the phase exists.
- The pairing is a LAB stand-in (ours); a phase-count mismatch is recorded in needs_evidence.
- Regenerating from the committed file changes nothing in begins_on/script (the generator carries
  the curated capture data forward).
"""
import importlib.util
import json
from pathlib import Path
import unittest

REPO = Path(__file__).resolve().parents[1]
ACTIVITIES = REPO / 'ps4' / 'fixtures' / '56578' / 'activities'


def load_generator():
    spec = importlib.util.spec_from_file_location('activities_defs', REPO / 'tools' / 'ps4_setup' / 'd1-activities-defs.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def openers(encounter):
    b = encounter['begins_on']
    return b if isinstance(b, list) else [b]


class RaidScriptPhases(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.gen = load_generator()
        cls.raids = {r['name']: r for r in json.loads(
            (ACTIVITIES / 'definitions' / 'raids.json').read_text(encoding='utf-8'))['activities']}

    def test_phases_come_from_the_script_roots_in_order(self):
        for name, (folder, pairs) in self.gen.RAID_PHASE_FOR.items():
            script = self.raids[name]['script']
            self.assertEqual(script, self.gen.read_raid_script(folder), name)
            self.assertTrue(script['phases'], name)
            self.assertTrue(set(pairs.values()) <= set(script['phases']), name)

    def test_paired_encounters_open_on_their_phase(self):
        for name, (folder, pairs) in self.gen.RAID_PHASE_FOR.items():
            by_id = {e['id']: e for e in self.raids[name]['encounters']}
            for eid, phase in pairs.items():
                self.assertIn({'script_phase': phase}, openers(by_id[eid]), f'{name}/{eid}')
            order = [self.raids[name]['script']['phases'].index(p) for p in pairs.values()]
            self.assertEqual(order, sorted(order), f'{name}: phases in play order')

    def test_capture_openers_are_kept_beside_the_phase(self):
        for e in self.raids["Crota's End"]['encounters']:
            kinds = {next(iter(o)) if isinstance(o, dict) else o for o in openers(e)}
            self.assertIn('script_phase', kinds, e['id'])
            self.assertTrue(kinds & {'slice_entered', 'trigger'}, f"{e['id']} keeps the capture's opener")

    def test_a_count_mismatch_is_recorded(self):
        for name, r in self.raids.items():
            n_ph, n_enc = len(r['script']['phases']), len(r['encounters'])
            notes = ' '.join(r['needs_evidence'])
            self.assertIn('LAB stand-in', notes, name)
            if n_ph != n_enc:
                self.assertIn(f'{n_ph} script phases but {n_enc} encounters', notes, name)

    def test_regenerating_keeps_the_committed_openings(self):
        catalog = json.loads((ACTIVITIES / 'catalog.json').read_text(encoding='utf-8'))
        sequences = {p.stem: json.loads(p.read_text(encoding='utf-8')) for p in sorted((ACTIVITIES / 'sequences').glob('*.json'))}
        again = {r['name']: r for r in self.gen.raid_defs(catalog, sequences, {}, {r['id']: r for r in self.raids.values()})}
        for name, r in self.raids.items():
            self.assertEqual(again[name]['script'], r['script'], name)
            self.assertEqual([e['begins_on'] for e in again[name]['encounters']],
                             [e['begins_on'] for e in r['encounters']], name)
            self.assertEqual([e['evidence'] for e in again[name]['encounters']],
                             [e['evidence'] for e in r['encounters']], name)


if __name__ == '__main__':
    unittest.main()
