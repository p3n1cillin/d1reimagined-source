# SPDX-License-Identifier: GPL-2.0-or-later
"""Checks on tools/launcher (Destiny.exe, the one-click launcher) that need no compiler and no game files.

The C++ core has its own unit tests (tools/launcher/build.ps1 -Test). Here: every source file carries the
SPDX header and the contributor's copyright line, the README documents every knob the Settings window
writes, no launcher source changes the system (admin, firewall, hosts; the one exception is the `runas` verb in setup_wizard.cpp: Destiny.exe never elevates itself, the tester release's Setup window can start d1-lab-net.cmd as administrator through Windows' own UAC prompt, only when the tester presses "Set up network (administrator)"), and the session script parses and,
on Windows, prints a dry run for each session without starting anything.
"""
import os
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAUNCHER = ROOT / "tools" / "launcher"
# Project code only: third_party/ holds unmodified vendored code and fonts with their own licences (see THIRD_PARTY.md).
SOURCES = [p for p in LAUNCHER.rglob("*") if p.is_file() and not {"build", "third_party"} & set(p.relative_to(LAUNCHER).parts)
           and p.suffix in {".cpp", ".h", ".ps1", ".txt", ".env", ".md", ".rc"}]
PWSH = shutil.which("pwsh")


class LauncherFiles(unittest.TestCase):
    def test_every_file_has_the_licence_and_the_contributor_line(self):
        self.assertTrue(SOURCES, "no launcher files found")
        for p in SOURCES:
            head = p.read_text(encoding="utf-8")[:600]
            self.assertIn("SPDX-License-Identifier: GPL-2.0-or-later", head, p.name)
            self.assertTrue("Copyright 2026 xpbeats00-sudo (Platinum Banner)" in head or "Copyright 2026 D1 Reimagined contributors" in head,
                            p.name)

    def test_vendored_ui_code_and_fonts_carry_their_licences_and_are_listed(self):
        third = LAUNCHER / "third_party"
        imgui_h = (third / "imgui" / "imgui.h").read_text(encoding="utf-8")
        version = re.search(r'#define IMGUI_VERSION\s+"([^"]+)"', imgui_h).group(1)
        self.assertIn("MIT License", (third / "imgui" / "LICENSE.txt").read_text(encoding="utf-8"))
        for font_dir in ("inter", "space-grotesk"):
            licence = (third / "fonts" / font_dir / "OFL.txt").read_text(encoding="utf-8")
            self.assertIn("SIL OPEN FONT LICENSE Version 1.1", licence, font_dir)
            self.assertTrue(list((third / "fonts" / font_dir).glob("*.ttf")), font_dir)
        listed = (ROOT / "THIRD_PARTY.md").read_text(encoding="utf-8")
        notices = (ROOT / "THIRD_PARTY_NOTICES.md").read_text(encoding="utf-8")
        self.assertIn(f"Dear ImGui](https://github.com/ocornut/imgui) {version}", listed)  # the pinned tag is the one vendored
        self.assertRegex(listed, r"imgui/archive/refs/tags/v" + re.escape(version) + r"\.zip[^`]*`?,? downloaded[^`]*`[0-9a-f]{64}`")
        for name in ("Inter", "Space Grotesk"):
            self.assertIn(name, listed)
            self.assertIn(name, notices)

    def test_the_fonts_are_embedded_not_shipped_beside_the_exe(self):
        rc = (LAUNCHER / "src" / "destiny.rc").read_text(encoding="utf-8")
        for rel in re.findall(r'RCDATA\s+"([^"]+)"', rc):
            self.assertTrue((LAUNCHER / "src" / rel).is_file(), rel)
        self.assertEqual(len(re.findall(r"IDR_FONT_\w+\s+RCDATA", rc)), 4)
        self.assertRegex(rc, r"IDR_MARK_PNG\s+RCDATA")
        self.assertEqual(len(re.findall(r"RCDATA", rc)), 5)

    def test_the_readme_documents_every_knob_the_settings_write(self):
        written = set(re.findall(r'k\["(D1_[A-Z0-9_]+)"\]', (LAUNCHER / "src" / "session.cpp").read_text(encoding="utf-8")))
        self.assertGreater(len(written), 10)
        readme = (LAUNCHER / "README.md").read_text(encoding="utf-8")
        self.assertEqual([k for k in sorted(written) if k not in readme], [])
        for key in ("D1_LAUNCHER_WIDTH", "D1_LAUNCHER_HEIGHT", "D1_LAUNCHER_TOWER_NPCS"):
            self.assertIn(key, readme)

    def test_nothing_changes_the_system(self):
        # The contributor's launcher carried admin helpers and a hosts check; this one points at the lab's own setup.
        pattern = r"netsh|New-NetFirewall|drivers[\\/]+etc|Set-DnsClient|Add-Content[^\n]*hosts|requireAdministrator"
        banned = re.compile(r"RunAs|" + pattern, re.I)
        banned_in_wizard = re.compile(pattern, re.I)  # the wizard may use the runas verb (UAC), nothing else
        for p in SOURCES:
            if p.suffix == ".md":
                continue
            rule = banned_in_wizard if p.relative_to(LAUNCHER).as_posix() == "src/setup_wizard.cpp" else banned
            self.assertIsNone(rule.search(p.read_text(encoding="utf-8")), p.name)

    def test_the_bundled_powershell_is_looked_up_first_and_only_this_process_path_changes(self):
        text = (LAUNCHER / "src" / "win_util.h").read_text(encoding="utf-8")
        body = text[text.index("inline std::wstring findPwsh()"):]
        body = body[:body.index("\n}\n")]
        self.assertLess(body.index("useBundledPwsh()"), body.index("SearchPathW"), "the bundled copy comes before PATH")
        self.assertLess(body.index("SearchPathW"), body.index("PowerShell\\\\7"), "today's order is kept after it")
        bundled = text[text.index("inline std::wstring useBundledPwsh()"):text.index("inline std::wstring findPwsh()")]
        self.assertIn("static const std::wstring bundled", bundled, "applied once")
        self.assertIn("bundledPwshExe(", bundled)
        self.assertRegex(bundled, r"if \(exe\.empty\(\) \|\| !exists\(exe\)\) return std::wstring\(\);", "outside a release nothing changes")
        self.assertIn('SetEnvironmentVariableW(L"PATH"', bundled)
        self.assertIn("pathWithFirst(", bundled)
        # Nothing reaches the user's or the system's environment.
        for p in (LAUNCHER / "src").glob("*"):
            if p.suffix in {".cpp", ".h"}:
                src = p.read_text(encoding="utf-8")
                self.assertNotRegex(src, r"(?i)setx\b|HKEY_(CURRENT_USER|LOCAL_MACHINE)[^\n]*Environment|RegSetValue|WM_SETTINGCHANGE", p.name)
        header = (LAUNCHER / "include" / "d1l" / "pwsh_path.h").read_text(encoding="utf-8")
        self.assertIn(r"\\bin\\pwsh", header)

    def test_the_knobs_the_script_defaults_to_exist_in_the_profiles(self):
        # The orbit profile is full-game.env (which includes lab-base.env) plus optional PC-client knobs, each with a comment line above it.
        text = (LAUNCHER / "session-base.env").read_text(encoding="utf-8").splitlines()
        self.assertTrue(any(line.startswith("@include ../../ps4/profiles/full-game.env") for line in text))
        self.assertTrue((ROOT / "ps4" / "profiles" / "full-game.env").is_file())
        for i, line in enumerate(text):
            if re.match(r"^\??D1_[A-Z0-9_]+=", line):
                self.assertTrue(line.startswith("?"), f"{line}: a launcher knob must be optional (?)")
                self.assertTrue(text[i - 1].startswith("# "), f"{line}: needs a comment line above")


class SessionTracking(unittest.TestCase):
    """The launcher ends every process of its session, also the ones outside the job object (source-level checks)."""

    def setUp(self):
        self.main = (LAUNCHER / "src" / "destiny_main.cpp").read_text(encoding="utf-8")

    def test_stop_everything_ends_the_tracked_processes_by_handle_after_the_job(self):
        body = self.main[self.main.index("void stopEverything()"):]
        body = body[:body.index("\n}\n")]
        self.assertIn("trackSession();", body)  # grow before the job ends
        self.assertLess(body.index("TerminateJobObject"), body.index("stopOutsideJob();"))
        self.assertLess(body.index("stopOutsideJob();"), body.index("restoreFiles();"))  # files back only after everything is gone
        self.assertLess(body.index("app.tracker.reset();"), body.index("restoreFiles();"))

    def test_nothing_is_stopped_by_name(self):
        track = (LAUNCHER / "src" / "session_track.cpp").read_text(encoding="utf-8")
        self.assertNotIn("_wcsicmp", track)
        self.assertNotIn("taskkill", self.main.lower())
        self.assertIn("TerminateProcess(p->handle", track)

    def test_every_session_end_goes_through_stop_everything(self):
        # the game closing / a failed start (tick), WM_CLOSE (window close and Cancel), WM_ENDSESSION, the launch giveUp, exit
        self.assertGreaterEqual(self.main.count("stopEverything();"), 5)
        self.assertTrue((LAUNCHER / "tests" / "track_tests.cpp").is_file())


@unittest.skipUnless(PWSH, "pwsh is not installed: the session script is not parsed or run")
class SessionScript(unittest.TestCase):
    def test_it_parses(self):
        script = str(LAUNCHER / "Start-D1Session.ps1")
        cmd = ("$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile($env:D1_SCRIPT,[ref]$t,[ref]$e);"
               "if($e){$e|ForEach-Object{$_.Message};exit 1}")
        out = subprocess.run([PWSH, "-NoProfile", "-Command", cmd], capture_output=True, text=True,
                             env={**os.environ, "D1_SCRIPT": script})
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)

    def _dry(self, session, settings_text):
        env = dict(os.environ)
        with tempfile.TemporaryDirectory() as lab:
            env["D1_ROOT"] = lab
            settings = Path(lab) / "launcher.env"
            settings.write_text(settings_text, encoding="utf-8")
            out = subprocess.run(
                [PWSH, "-NoProfile", "-File", str(LAUNCHER / "Start-D1Session.ps1"), "-Session", session, "-Name", "t-" + session,
                 "-Settings", str(settings), "-DryRun"], capture_output=True, text=True, env=env, timeout=180)
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
            self.assertFalse(Path(lab, "d1preservation-main").exists(), "a dry run wrote into the lab folder")
            return out.stdout

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_mission1_dry_run_names_the_lab_scripts_and_starts_nothing(self):
        text = self._dry("mission1", "D1_FPS=120\nD1_PC_LAYOUT=\nD1_MOUSE_LOOK_SENS=0.7\nD1_LAUNCHER_WIDTH=2560\n")
        self.assertIn("d1-agr-run.ps1", text)
        self.assertIn("d1-agr-postgame-watch.ps1", text)
        self.assertIn("agr-steps-hand-played.txt", text)
        self.assertIn("D1_FPS                     120", text)
        self.assertIn("D1_PC_LAYOUT               (unset)", text)
        self.assertIn("D1_MOUSE_LOOK_SENS         0.7", text)
        self.assertNotIn("D1_LAUNCHER", text)  # launcher-only keys are not emulator knobs
        self.assertIn("-Name t-mission1", text)
        self.assertRegex(text, r"D1_AH_SENSOR_CACHE=[^,]+,D1_RSAT_NATIVE=1,")   # else the first start encodes for minutes

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_every_session_turns_the_discord_presence_on_with_its_state(self):
        for session, state in (("orbit", "In orbit"), ("tower", "The Tower"), ("mission1", "A Guardian Rises")):
            text = self._dry(session, "")
            self.assertRegex(text, r"D1_DISCORD\s+(?:=\s+)?1[ \t]*\r?\n", session)
            self.assertRegex(text, r"D1_DISCORD_STATE\s+(?:=\s+)?" + re.escape(state) + r"[ \t]*\r?\n", session)

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_an_empty_frame_rate_setting_is_skipped_so_the_profile_keeps_its_own(self):
        # "Default" in Settings means no D1_FPS line; an older save wrote an empty one, which must not unset the profile's value.
        for session in ("orbit", "mission1", "tower"):
            for settings in ("D1_FPS=\n", "", "D1_FPS = \r\n"):
                text = self._dry_raw(session, settings.encode())
                self.assertNotRegex(text, r"Settings: D1_FPS\b(?!_)", f"{session}: {settings!r} reached the generated profile")
                # The session profile's own default (lab-base.env D1_FPS=60, #467) may show; nothing else may.
                self.assertNotRegex(text, r"D1_FPS\s+(=\s+)?(?!60\b)\d", f"{session}: {settings!r} set a frame rate")

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_a_frame_rate_of_zero_is_passed_as_uncapped(self):
        for session in ("orbit", "mission1", "tower"):
            text = self._dry_raw(session, b"D1_FPS=0\n")
            self.assertRegex(text, r"D1_FPS\s+(=\s+)?0\b", session)   # the table's layout differs for mission1
            if session != "mission1":
                self.assertRegex(text, r"Settings: D1_FPS\b(?!_)", session)

    def test_the_settings_window_writes_no_line_for_the_default_frame_rate(self):
        src = (LAUNCHER / "src" / "destiny_settings.cpp").read_text(encoding="utf-8")
        self.assertRegex(src, r'if \(v\.fps < 0\) knobs\.erase\("D1_FPS"\)')

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_the_settings_file_wins_over_the_discord_defaults(self):
        for session in ("orbit", "mission1"):
            text = self._dry(session, "D1_DISCORD=0\nD1_DISCORD_STATE=Custom\n")
            self.assertRegex(text, r"D1_DISCORD\s+(?:=\s+)?0[ \t]*\r?\n", session)
            self.assertRegex(text, r"D1_DISCORD_STATE\s+(?:=\s+)?Custom[ \t]*\r?\n", session)
            self.assertNotRegex(text, r"D1_DISCORD\s+(?:=\s+)?1[ \t]*\r?\n", session)

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_the_discord_status_file_override_reaches_servers_and_emulator(self):
        with tempfile.TemporaryDirectory() as tmp:
            status = Path(tmp) / "custom status.json"
            for session in ("orbit", "mission1", "tower"):
                text = self._dry(session, f"D1_DISCORD_STATUS_FILE={status}\n")
                self.assertGreaterEqual(text.count(str(status)), 2, session)

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_the_default_discord_status_file_is_an_output_the_readiness_check_does_not_demand(self):
        # An absolute default in a per-play staging folder (not made yet) made the check say
        # "MISSING D1_DISCORD_STATUS_FILE ... NOT READY" and refuse every orbit start on This PC.
        for session in ("orbit", "tower", "mission1"):
            text = self._dry(session, "")
            self.assertNotRegex(text, r"(?i)missing\s+D1_DISCORD_STATUS_FILE", session)

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_tower_dry_run_is_the_start_phase_route(self):
        text = self._dry("tower", "D1_FPS=120\nD1_LAUNCHER_WIDTH=2560\n")
        for expected in ("d1-full-game.ps1", "D1_AH_SCRIPTS_START_PHASE=164:6", "activities-start-phase-6.txt", "regions=5:104,6:105",
                         "D1_AH_SCRIPTS_LIST_RETRY=0", "D1_AH_SCRIPTS_START_DELAY=5", "profile-tutorial-t.bin"):
            self.assertIn(expected, text)
        self.assertNotIn("d1-agr-postgame-watch.ps1", text)
        self.assertNotIn("D1_LAUNCHER", text)
        self.assertRegex(text, r"D1_FPS\s+=\s+120")  # the setting reached the emulator section, as an optional knob
        self.assertNotIn("d1-tower-npcs.py", text)  # characters are off unless the setting is on
        self.assertNotIn("D1_AH_SENSOR_AUTHORITY=3,1,0", text)

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_tower_characters_variant_stages_the_list_and_swaps_the_world_table(self):
        text = self._dry("tower", "D1_LAUNCHER_TOWER_NPCS=1\n")
        self.assertIn("d1-tower-npcs.py", text)
        self.assertIn("world-table-cine-live.txt", text)
        self.assertIn("D1_AH_SENSOR_AUTHORITY=3,1,0", text)
        self.assertIn("sensor-clients-city_tower_all-areas.txt", text)
        if not (ROOT / "tools" / "ps4_setup" / "d1-tower-npcs.py").is_file():
            self.assertIn("MISSING tools/ps4_setup/d1-tower-npcs.py", text)  # said clearly when the tool is not in the checkout

    def test_the_tower_rows_the_variant_swaps_exist_twice(self):
        table = (ROOT / "ps4" / "fixtures" / "56578" / "mission" / "world-table-cine-live.txt").read_text(encoding="utf-8")
        self.assertEqual(table.count("sensor-clients-city_tower_default1-squads.txt"), 2)

    def test_the_start_phase_table_has_the_row_the_tower_session_extends(self):
        table = (ROOT / "ps4" / "fixtures" / "56578" / "scripts" / "activities.txt").read_text(encoding="utf-8")
        rows = [l for l in table.splitlines() if l.startswith("164 act_cosmo_m0_highway ") and "start=113" in l]
        self.assertTrue(rows and all("regions=" not in l for l in rows))

    def _dry_raw(self, session, settings_bytes, lab_name="lab"):
        env = dict(os.environ)
        with tempfile.TemporaryDirectory() as tmp:
            lab = Path(tmp) / lab_name
            lab.mkdir()
            env["D1_ROOT"] = str(lab)
            settings = Path(tmp) / "launcher.env"
            settings.write_bytes(settings_bytes)
            out = subprocess.run(
                [PWSH, "-NoProfile", "-File", str(LAUNCHER / "Start-D1Session.ps1"), "-Session", session, "-Name", "t-" + session,
                 "-Settings", str(settings), "-DryRun"], capture_output=True, text=True, env=env, timeout=180)
            self.assertEqual(out.returncode, 0, out.stdout + out.stderr)
            self.assertFalse((LAUNCHER / ".generated" / ("settings-t-" + session + ".env")).exists(), "the generated profile was left behind")
            return out.stdout + out.stderr

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_settings_file_is_read_tolerantly(self):
        raw = (b"\xef\xbb\xbf  D1_FPS \t=  60  \r\nD1_FPS_FLOOR = 5\r\nD1_LAUNCHER_WIDTH=100000\r\nnot a knob\r\n"
               b"D1_MOUSE_LOOK_SENS=0\r\nD1_MOUSE_ADS_SENS = 0.7 \r\n")
        text = self._dry_raw("mission1", raw)
        self.assertRegex(text, r"D1_FPS\s+60")                      # the BOM and the blanks were handled
        self.assertRegex(text, r"D1_MOUSE_ADS_SENS\s+0\.7")
        self.assertNotRegex(text, r"D1_FPS_FLOOR\s+5")              # out of range: ignored
        self.assertNotRegex(text, r"D1_MOUSE_LOOK_SENS\s+0\b")
        for warning in ("line 2: D1_FPS_FLOOR", "line 3: D1_LAUNCHER_WIDTH", "line 4: ignored", "line 5: D1_MOUSE_LOOK_SENS"):
            self.assertIn(warning, text)

    @unittest.skipUnless(os.name == "nt", "the lab scripts' dry runs are Windows paths")
    def test_a_lab_path_with_blanks_gets_through_every_session(self):
        for session in ("orbit", "tower", "mission1"):
            text = self._dry_raw(session, b"D1_FPS=120\r\n", lab_name="my lab folder")
            # mission1 hands d1-agr-run.ps1 the 8.3 short names (it passes paths on unquoted); the others keep the folder name
            self.assertIn("MYLABF~1" if session == "mission1" else "my lab folder", text)
            if session != "mission1":
                # the generated profile includes the session profile by a relative name (the lab's @include takes no blanks)
                self.assertIn("@include ../session-" + ("tower" if session == "tower" else "base") + ".env", text)
                self.assertRegex(text, r"D1_FPS\s+=\s+120")           # d1-full-game.ps1 read the generated profile


if __name__ == "__main__":
    unittest.main()
