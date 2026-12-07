# SPDX-License-Identifier: GPL-2.0-or-later
"""d1-lab-net.ps1 says which step failed and why, and saves the same text in d1-lab-net.log (offline, no administrator).

The script runs for real, in a copy of its folder whose path has a space, under a wrapper that defines stand-ins for the
administrator check and the NetAdapter/NetSecurity/NetTCPIP/DnsClient cmdlets (a function beats a cmdlet of the same name).
The stand-ins keep the firewall rules in memory; nothing here reads or changes this PC's network setup, hosts file or
firewall. The hosts file is a fake one under a fake SystemRoot, TEMP is a temp folder.

Exit codes: 0 done, 1 not administrator, 2 the adapter needs a restart or manual steps, 3 an unexpected error in a step,
4 the server firewall rules had problems.
"""
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_tester_mode import PWSH, SETUP  # noqa: E402

WINDOWS = sys.platform == 'win32'
POWERSHELL5 = shutil.which('powershell')
BLOCK = 'D1 shadPS4 - block outbound'

WRAPPER = r'''
$ErrorActionPreference = 'Stop'
$global:Fw = New-Object System.Collections.ArrayList
if ($env:T_PRELOAD) { [void]$global:Fw.Add([pscustomobject]@{ Name = 'old-1'; DisplayName = 'D1 shadPS4 - block outbound'; Direction = 'Outbound'; Group = '' }) }
if ($env:T_STATE -and (Test-Path -LiteralPath $env:T_STATE)) { foreach ($l in @(Get-Content -LiteralPath $env:T_STATE)) { $f = $l -split '[|]'; [void]$global:Fw.Add([pscustomobject]@{ Name = $f[0]; DisplayName = $f[1]; Direction = $f[2]; Group = $f[3] }) } }
function Test-D1Administrator { $env:T_ADMIN -ne '0' }
if (-not $env:T_REAL_READ) { function Read-Host { param($Prompt) '' } }   # T_REAL_READ: the real Read-Host, which throws without a console
function ipconfig { }
function Get-NetAdapter { [pscustomobject]@{ Name = 'D1 Lab'; ComponentID = '*msloop'; InterfaceDescription = 'stand-in' } }
function Rename-NetAdapter { }
function Get-NetIPAddress { }
function Remove-NetIPAddress { }
function Set-NetIPInterface { }
function New-NetIPAddress { }
function Set-DnsClient { }
function Set-DnsClientServerAddress { }
function Disable-NetAdapterBinding { }
function Get-NetFirewallApplicationFilter { }
function Get-NetFirewallPortFilter { param([Parameter(ValueFromPipeline)]$r) process { [pscustomobject]@{ LocalPort = 'Any'; Protocol = 'TCP' } } }
function Get-NetFirewallAddressFilter { param([Parameter(ValueFromPipeline)]$r) process { [pscustomobject]@{ LocalAddress = 'Any'; RemoteAddress = 'Any' } } }
function Get-NetFirewallRule {
    param($DisplayName, $Group)
    @($global:Fw | Where-Object { (-not $DisplayName -or $_.DisplayName -eq $DisplayName) -and (-not $Group -or $_.Group -eq $Group) })
}
function New-NetFirewallRule {
    param($DisplayName, $Direction, $Program, $Action, $Profile, $RemoteAddress, $Description, $Group, $LocalAddress, $Protocol, $LocalPort)
    if ($env:T_FAIL_CREATE -eq $Direction) { throw "stand-in: cannot create the $Direction rule" }
    $r = [pscustomobject]@{ Name = [guid]::NewGuid().ToString(); DisplayName = $DisplayName; Direction = "$Direction"; Group = "$Group" }
    [void]$global:Fw.Add($r)
    $r
}
function Remove-NetFirewallRule {
    param($Name, $PolicyStore, [Parameter(ValueFromPipeline)]$InputObject)
    process {
        if ($env:T_FAIL_REMOVE) { throw 'stand-in: cannot remove a rule' }
        $n = if ($Name) { $Name } else { $InputObject.Name }
        if ($env:T_FAIL_REMOVE_NAME -and $n -eq $env:T_FAIL_REMOVE_NAME) { throw 'stand-in: a policy rule cannot be removed' }
        foreach ($r in @($global:Fw | Where-Object { $_.Name -eq $n })) { $global:Fw.Remove($r) }
    }
}
# Windows PowerShell 5.1 compiles Add-Type with the csc under SystemRoot, so the script's native helper is compiled before SystemRoot is faked.
Add-Type -Namespace D1 -Name Native -MemberDefinition @'
[System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern uint GetLongPathNameW(string path, System.Text.StringBuilder buf, uint size);
[System.Runtime.InteropServices.DllImport("kernel32.dll", CharSet = System.Runtime.InteropServices.CharSet.Unicode)]
public static extern uint QueryDosDeviceW(string device, System.Text.StringBuilder buf, uint size);
'@
$env:SystemRoot = $env:T_SYSROOT
& $env:T_SCRIPT -Mode $env:T_MODE
$code = if ($null -eq $LASTEXITCODE) { 0 } else { $LASTEXITCODE }
if ($env:T_STATE) { @($global:Fw | ForEach-Object { "$($_.Name)|$($_.DisplayName)|$($_.Direction)|$($_.Group)" }) | Set-Content -LiteralPath $env:T_STATE }
foreach ($r in $global:Fw) { "FW|$($r.DisplayName)|$($r.Direction)|$($r.Name)" }
"CODE=$code"
'''


@unittest.skipUnless(WINDOWS and PWSH, 'the setup script is a Windows PowerShell script')
class LabNetErrors(unittest.TestCase):
    shell = PWSH

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self._tmp.cleanup)
        self.tmp = Path(self._tmp.name)
        # the release folder has a space in its path, as an unzip folder under "My Games" does
        self.rel = self.tmp / 'with space' / 'rel'
        self.ps4 = self.rel / 'tools' / 'ps4_setup'
        self.ps4.mkdir(parents=True)
        for name in ('d1-lab-net.ps1', 'D1Paths.ps1', 'D1Loopback.ps1', 'd1-hosts.txt'):
            shutil.copy(SETUP / name, self.ps4 / name)
        self.temp = self.tmp / 'tempdir'
        self.temp.mkdir()
        self.sysroot = self.tmp / 'win'
        hosts = self.sysroot / 'System32' / 'drivers' / 'etc'
        hosts.mkdir(parents=True)
        (hosts / 'hosts').write_bytes(b'127.0.0.1 localhost\r\n')
        self.wrapper = self.tmp / 'wrapper.ps1'
        self.wrapper.write_text(WRAPPER, encoding='utf-8')

    def run_setup(self, mode='apply', **extra):
        env = {k: v for k, v in os.environ.items() if not k.startswith('D1_')}
        env.update(D1_ROOT=str(self.tmp / 'root'), D1_PATHS_CONFIG=str(self.tmp / 'none.json'), TEMP=str(self.temp), TMP=str(self.temp),
                   T_SCRIPT=str(self.ps4 / 'd1-lab-net.ps1'), T_MODE=mode, T_SYSROOT=str(self.sysroot))
        env.update(extra)
        r = subprocess.run([self.shell, '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', str(self.wrapper)],
                           capture_output=True, text=True, env=env, timeout=300, stdin=subprocess.DEVNULL)
        code = [ln for ln in r.stdout.splitlines() if ln.startswith('CODE=')]
        self.assertTrue(code, 'wrapper did not finish:\n' + r.stdout + r.stderr)
        rules = [ln.split('|') for ln in r.stdout.splitlines() if ln.startswith('FW|')]
        return int(code[0][5:] or -1), r.stdout, rules

    @property
    def log(self):
        return (self.temp / 'd1-lab-net.log').read_text(encoding='utf-8-sig')

    def blocks(self, rules):
        return [r for r in rules if r[1] == BLOCK]

    def test_success_in_a_path_with_a_space_writes_the_log(self):
        code, out, rules = self.run_setup()
        self.assertEqual(code, 0, out)
        self.assertEqual(len(self.blocks(rules)), 1)
        self.assertIn('STEP: set the emulator outbound block', self.log)
        self.assertIn('Applied:', self.log)
        self.assertIn('10.77.0.2', (self.sysroot / 'System32' / 'drivers' / 'etc' / 'hosts').read_text())

    def test_log_is_in_the_staging_folder_when_it_exists_and_is_overwritten(self):
        staging = self.tmp / 'root' / 'd1preservation-main' / 'cfw-staging'
        staging.mkdir(parents=True)
        self.run_setup()
        self.run_setup()
        text = (staging / 'd1-lab-net.log').read_text(encoding='utf-8-sig')
        self.assertEqual(text.count('d1-lab-net -Mode apply'), 1)
        self.assertFalse((self.temp / 'd1-lab-net.log').exists())

    def test_error_in_set_block_is_exit_3_with_step_and_message_in_log_and_console(self):
        code, out, rules = self.run_setup(T_FAIL_CREATE='Outbound')
        self.assertEqual(code, 3, out)
        for text in (out, self.log):
            self.assertIn('failed in this step: set the emulator outbound block', text)
            self.assertIn('stand-in: cannot create the Outbound rule', text)
        self.assertIn('d1-lab-net.log', out)   # where the log is
        self.assertIn("FAILED in step 'set the emulator outbound block'", self.log)

    def test_old_block_is_still_there_after_a_failed_create(self):
        code, out, rules = self.run_setup(T_PRELOAD='1', T_FAIL_CREATE='Outbound')
        self.assertEqual(code, 3, out)
        self.assertEqual([r[3] for r in self.blocks(rules)], ['old-1'])

    def test_old_block_is_replaced_after_a_good_create(self):
        code, out, rules = self.run_setup(T_PRELOAD='1')
        self.assertEqual(code, 0, out)
        self.assertEqual(len(self.blocks(rules)), 1)
        self.assertNotEqual(self.blocks(rules)[0][3], 'old-1')

    def test_failed_removal_of_the_old_block_keeps_both_blocking(self):
        code, out, rules = self.run_setup(T_PRELOAD='1', T_FAIL_REMOVE='1')
        self.assertEqual(code, 3, out)
        self.assertEqual(len(self.blocks(rules)), 2)

    def test_remove_mode_fails_safe_too(self):
        code, out, rules = self.run_setup(mode='remove', T_PRELOAD='1', T_FAIL_CREATE='Outbound')
        self.assertEqual(code, 3, out)
        self.assertEqual([r[3] for r in self.blocks(rules)], ['old-1'])

    def test_not_administrator_is_exit_1_and_changes_nothing(self):
        code, out, rules = self.run_setup(T_ADMIN='0', T_PRELOAD='1')
        self.assertEqual(code, 1, out)
        self.assertEqual([r[3] for r in rules], ['old-1'])
        self.assertIn('Run as administrator', self.log)
        self.assertEqual((self.sysroot / 'System32' / 'drivers' / 'etc' / 'hosts').read_bytes(), b'127.0.0.1 localhost\r\n')

    def test_server_rule_problems_are_exit_4_and_the_block_is_in_place(self):
        servers = self.rel / 'bin' / 'servers'
        servers.mkdir(parents=True)
        for exe in ('d1-responder.exe', 'd1-activity-host.exe', 'shadnet-server.exe'):
            (servers / exe).write_bytes(b'')
        code, out, rules = self.run_setup(T_FAIL_CREATE='Inbound')
        self.assertEqual(code, 4, out)
        self.assertEqual(len(self.blocks(rules)), 1)
        self.assertIn('stand-in: cannot create the Inbound rule', self.log)

    def test_real_read_host_without_a_console_still_exits_with_the_intended_code(self):
        # no stand-in for Read-Host: -NonInteractive makes it throw, stdin is NUL
        code, out, _ = self.run_setup(T_REAL_READ='1', T_FAIL_CREATE='Outbound')
        self.assertEqual(code, 3, out)
        code, out, _ = self.run_setup(T_REAL_READ='1', T_ADMIN='0')
        self.assertEqual(code, 1, out)
        servers = self.rel / 'bin' / 'servers'
        servers.mkdir(parents=True)
        for exe in ('d1-responder.exe', 'd1-activity-host.exe', 'shadnet-server.exe'):
            (servers / exe).write_bytes(b'')
        code, out, _ = self.run_setup(T_REAL_READ='1', T_FAIL_CREATE='Inbound')
        self.assertEqual(code, 4, out)
        code, out, _ = self.run_setup(T_REAL_READ='1')
        self.assertEqual(code, 0, out)   # the same setup without a forced failure

    def test_a_missing_helper_script_is_reported_not_silent(self):
        (self.ps4 / 'D1Paths.ps1').unlink()
        code, out, rules = self.run_setup(T_REAL_READ='1')
        self.assertEqual(code, 3, out)
        self.assertEqual(rules, [])
        self.assertIn('failed in this step: load the helper scripts', out)
        self.assertIn('D1Paths.ps1', self.log)

    def test_an_unremovable_old_rule_does_not_pile_up_duplicates(self):
        state = str(self.tmp / 'state.json')
        extra = dict(T_STATE=state, T_FAIL_REMOVE_NAME='old-1')
        code, out, rules = self.run_setup(T_PRELOAD='1', **extra)
        self.assertEqual(code, 3, out)
        self.assertIn("could not be removed: 'old-1'", out)
        first = {r[3] for r in self.blocks(rules)}
        self.assertEqual(len(first), 2)
        code, out, rules = self.run_setup(**extra)
        self.assertEqual(code, 3, out)
        second = {r[3] for r in self.blocks(rules)}
        self.assertEqual(len(second), 2)          # the rule that cannot be removed, plus one new rule
        self.assertIn('old-1', second)
        self.assertEqual(len(second & first), 1)  # the first run's new rule was replaced

    def test_a_log_folder_that_is_a_junction_is_refused(self):
        staging = self.tmp / 'root' / 'd1preservation-main' / 'cfw-staging'
        staging.parent.mkdir(parents=True)
        target = self.tmp / 'elsewhere'
        target.mkdir()
        made = subprocess.run(['cmd', '/c', 'mklink', '/J', str(staging), str(target)], capture_output=True, text=True, stdin=subprocess.DEVNULL)
        if made.returncode != 0:
            self.skipTest('cannot create a junction here: ' + made.stdout + made.stderr)
        self.addCleanup(os.rmdir, staging)   # runs before the temp folder is removed; never follows the junction
        code, out, _ = self.run_setup()
        self.assertEqual(code, 0, out)
        self.assertIn('No log is written', out)
        self.assertEqual(list(target.iterdir()), [])

    def run_cmd(self, name, ps1_body):
        d = self.tmp / 'cmd dir'
        d.mkdir(exist_ok=True)
        shutil.copy(SETUP / name, d / name)
        (d / 'd1-lab-net.ps1').write_text(ps1_body, encoding='ascii')   # a stand-in script: the real one is never started here
        r = subprocess.run(['cmd', '/c', str(d / name)], capture_output=True, text=True, timeout=120, stdin=subprocess.DEVNULL)
        return r.returncode, r.stdout + r.stderr

    def test_cmd_files_pass_the_code_on_and_explain_a_start_failure(self):
        for name in ('d1-lab-net.cmd', 'd1-lab-net-remove.cmd'):
            with self.subTest(name=name):
                code, out = self.run_cmd(name, "param([string]$Mode)\nthrow 'boom'\n")
                self.assertEqual(code, 1, out)
                self.assertIn('could not start, or it was not run as administrator', out)
                self.assertIn('boom', out)
                code, out = self.run_cmd(name, "param([string]$Mode)\nexit 3\n")
                self.assertEqual(code, 3, out)
                self.assertNotIn('could not start', out)

    def test_cmd_quotes_its_path_and_passes_the_exit_code_on(self):
        text = (SETUP / 'd1-lab-net.cmd').read_text(encoding='ascii')
        self.assertIn('-File "%~dp0d1-lab-net.ps1"', text)
        self.assertIn('exit /b %D1RC%', text)
        self.assertIn('-File "%~dp0d1-lab-net.ps1" -Mode remove', (SETUP / 'd1-lab-net-remove.cmd').read_text(encoding='ascii'))


@unittest.skipUnless(WINDOWS and PWSH and POWERSHELL5, 'Windows PowerShell 5.1 runs the .cmd')
class LabNetErrorsWindowsPowerShell(LabNetErrors):
    """The same runs under Windows PowerShell 5.1, which is what d1-lab-net.cmd starts."""
    shell = POWERSHELL5


if __name__ == '__main__':
    unittest.main()
