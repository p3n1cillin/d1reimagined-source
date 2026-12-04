# SPDX-License-Identifier: GPL-2.0-or-later
"""tools/ps4_setup/d1-two-clients.ps1: the two-instance lab harness (Crucible milestone M1), offline.

Every test here is a dry run or a refusal. None of them may start an emulator or a server, so none passes
-Arm together with -ActivationReviewed (with both, an idle lab would launch). What is checked:
- the plan has two instance folders with distinct npids, ports and working folders, ONE server set (D1_MP=1),
  and the orbit pattern the lab already waits for;
- the guards: -Arm needs -ActivationReviewed (exit 3), equal npids or ports are refused (exit 3) unless the
  negative control is asked for, -Arm with -DryRun contradicts (exit 1);
- the whole script parses (the armed half cannot be run offline), and never stops a process by name.
"""
import json
import os
import re
import shutil
import subprocess
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
SCRIPT = REPO / 'tools' / 'ps4_setup' / 'd1-two-clients.ps1'
PWSH = shutil.which('pwsh')


def run(*args):
    return subprocess.run([PWSH, '-NoProfile', '-File', str(SCRIPT), *args], capture_output=True, text=True, timeout=120)


def plan(*args):
    r = run('-Json', *args)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class TwoClientsDryRun(unittest.TestCase):
    def test_default_is_a_dry_run_that_names_nothing_started(self):
        r = run()
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('DRY RUN', r.stdout)
        self.assertEqual(plan()['mode'], 'dry-run')

    def test_two_instances_with_distinct_identity_and_ports(self):
        p = plan()
        a, b = p['instances']
        self.assertEqual((a['id'], b['id']), ('a', 'b'))
        self.assertNotEqual(a['shadnet_npid'], b['shadnet_npid'])
        self.assertNotEqual(a['Network.p2p_port'], b['Network.p2p_port'])
        self.assertNotEqual(a['workingDir'], b['workingDir'])
        self.assertNotEqual(a['userDir'], b['userDir'])
        self.assertNotEqual(a['log'], b['log'])
        self.assertTrue(a['userDir'].endswith('/user') and b['userDir'].endswith('/user'))
        self.assertLess(a['startsAtSeconds'], b['startsAtSeconds'])

    def test_one_server_set_with_multiplayer_identity(self):
        s = plan()['servers']
        self.assertEqual(s['count'], 1)
        self.assertIn('server:D1_MP=1', s['sets'])
        self.assertIn('-Only servers', s['startedBy'])
        self.assertNotIn('second responder', s['identity'].replace('no second responder', ''))

    def test_waits_for_the_labs_orbit_line_and_reads_identities_from_the_responder(self):
        p = plan()
        self.assertEqual(p['waitFor']['pattern'], "Entering state 'setup:orbit' for")
        self.assertEqual(p['identityEvidence']['source'], 'responder.log')
        self.assertTrue(p['emulator']['sameExecutableForBoth'])
        self.assertTrue(any('3074' in u for u in p['unknowns']))

    def test_guards_are_in_the_plan(self):
        g = plan()['guards']
        self.assertTrue(g['armRequiresActivationReviewed'])
        self.assertFalse(g['activationReviewedPassed'])
        self.assertTrue(g['distinctNpidRequired'])
        for name in ('shadPS4', 'd1-responder', 'd1-activity-host', 'shadnet-server'):
            self.assertIn(name, g['refusesWhenLabProcessRunning'])

    def test_negative_control_gives_both_instances_one_npid(self):
        p = plan('-NegativeControl')
        a, b = p['instances']
        self.assertEqual(a['shadnet_npid'], b['shadnet_npid'])
        self.assertTrue(p['negativeControl'])
        self.assertIn('refused', p['pass'])

    def test_custom_identities_and_ports_reach_the_plan(self):
        a, b = plan('-NpidA', 'AlphaOne', '-NpidB', 'BetaTwo', '-P2pPortA', '4100', '-P2pPortB', '4101')['instances']
        self.assertEqual((a['shadnet_npid'], b['shadnet_npid']), ('AlphaOne', 'BetaTwo'))
        self.assertEqual((a['Network.p2p_port'], b['Network.p2p_port']), (4100, 4101))


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class TwoClientsRefusals(unittest.TestCase):
    def test_arm_without_activation_review_is_refused(self):
        r = run('-Arm')
        self.assertEqual(r.returncode, 3)
        self.assertIn('ActivationReviewed', r.stderr)

    def test_arm_and_dry_run_contradict(self):
        self.assertEqual(run('-Arm', '-DryRun').returncode, 1)

    def test_same_npid_is_refused_without_the_negative_control(self):
        r = run('-NpidA', 'SameName', '-NpidB', 'SameName')
        self.assertEqual(r.returncode, 3)
        self.assertIn('A1', r.stderr)

    def test_same_port_is_refused(self):
        self.assertEqual(run('-P2pPortA', '4100', '-P2pPortB', '4100').returncode, 3)

    def test_a_server_port_is_refused(self):
        self.assertEqual(run('-P2pPortB', '3075').returncode, 3)


class TwoClientsSource(unittest.TestCase):
    def test_the_script_has_no_stop_by_name(self):
        text = SCRIPT.read_text(encoding='utf-8')
        code = '\n'.join(l for l in text.splitlines() if not l.lstrip().startswith('#'))
        self.assertIsNone(re.search(r'Stop-Process\s+-Name|taskkill|pkill|killall', code, re.I))
        self.assertIn('-ActivationReviewed', text)

    @unittest.skipUnless(PWSH, 'pwsh is not installed')
    def test_the_whole_script_parses(self):
        cmd = ("$e=$null;[void][Management.Automation.Language.Parser]::ParseFile($env:TWO_CLIENTS_SCRIPT,[ref]$null,[ref]$e);"
               "if($e){$e|%{$_.Message};exit 1}")
        r = subprocess.run([PWSH, '-NoProfile', '-Command', cmd], capture_output=True, text=True, timeout=60,
                           env={**os.environ, 'TWO_CLIENTS_SCRIPT': str(SCRIPT)})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == '__main__':
    unittest.main()
