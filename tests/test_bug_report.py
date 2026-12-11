# SPDX-License-Identifier: GPL-2.0-or-later
"""The launcher's bug report (offline): what goes in the zip and what never does.

The redaction, the exclusion list and the zip writer are C++ (tools/launcher/src/report.cpp) with their own unit tests
(tools/launcher/build.ps1 -Test, report_tests). Here:
- the zip report_tests writes is read back with Python's zipfile (skipped when the launcher is not built);
- the Windows side (src/bug_report.cpp) gathers files only through the exclusion list and never names a file that must stay
  out of a report.
"""
import re
import shutil
import subprocess
import tempfile
import unittest
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAUNCHER = ROOT / 'tools' / 'launcher'


def built_report_tests():
    for p in sorted((LAUNCHER / 'build').glob('*/bin/report_tests*')):
        if p.suffix in ('', '.exe') and p.is_file():
            return p
    return None


class ZipReadBack(unittest.TestCase):
    @unittest.skipUnless(built_report_tests(), 'tools/launcher is not built with -Test: report_tests.exe is missing')
    def test_the_zip_opens_with_python_and_holds_the_entries(self):
        exe = built_report_tests()
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'sample.zip'
            proc = subprocess.run([str(exe), '--write-zip', str(out)], capture_output=True, text=True)
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            with zipfile.ZipFile(out) as z:
                self.assertIsNone(z.testzip())   # the CRCs match
                self.assertEqual(z.namelist(), ['report.txt', 'run/boot/d1-responder.err', 'launcher/destiny-launcher.log'])
                self.assertEqual(z.read('report.txt'), b'hello report\n')
                self.assertEqual(z.read('launcher/destiny-launcher.log'), b'a\x00b\n')
                # small members stay stored, bigger ones are deflated (the unit test deflate_tests checks both against its own inflater)
                self.assertTrue(all(i.compress_type in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED) for i in z.infolist()))


class WindowsSide(unittest.TestCase):
    def setUp(self):
        self.src = (LAUNCHER / 'src' / 'bug_report.cpp').read_text(encoding='utf-8')
        self.core = (LAUNCHER / 'src' / 'report.cpp').read_text(encoding='utf-8')

    def test_files_are_gathered_through_the_exclusion_list(self):
        self.assertIn('reportFileAllowed(', self.src)
        self.assertIn('redactUserPaths(', self.src)

    def test_nothing_that_must_stay_out_is_read(self):
        for name in ('config.json', 'manifest', 'eboot', '.elf', '.png', 'screenshot', 'frames'):
            self.assertNotIn(name, self.src.lower(), f'bug_report.cpp must not name {name}')

    def test_paths_json_only_says_where_folders_are_and_is_never_in_the_report(self):
        # It is parsed for the game folder (whose drive and size are reported) and for the network setup's log folder.
        code = [l for l in self.src.splitlines() if 'paths.json' in l and not l.lstrip().startswith('//')]
        self.assertEqual(len(code), 2, code)
        for line in code:
            self.assertRegex(line, r' (file|config) = appdata \+ L')
        for line in self.src.splitlines():
            if 'sources.push_back(' in line or 'logs.push_back(' in line:
                self.assertNotIn('config', line)
                self.assertNotIn('paths', line.lower().replace('redactuserpaths', ''))

    def test_the_exclusion_list_names_the_things_that_must_stay_out(self):
        for name in ('config.json', 'paths.json', 'manifest', 'eboot', 'screenshot', 'frame', '.key', '.pem', '.pkg', '.elf'):
            self.assertIn(f'"{name}"', self.core, name)

    def test_the_run_folder_must_be_inside_the_data_folder_and_links_are_not_followed(self):
        self.assertIn('pathInside(', self.src)
        self.assertIn('FILE_ATTRIBUTE_REPARSE_POINT', self.src)
        self.assertIn('not inside the data folder', self.src)

    def test_the_redaction_covers_the_environment_the_folders_and_the_names(self):
        for var in ('USERPROFILE', 'LOCALAPPDATA', 'APPDATA', 'HOMESHARE', 'OneDrive', 'OneDriveCommercial', 'OneDriveConsumer', 'USERNAME', 'COMPUTERNAME'):
            self.assertIn(f'L"{var}"', self.src, var)
        for folder in ('FOLDERID_Desktop', 'FOLDERID_Documents', 'FOLDERID_Downloads'):
            self.assertIn(folder, self.src)
        self.assertIn('CP_ACP', self.src)

    def test_the_previous_start_log_is_kept_and_used_when_the_latest_names_no_run(self):
        main = (LAUNCHER / 'src' / 'destiny_main.cpp').read_text(encoding='utf-8')
        copy = main.index('keepAsPreviousLog(')
        self.assertLess(copy, main.index('CREATE_ALWAYS'))        # kept before the log is truncated
        self.assertIn('previousLogPath(', main)
        self.assertIn('chooseRunFolder(', self.src)
        self.assertIn('destiny-launcher.prev.log', self.src)      # in the report's files
        self.assertIn('runFolderNote(', self.src)                 # the report says which log it used

    def test_the_relay_session_is_found_in_both_run_folder_layouts(self):
        upload = (LAUNCHER / 'src' / 'report_upload.cpp').read_text(encoding='utf-8')
        self.assertIn('relaySessionOf(', upload)
        self.assertNotIn('\\\\relay-session.txt', upload)          # no fixed layout left there
        self.assertIn('relaySessionFiles()', self.src)
        sess = (LAUNCHER / 'src' / 'session.cpp').read_text(encoding='utf-8')
        self.assertIn('{"relay-session.txt", "boot/relay-session.txt"}', sess)

    def test_the_live_emulator_log_is_one_fixed_file_under_the_same_limits(self):
        self.assertIn('needsLiveEmulatorLog(', self.src)
        self.assertIn('kLiveEmulatorLogName', self.src)
        self.assertIn('L"user", L"log", L"shad_log.txt"', self.src)   # never a path from anywhere else
        self.assertIn('FILE_ATTRIBUTE_REPARSE_POINT', self.src)
        # it joins the same sources as every other log, so the same tail limit and redaction apply
        self.assertLess(self.src.index('sources.push_back({d1l::kLiveEmulatorLogName'), self.src.index('readTail(s.path, s.maxBytes)'))

    def test_a_previous_runs_relay_session_is_not_sent_as_the_current_one(self):
        upload = (LAUNCHER / 'src' / 'report_upload.cpp').read_text(encoding='utf-8')
        self.assertIn('chooseRelaySession(fromPrevious', upload)
        self.assertIn('chooseRelaySession(fromPrevious', self.src)   # the note in report.txt

    def test_adopted_emulators_are_rechecked_and_a_failed_stop_is_logged(self):
        main = (LAUNCHER / 'src' / 'destiny_main.cpp').read_text(encoding='utf-8')
        self.assertIn('it->second == info.created', main)          # an adopted id counts only while it is the same process
        self.assertIn('could not be stopped', main)
        self.assertIn('ERROR_INVALID_PARAMETER', main)             # a process that is gone is not a failure

    def test_an_emulator_outside_the_job_is_adopted_only_by_path_and_start_time(self):
        main = (LAUNCHER / 'src' / 'destiny_main.cpp').read_text(encoding='utf-8')
        self.assertIn('isSessionEmulator(', main)
        self.assertIn('stopAdopted()', main)
        self.assertIn('info.created == a.second', main)           # re-checked on the opened handle before it is ended
        self.assertIn('destiny-launcher-events', main)
        self.assertIn('was not in the session\'s job', main)      # the event line

    def test_the_starting_screen_offers_save_bug_report_in_tester_mode_only(self):
        main = (LAUNCHER / 'src' / 'destiny_main.cpp').read_text(encoding='utf-8')
        self.assertIn('testerMode() && app.phase == Phase::Starting', main)
        self.assertIn('d1l_wizard::bugReport(app.window, app.root)', main)

    def test_the_zip_goes_to_the_desktop_with_the_agreed_name(self):
        self.assertIn('FOLDERID_Desktop', self.src)
        self.assertRegex(self.src, r'ProjectTiger-report-')

    def test_auto_submit_uses_redaction_and_pending_cap(self):
        upload = (LAUNCHER / 'src' / 'report_upload.cpp').read_text(encoding='utf-8')
        main = (LAUNCHER / 'src' / 'destiny_main.cpp').read_text(encoding='utf-8')
        self.assertIn('void submitAuto(', upload)
        self.assertIn('d1_report::collect(', upload)
        self.assertIn('d1l::redactMeta(', upload)
        self.assertIn('kAutoPendingCap', upload)
        self.assertIn('maybeAutoReport(', main)
        self.assertIn('waitForAutoSubmit(', main)

    def test_the_play_trace_goes_in_the_report_only_while_the_terms_are_accepted(self):
        # Auto reports and "Save bug report" gather through the same collect(): the trace is read there (head and tail when it is huge),
        # never counted against the logs' share, and left out unless the launcher said the tester terms are accepted.
        self.assertIn('readTrace(', self.src)
        self.assertIn('isPlaytraceName(', self.src)
        self.assertIn('joinPlaytraceEnds(', self.src)
        self.assertIn('if (d1l::isPlaytraceName(s.name) && !includeTrace) continue;', self.src)
        self.assertIn('run-sibling/" + c.name + "/playtrace.txt"', self.src)   # a mission1 session records beside its launcher.log
        self.assertIn('"playtrace.txt"', self.core)                             # on the allow-list
        diag = (LAUNCHER / 'src' / 'diag.cpp').read_text(encoding='utf-8')
        self.assertIn('" note trimmed "', diag)                                  # the marker line of the contract: E <t> note trimmed <n> bytes
        self.assertIn('lastPlaytraceTime(head)', diag)                          # t = the last time of the kept start, never 0 after real lines
        # a trace over head + tail (10 MB) is always cut when read, not only when the zip is over the cap
        self.assertIn('kTraceReadMax = d1l::kTraceKeepHead + d1l::kTraceKeepTail', self.src)
        self.assertIn('kTraceKeepHead = 2u * 1024u * 1024u', (LAUNCHER / 'include' / 'd1l' / 'diag.h').read_text(encoding='utf-8'))
        self.assertIn('kTraceKeepTail = 8u * 1024u * 1024u', (LAUNCHER / 'include' / 'd1l' / 'diag.h').read_text(encoding='utf-8'))
        main = (LAUNCHER / 'src' / 'destiny_main.cpp').read_text(encoding='utf-8')
        self.assertIn('setIncludePlayTrace(termsInForce())', main)
        self.assertIn('autoReportsAllowed(d1l_wizard::testerMode(), app.termsAccepted', main)   # accepted terms = automatic reports on

    def test_queued_reports_follow_the_terms(self):
        up = (LAUNCHER / 'src' / 'report_upload.cpp').read_text(encoding='utf-8')
        main = (LAUNCHER / 'src' / 'destiny_main.cpp').read_text(encoding='utf-8')
        retry = up[up.index('void retryPending(HWND notify) {'):]
        # the quiet retry skips an automatic report, or one holding a play trace, unless the terms are accepted; before the count is written or anything is sent
        self.assertLess(retry.index('d1l::pendingMaySend(meta, zip, termsInForce, autoReportsSwitch)'), retry.index('writePendingState(before + 1)'))
        self.assertIn('int purgePendingForDecline()', up)
        self.assertIn('d1l::pendingMaySend(meta, zip, false)', up)                # the purge deletes exactly what may not be sent
        # a decline or a withdraw purges the queue, and the retry is told whether the terms are in force
        self.assertIn('d1_upload::purgePendingForDecline()', main)
        self.assertIn('d1_upload::setTermsInForce(termsInForce())', main)


if __name__ == '__main__':
    unittest.main()
