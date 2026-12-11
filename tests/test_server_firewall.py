# SPDX-License-Identifier: GPL-2.0-or-later
"""The tester network setup's firewall rules for the release's servers (offline, no administrator).

d1-lab-net.ps1 dot-sourced only defines functions, so the rule specs, the address matching, the selection of
which rules to create, keep and remove, the server folder derivation and the rule evaluation the network check
uses are tested here on fake rule lists. Nothing here calls New-NetFirewallRule or reads the machine's firewall;
the stable-path test is a d1-full-game.ps1 dry run on a fake tester layout.
"""
import json
import os
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_tester_mode import FULL_GAME, PWSH, SESSION_PROFILE, SETUP, Layout, norm, pwsh  # noqa: E402

# Windows Firewall rules, Windows paths and drive letters: these only mean something on Windows.
WINDOWS = sys.platform == 'win32'

LAB_NET = SETUP / 'd1-lab-net.ps1'
EXES = ('d1-responder.exe', 'd1-activity-host.exe', 'shadnet-server.exe')
GROUP = 'Project Tiger servers'
LEGACY_GROUP = 'D1 Reimagined servers'
BIN = 'C:\\b\\'
PROGS = [BIN + e for e in EXES]


def ps_json(code, env=None):
    r = pwsh(['-Command', ". '%s'; %s | ConvertTo-Json -Depth 6 -Compress" % (LAB_NET, code)], env or dict(os.environ))
    assert r.returncode == 0, r.stderr + r.stdout
    return json.loads(r.stdout) if r.stdout.strip() else None


def as_list(v):
    return [] if v is None else [v] if isinstance(v, (str, dict)) else v


def rule(program, action='Allow', name='r', **kw):
    """A flat rule as the check sees it; the defaults are what the setup creates."""
    r = {'Name': name, 'DisplayName': name, 'Group': '', 'Enabled': 'True', 'Direction': 'Inbound', 'Action': action, 'Profile': 'Any',
         'Program': program, 'LocalAddress': ['10.77.0.2', '127.0.0.1'], 'RemoteAddress': ['10.77.0.0/24', '127.0.0.1'],
         'LocalPort': ['Any'], 'Protocol': 'TCP'}
    r.update(kw)
    return r


class FakeRules:
    def write(self, rules):
        f = tempfile.NamedTemporaryFile('w', suffix='.json', delete=False)
        self.addCleanup(os.unlink, f.name)
        json.dump(rules, f)
        f.close()
        return f.name

    def call(self, fn, rules, args):
        return as_list(ps_json("$r = Get-Content -Raw '%s' | ConvertFrom-Json; @(%s $r %s) | ForEach-Object { $_.Name }" % (self.write(rules), fn, args)))

    def problems(self, rules, programs=PROGS):
        out = ps_json("$r = Get-Content -Raw '%s' | ConvertFrom-Json; @(Get-D1ServerFirewallProblems $r @(%s))"
                      % (self.write(rules), ','.join("'%s'" % p for p in programs)))
        return as_list(out)

    def prompt_removals(self, rules, programs=PROGS):
        return self.call('Select-D1PromptBlocks', rules, '@(%s)' % ','.join("'%s'" % p for p in programs))


@unittest.skipUnless(PWSH, 'pwsh is not installed')
@unittest.skipUnless(WINDOWS, 'Windows Firewall and Windows paths')
class ServerFirewallSpecs(unittest.TestCase):
    def test_specs_are_exact_inbound_allows_on_the_lab_address(self):
        specs = ps_json(r"Get-D1ServerFirewallSpecs 'C:\rel\bin'")
        self.assertEqual(sorted({s['Program'] for s in specs}), sorted('C:\\rel\\bin\\' + e for e in EXES))
        for s in specs:
            self.assertEqual((s['Direction'], s['Action'], s['Profile'], s['Group']), ('Inbound', 'Allow', 'Any', GROUP))
            self.assertEqual(s['LocalAddress'], ['10.77.0.2', '127.0.0.1'])
            self.assertEqual(s['RemoteAddress'], ['10.77.0.0/24', '127.0.0.1'])
            self.assertTrue(s['DisplayName'].startswith('D1 server - '))
            self.assertIn(s['Protocol'], ('TCP', 'UDP'))
        names = sorted(s['DisplayName'] for s in specs)
        self.assertEqual(names, ['D1 server - d1-activity-host', 'D1 server - d1-responder', 'D1 server - d1-responder (UDP)', 'D1 server - shadnet-server'])
        self.assertEqual([s['Protocol'] for s in specs if 'UDP' in s['DisplayName']], ['UDP'], 'only the responder (BAP observer) uses UDP')

    def test_specs_only_for_the_exes_asked_for(self):
        specs = as_list(ps_json(r"Get-D1ServerFirewallSpecs 'C:\rel\bin' '10.77.0.2' @('shadnet-server.exe')"))
        self.assertEqual([s['DisplayName'] for s in specs], ['D1 server - shadnet-server'])

    def test_address_matching(self):
        cases = [('Any', True), ('10.77.0.2', True), ('10.77.0.0/24', True), ('10.77.0.1-10.77.0.9', True), ('192.0.2.0/24', False),
                 ('127.0.0.1', False), ('10.77.0.3', False), ('10.77.0.0/16', True), ('10.77.0.0/255.255.255.0', True), ('10.77.0.0/255.255.0.0', True), ('192.0.2.0/255.255.255.0', False), ('10.77.0.3-10.77.0.9', False), ('LocalSubnet', False),
                 ('198.51.100.0/24', False), ('203.0.113.7', False)]
        for spec, want in cases:
            self.assertEqual(ps_json("Test-D1AddressCovered '10.77.0.2' @('%s')" % spec), want, spec)

    def test_port_matching(self):
        for spec, want in [('Any', True), ('443', True), ('400-500', True), ('80', False), ('1-100', False)]:
            self.assertEqual(ps_json("Test-D1PortCovered 443 @('%s')" % spec), want, spec)


@unittest.skipUnless(PWSH, 'pwsh is not installed')
@unittest.skipUnless(WINDOWS, 'Windows Firewall and Windows paths')
class CheckEvaluation(FakeRules, unittest.TestCase):
    def test_passes_with_an_allow_for_each_and_no_block(self):
        self.assertEqual(self.problems([rule(p) for p in PROGS]), [])

    def test_our_rule_as_windows_reads_it_back_counts(self):
        # Get-NetFirewallAddressFilter returns subnets with dotted masks (10.77.0.0/24 -> 10.77.0.0/255.255.255.0).
        r = dict(LocalAddress=['10.77.0.2', '127.0.0.1'], RemoteAddress=['10.77.0.0/255.255.255.0', '127.0.0.1'])
        self.assertEqual(self.problems([rule(p, **r) for p in PROGS]), [])

    def test_windows_own_prompt_allow_counts(self):
        r = dict(LocalAddress=['Any'], RemoteAddress=['Any'], Profile='Domain, Private, Public')
        self.assertEqual(self.problems([rule(p, **r) for p in PROGS]), [])

    def test_missing_allow_is_named(self):
        problems = self.problems([rule(PROGS[0]), rule(PROGS[2])])
        self.assertEqual(len(problems), 1)
        self.assertIn('d1-activity-host.exe', problems[0])
        self.assertIn('no enabled inbound Allow', problems[0])

    def test_block_is_named_whatever_its_shape(self):
        rules = [rule(p) for p in PROGS] + [rule(PROGS[0], 'Block', name='my block', Group='mine', LocalAddress=['192.0.2.5'])]
        problems = self.problems(rules)
        self.assertEqual(len(problems), 1)
        self.assertTrue('Block rule for' in problems[0] and 'd1-responder.exe' in problems[0] and 'my block' in problems[0], problems)

    def test_a_disabled_block_or_one_for_another_program_is_ignored(self):
        rules = [rule(p) for p in PROGS] + [rule(PROGS[0], 'Block', Enabled='False'), rule('C:\\other\\x.exe', 'Block')]
        self.assertEqual(self.problems(rules), [])

    def test_each_rejection(self):
        p = [PROGS[0]]
        bad = {
            'disabled': dict(Enabled='False'),
            'outbound': dict(Direction='Outbound'),
            'only Private': dict(Profile='Private'),
            'Domain and Private only': dict(Profile='Domain, Private'),
            'local address elsewhere': dict(LocalAddress=['192.0.2.5']),
            'local keyword': dict(LocalAddress=['LocalSubnet']),
            'remote elsewhere': dict(RemoteAddress=['192.0.2.0/24']),
            'remote only part of the /24': dict(RemoteAddress=['10.77.0.2']),
            'ports without the others': dict(LocalPort=['80']),
            'UDP only': dict(Protocol='UDP'),
            'another program': dict(Program='C:\\old\\d1-responder.exe'),
        }
        for why, kw in bad.items():
            problems = self.problems([rule(PROGS[0], **kw)], p)
            self.assertEqual(len(problems), 1, why)
            self.assertIn('no enabled inbound Allow', problems[0], why)

    def test_all_the_responders_ports_pass_and_a_range_counts(self):
        ports = ['80', '8080', '31315', '8788', '443', '32556', '3075']
        self.assertEqual(self.problems([rule(PROGS[0], LocalPort=ports)], [PROGS[0]]), [])
        self.assertEqual(self.problems([rule(PROGS[0], LocalPort=['1-65535'])], [PROGS[0]]), [])
        self.assertEqual(self.problems([rule(PROGS[0], LocalPort=ports[:-1])], [PROGS[0]])[0][:2], 'no')

    def test_path_match_ignores_case(self):
        self.assertEqual(self.problems([rule('c:\\B\\D1-RESPONDER.EXE')], [PROGS[0]]), [])


@unittest.skipUnless(PWSH, 'pwsh is not installed')
@unittest.skipUnless(WINDOWS, 'Windows Firewall and Windows paths')
class RuleSelection(FakeRules, unittest.TestCase):
    def test_windows_prompt_block_is_removed(self):
        rules = [rule(PROGS[0], 'Block', name='a', DisplayName='d1-responder', Profile='Private', Protocol='TCP'),
                 rule(PROGS[0], 'Block', name='b', DisplayName='d1-responder', Profile='Public', Protocol='UDP'),
                 rule(PROGS[1], 'Block', name='c', DisplayName='d1-activity-host'),
                 rule(PROGS[2], 'Block', name='d', DisplayName='SHADNET-SERVER')]
        self.assertEqual(sorted(self.prompt_removals(rules)), ['a', 'b', 'c', 'd'])

    def test_what_is_kept(self):
        rules = [
            rule(PROGS[0], 'Block', name='hand-made scoped', DisplayName='Block responder from the office', LocalAddress=['192.0.2.5']),
            rule(PROGS[0], 'Block', name='named like Windows but grouped', DisplayName='d1-responder', Group='My blocks'),
            rule(PROGS[0], 'Block', name='disabled prompt', DisplayName='d1-responder', Enabled='False'),
            rule(PROGS[0], 'Block', name='outbound', DisplayName='d1-responder', Direction='Outbound'),
            rule('C:\\other\\d1-responder.exe', 'Block', name='another path', DisplayName='d1-responder'),
            rule('C:\\other\\app.exe', 'Block', name='another program', DisplayName='app'),
            rule(PROGS[0], 'Allow', name='an allow', DisplayName='d1-responder'),
        ]
        self.assertEqual(self.prompt_removals(rules), [])

    def test_our_older_rules_are_replaced_by_group_not_by_name(self):
        rules = [rule(PROGS[0], name='new1', Group=GROUP), rule(PROGS[1], name='new2', Group=GROUP),
                 rule('C:\\old\\release\\d1-responder.exe', name='old', Group=GROUP, DisplayName='D1 server - d1-responder'),
                 rule(PROGS[0], name='not ours', DisplayName='D1 server - d1-responder', Group='')]
        self.assertEqual(self.call('Select-D1ObsoleteOwnRules', rules, "@('new1','new2')"), ['old'])
        self.assertEqual(sorted(self.call('Select-D1ObsoleteOwnRules', rules, '@()')), ['new1', 'new2', 'old'])

    def test_rules_in_the_pre_rename_group_are_still_ours(self):
        rules = [rule(PROGS[0], name='new1', Group=GROUP), rule(PROGS[0], name='legacy', Group=LEGACY_GROUP)]
        self.assertEqual(self.call('Select-D1ObsoleteOwnRules', rules, "@('new1')"), ['legacy'])


@unittest.skipUnless(PWSH, 'pwsh is not installed')
@unittest.skipUnless(WINDOWS, 'Windows Firewall and Windows paths')
class OwnServerFolder(unittest.TestCase):
    def tree(self, tmp, exes=EXES, make_bin=True):
        root = Path(tmp) / 'release'
        script = root / 'tools' / 'ps4_setup'
        script.mkdir(parents=True)
        servers = root / 'bin' / 'servers'
        if make_bin:
            servers.mkdir(parents=True)
            for e in exes:
                (servers / e).write_bytes(b'x')
        return script, servers

    def resolve(self, script, requested=''):
        return ps_json("Resolve-D1OwnServerBin '%s' '%s'" % (script, requested))

    def test_the_folder_beside_the_script_is_used(self):
        with tempfile.TemporaryDirectory() as tmp:
            script, servers = self.tree(tmp)
            r = self.resolve(script)
            self.assertFalse(r['Refused'])
            self.assertEqual(norm(r['Path']), norm(servers))

    def test_another_requested_folder_is_ignored_with_a_message(self):
        with tempfile.TemporaryDirectory() as tmp:
            script, servers = self.tree(tmp)
            other = Path(tmp) / 'elsewhere'
            other.mkdir()
            r = self.resolve(script, other)
            self.assertEqual(norm(r['Path']), norm(servers), 'the elevated actions never follow D1_SERVER_BIN')
            self.assertTrue(any('ignoring' in m for m in as_list(r['Messages'])), r)
            same = self.resolve(script, servers)
            self.assertEqual(as_list(same['Messages']), [])

    def test_no_bin_servers_means_no_rules_and_is_not_a_refusal(self):
        with tempfile.TemporaryDirectory() as tmp:
            script, _ = self.tree(tmp, make_bin=False)
            r = self.resolve(script)
            self.assertIsNone(r['Path'])
            self.assertFalse(r['Refused'])

    def test_missing_exes_are_refused(self):
        with tempfile.TemporaryDirectory() as tmp:
            script, _ = self.tree(tmp, exes=EXES[:2])
            r = self.resolve(script)
            self.assertIsNone(r['Path'])
            self.assertTrue(r['Refused'])
            self.assertIn('shadnet-server.exe', ' '.join(as_list(r['Messages'])))

    def test_relative_and_unc_locations_are_refused(self):
        for script in ('tools\\ps4_setup', '\\\\fileserver\\share\\release\\tools\\ps4_setup', '//fileserver/share/release/tools/ps4_setup'):
            r = self.resolve(script)
            self.assertIsNone(r['Path'], script)
            self.assertTrue(r['Refused'], script)

    def test_a_non_local_drive_is_refused(self):
        self.assertIn('absolute local path', ps_json(r"Get-D1ServerBinRefusal 'servers\bin'"))
        self.assertIn('absolute local path', ps_json(r"Get-D1ServerBinRefusal '\\host\share\bin'"))
        self.assertIsNone(ps_json("Get-D1ServerBinRefusal '%s'" % tempfile.gettempdir()), 'the temp folder is on a fixed local disk')


@unittest.skipUnless(PWSH, 'pwsh is not installed')
class StablePath(unittest.TestCase):
    def test_tester_mode_runs_the_servers_from_server_bin(self):
        with tempfile.TemporaryDirectory() as tmp:
            lay = Layout(tmp)
            r = pwsh(['-File', str(FULL_GAME), '-DryRun', '-Json', '-Profile', str(SESSION_PROFILE), '-Name', 'fw1'], lay.env())
            self.assertEqual(r.returncode, 0, r.stderr + r.stdout)
            m = json.loads(r.stdout)
            self.assertEqual(norm(m['locations']['BIN']), norm(lay.bin), 'the boot starts the servers from the release folder, not a copy')
            self.assertEqual({norm(Path(s['path']).parent) for s in m['servers']}, {norm(lay.bin)})


class Source(unittest.TestCase):
    def test_lab_net_script_keeps_the_scope_and_undo(self):
        text = LAB_NET.read_text(encoding='utf-8')
        self.assertRegex(text, r"Group\s+= \$D1ServerGroup")
        self.assertIn("$D1LegacyServerGroups = @('D1 Reimagined servers')", text)   # the pre-rename group is still replaced and removed
        self.assertIn("Get-NetFirewallRule -Group $_", text)
        self.assertNotIn('DisplayName "D1 server', text)   # never remove or replace by a DisplayName wildcard
        self.assertNotIn('-DisplayName "$D1ServerRulePrefix', text)
        self.assertRegex(text, r"Removing the firewall group")
        self.assertLess(text.index('New-NetFirewallRule @spec'), text.index('Select-D1ObsoleteOwnRules $old'))
        self.assertLess(text.index('Select-D1ObsoleteOwnRules $old'), text.index('Select-D1PromptBlocks @('))


if __name__ == '__main__':
    unittest.main()
