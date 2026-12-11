// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the launcher's portable core (no game files, no Windows calls). Run: build.ps1 -Test
#include <cstdio>
#include <cstdlib>
#include <string>

#include "d1l/bindings.h"
#include "d1l/json.h"
#include "d1l/pwsh_path.h"
#include "d1l/session.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)
}  // namespace

int main() {
    using namespace d1l;

    // quoteArg follows CommandLineToArgvW.
    EXPECT(quoteArg("plain") == "plain");
    EXPECT(quoteArg("a b") == "\"a b\"");
    EXPECT(quoteArg("") == "\"\"");
    EXPECT(quoteArg("say \"hi\"") == "\"say \\\"hi\\\"\"");
    EXPECT(quoteArg("dir with space\\") == "\"dir with space\\\\\"");

    // lastLines drops blank lines and terminal colour codes.
    EXPECT(lastLines("a\n\n\x1b[31mred\x1b[0m\r\nb\n", 2) == "red\nb");
    EXPECT(lastLines("", 3).empty());

    // The run folder named in the start log, and the could-not-start text with a refusal first.
    EXPECT(runFolderFromLog("x\n2026-12-03T10:00:00Z run folder: C:\\runs\\a b\\play-1 (manifest.json, boot\\)\r\ny\n") == "C:\\runs\\a b\\play-1");
    EXPECT(runFolderFromLog("run folder: one (manifest.json)\nrun folder: two\n") == "two");
    EXPECT(runFolderFromLog("nothing here\n").empty());
    EXPECT(awaitingBootReport(true, false, 0));
    EXPECT(awaitingBootReport(false, true, 29999));
    EXPECT(!awaitingBootReport(false, false, 500));
    EXPECT(!awaitingBootReport(true, true, 30000));
    // anchored at the line's start (after the lab script's ISO timestamp): the key in the middle of a line is not a run folder
    EXPECT(runFolderFromLog("2026-12-03T10:00:00.1234567Z run folder: C:\\r\\one (manifest.json)\n") == "C:\\r\\one");
    EXPECT(runFolderFromLog("log: run folder: C:\\evil\nsee run folder: D:\\evil2\n").empty());
    EXPECT(runFolderFromLog("  run folder: C:\\r\\two (manifest.json)\nthe run folder: C:\\evil\n") == "C:\\r\\two");
    EXPECT(runFolderFromLog("2026-12-03T10:00:00Z nothing run folder: C:\\evil\n").empty());
    // The mission1 start says its folder at once, then the contained boot's own folder; the last line wins. A path with " (x86)" in it
    // is kept whole: only " (manifest.json" ends the folder.
    {
        const std::string m1 =
            "run folder: C:\\stage\\play-1 (manifest.json is not written here; launcher.log of this start)\r\n"
            "activity host ready\r\n"
            "run folder: C:\\stage\\contained-boot\\20261207-010203-play-1 (manifest.json is not copied; the servers' logs)\r\n";
        EXPECT(runFolderFromLog(m1) == "C:\\stage\\contained-boot\\20261207-010203-play-1");
        EXPECT(runFolderFromLog(m1.substr(0, m1.find("activity"))) == "C:\\stage\\play-1");
        EXPECT(runFolderFromLog("run folder: C:\\Program Files (x86)\\d1\\run (manifest.json is not written here)\n") == "C:\\Program Files (x86)\\d1\\run");
    }

    // Rotation and the report's choice of log: the current start log wins; when it names no folder (or a gone one) the previous log's
    // is used and the report says so. A log is kept as the previous one only when it names a run folder.
    {
        const auto all = [](const std::string&) { return true; };
        const auto only = [](const std::string& keep) { return [keep](const std::string& f) { return f == keep; }; };
        const std::string cur = "run folder: C:\\r\\now (manifest.json)\n", prev = "run folder: C:\\r\\before (manifest.json)\n";
        EXPECT(chooseRunFolder(cur, prev, all).folder == "C:\\r\\now" && !chooseRunFolder(cur, prev, all).fromPrevious);
        EXPECT(chooseRunFolder("launch failed early\n", prev, all).folder == "C:\\r\\before");
        EXPECT(chooseRunFolder("launch failed early\n", prev, all).fromPrevious);
        EXPECT(chooseRunFolder("", prev, all).fromPrevious);
        EXPECT(chooseRunFolder(cur, prev, only("C:\\r\\before")).folder == "C:\\r\\before");  // the current one is gone
        EXPECT(chooseRunFolder(cur, prev, only("C:\\r\\before")).fromPrevious);
        EXPECT(chooseRunFolder("nothing\n", "nothing either\n", all).folder.empty());
        EXPECT(chooseRunFolder(cur, "", only("C:\\elsewhere")).folder.empty());
        // A Play that fails preflight leaves the last start log alone. A caller requiring a
        // folder created during this Play rejects both the stale current log and any fallback.
        EXPECT(chooseRunFolder(cur, "", only("C:\\r\\new-attempt")).folder.empty());
        EXPECT(runFolderNote(true).find("previous start log") != std::string::npos);
        EXPECT(runFolderNote(false).find("previous") == std::string::npos);
        EXPECT(keepAsPreviousLog(cur));
        EXPECT(!keepAsPreviousLog("launch\nThe start was refused\n"));  // a start that got nowhere does not push the last run out
        EXPECT(!keepAsPreviousLog(""));
        // Where a hosted run's session id is: beside the logs (mission1's boot folder) or in boot\ (orbit and tower).
        const std::vector<std::string>& rs = relaySessionFiles();
        EXPECT(rs.size() == 2 && rs[0] == "relay-session.txt" && rs[1] == "boot/relay-session.txt");
        // The relay session of the current run is the report's; one found through the previous log is only a note.
        EXPECT(chooseRelaySession(false, "s-1").meta == "s-1" && chooseRelaySession(false, "s-1").note.empty());
        EXPECT(chooseRelaySession(true, "s-1").meta.empty());
        EXPECT(chooseRelaySession(true, "s-1").note.find("previous run") != std::string::npos &&
               chooseRelaySession(true, "s-1").note.find("s-1") != std::string::npos);
        EXPECT(chooseRelaySession(true, "").meta.empty() && chooseRelaySession(true, "").note.empty());
        EXPECT(chooseRelaySession(false, "").meta.empty() && chooseRelaySession(false, "").note.empty());
        // Good run A, a start B that fails at once, then start C: the log of A is still the previous one.
        std::string prevLog, log = "launch\nrun folder: C:\\r\\a (manifest.json)\n";  // start A
        for (const char* next : {"launch\nREFUSED: x\n", "launch\n"}) {                // B, then C begins
            if (keepAsPreviousLog(log)) prevLog = log;
            log = next;
        }
        EXPECT(runFolderFromLog(prevLog) == "C:\\r\\a");
    }
    // Which shadPS4 is the session's: in the job; or outside it with this emulator's own path and a later start. Never by name alone.
    {
        const std::wstring exe = L"D:\\Emu\\shadPS4.exe";
        EXPECT(isSessionEmulator(true, L"", L"", 0, 500));                                   // in the job: yes, whatever else
        EXPECT(isSessionEmulator(false, L"D:\\Emu\\shadPS4.exe", exe, 600, 500));            // outside, same path, started later
        EXPECT(isSessionEmulator(false, L"d:/emu/SHADPS4.EXE", exe, 600, 500));              // slash style and case do not matter
        EXPECT(!isSessionEmulator(false, L"E:\\Other\\shadPS4.exe", exe, 600, 500));         // another shadPS4: wrong path
        EXPECT(!isSessionEmulator(false, L"D:\\Emu\\shadPS4.exe", exe, 400, 500));           // older than the session
        EXPECT(!isSessionEmulator(false, L"D:\\Emu\\shadPS4.exe", exe, 500, 500));           // not later
        EXPECT(!isSessionEmulator(false, L"", exe, 600, 500));                               // path unknown
        EXPECT(!isSessionEmulator(false, L"D:\\Emu\\shadPS4.exe", L"", 600, 500));           // no configured emulator
        EXPECT(!isSessionEmulator(false, L"D:\\Emu\\shadPS4.exe", exe, 0, 500));             // start time unknown
        EXPECT(!isSessionEmulator(false, L"D:\\Emu\\shadPS4.exe.bak", exe, 600, 500));
    }
    {
        const std::string t = startFailureText("Refusing launch: network\r\n", "ignored", "started: x", "L.log", true);
        EXPECT(t.rfind("The start was refused:\n\nRefusing launch: network", 0) == 0);
        EXPECT(t.find("The Setup window opens next") != std::string::npos && t.find("The Setup window opens next") < t.find("The game did not start."));
        EXPECT(t.find("ignored") == std::string::npos && t.find("started: x") != std::string::npos && t.find("Full log: L.log") != std::string::npos);
        const std::string lab = startFailureText("", "\x1b[31mboot died\x1b[0m\n", "tail", "L.log", false);
        EXPECT(lab.rfind("The start was refused:\n\nboot died", 0) == 0 && lab.find("Setup") == std::string::npos);
        EXPECT(startFailureText("", "", "tail", "L.log", true) == "The game did not start.\n\ntail\n\nFull log: L.log");
    }

    // The session commands: every session, the script's own -Session values, dry run and settings.
    const Command orbit = sessionCommand(Session::Orbit, "pwsh.exe", "repo/Start-D1Session.ps1", "play-1", "", false);
    EXPECT(orbit.line() == "pwsh.exe -NoProfile -ExecutionPolicy Bypass -File repo/Start-D1Session.ps1 -Session orbit -Name play-1");
    const Command tower = sessionCommand(Session::Tower, "pwsh.exe", "s.ps1", "n", "my dir/launcher.env", true);
    EXPECT(tower.line() == "pwsh.exe -NoProfile -ExecutionPolicy Bypass -File s.ps1 -Session tower -Name n -Settings \"my dir/launcher.env\" -DryRun");
    EXPECT(std::string(sessionId(Session::Mission1)) == "mission1");
    EXPECT(runName(2026, 12, 3, 4, 5, 6) == "play-20261203-040506");

    // The settings file.
    const auto knobs = parseKnobs("# c\nD1_FPS=120\n\nD1_PC_LAYOUT=\nnot a knob\nD1_X = 2 \nlower_case=1\n");
    EXPECT(knobs.size() == 3);
    EXPECT(knobs.at("D1_FPS") == "120" && knobs.at("D1_PC_LAYOUT").empty() && knobs.at("D1_X") == "2");
    EXPECT(parseKnobs(writeKnobs(knobs)) == knobs);
    EXPECT(parseKnobs("D1_LAST=1").at("D1_LAST") == "1");  // no trailing newline
    // Keys the session scripts read but the Settings window does not edit (hosted servers) survive a save.
    const auto hosted = parseKnobs("D1_SERVERS=hosted\nD1_RELAY_URL=wss://relay.example/ws\n");
    EXPECT(hosted.size() == 2 && parseKnobs(writeKnobs(hosted)) == hosted);

    // The settings file is read tolerantly: a BOM, blanks around key and value, bad lines and out-of-range numbers.
    {
        std::vector<std::string> warnings;
        const auto t = parseKnobs("\xEF\xBB\xBF  D1_FPS \t=  60  \r\nD1_FPS_FLOOR = 5\r\nD1_LAUNCHER_WIDTH=100000\r\nD1_LAUNCHER_HEIGHT=1440\r\n"
                                  "garbage\r\nD1_MOUSE_LOOK_SENS=0\r\nD1_MOUSE_ADS_SENS=0.7\r\nD1_FULLSCREEN=sideways\r\nD1_FPS_FAST_GUARD=3\r\n",
                                  &warnings);
        EXPECT(t.at("D1_FPS") == "60" && t.at("D1_LAUNCHER_HEIGHT") == "1440" && t.at("D1_MOUSE_ADS_SENS") == "0.7");
        EXPECT(!t.count("D1_FPS_FLOOR") && !t.count("D1_LAUNCHER_WIDTH") && !t.count("D1_MOUSE_LOOK_SENS") && !t.count("D1_FULLSCREEN") &&
               !t.count("D1_FPS_FAST_GUARD"));
        EXPECT(warnings.size() == 6);  // five out-of-range or invalid values and the garbage line
        EXPECT(knobProblem("D1_FPS", "0").empty() && knobProblem("D1_FPS", "9") != "" && knobProblem("D1_FPS", "1001") != "" &&
               knobProblem("D1_FPS", "abc") != "");
        EXPECT(knobProblem("D1_LAUNCHER_WIDTH", "640").empty() && knobProblem("D1_LAUNCHER_WIDTH", "7680").empty() &&
               !knobProblem("D1_LAUNCHER_WIDTH", "639").empty() && !knobProblem("D1_LAUNCHER_HEIGHT", "4321").empty() &&
               knobProblem("D1_LAUNCHER_HEIGHT", "360").empty());
        // Out-of-range sizes in a map handed straight to settingsFromKnobs fall back to the default size.
        const auto bad = settingsFromKnobs({{"D1_LAUNCHER_WIDTH", "99999"}, {"D1_LAUNCHER_HEIGHT", "10"}});
        EXPECT(bad.width == 1920 && bad.height == 1080);
    }

    // Settings to knobs and back.
    LauncherSettings s;
    s.fps = 144;
    s.guard = 2;
    s.floorFps = 24;
    s.fullscreen = "borderless";
    s.width = 2560;
    s.height = 1440;
    s.showFps = true;
    s.lookSens = "0.8";
    const auto k = settingsToKnobs(s);
    EXPECT(k.at("D1_FPS") == "144" && k.at("D1_FPS_FAST_GUARD") == "2" && k.at("D1_FPS_FLOOR") == "24");
    EXPECT(k.at("D1_FULLSCREEN") == "borderless" && k.at("D1_OVERLAY") == "1" && k.at("D1_VIDEO") == "1");
    EXPECT(k.at("D1_PC_LAYOUT") == "1" && k.at("D1_MOUSE_LOOK") == "1" && k.at("D1_MOUSE_LOOK_SENS") == "0.8");
    EXPECT(k.at("D1_KBM_PROMPTS").empty() && k.at("D1_MOUSE_INVERT_Y").empty() && k.at("D1_TELEPORT").empty());
    const LauncherSettings back = settingsFromKnobs(k);
    EXPECT(back.fps == 144 && back.guard == 2 && back.floorFps == 24 && back.fullscreen == "borderless" && back.showFps);
    EXPECT(back.pcLayout && !back.kbmPrompts && !back.teleport && back.lookSens == "0.8");
    LauncherSettings tp;
    tp.teleport = true;
    EXPECT(settingsToKnobs(tp).at("D1_TELEPORT") == "1" && settingsFromKnobs(settingsToKnobs(tp)).teleport);
    // "Frame rate above 30" (the 60 Hz clock patch): off by default, saved as the launcher-only key, read back.
    EXPECT(!settingsFromKnobs({}).fps60 && settingsToKnobs(LauncherSettings{}).at("D1_LAUNCHER_FPS60").empty());
    LauncherSettings f60;
    f60.fps60 = true;
    EXPECT(settingsToKnobs(f60).at("D1_LAUNCHER_FPS60") == "1" && settingsFromKnobs(settingsToKnobs(f60)).fps60);
    // "Start the item manager with the launcher": off by default, the launcher-only key, read back.
    EXPECT(!settingsFromKnobs({}).startItems && settingsToKnobs(LauncherSettings{}).at("D1_LAUNCHER_START_ITEMS").empty());
    LauncherSettings si;
    si.startItems = true;
    EXPECT(settingsToKnobs(si).at("D1_LAUNCHER_START_ITEMS") == "1" && settingsFromKnobs(settingsToKnobs(si)).startItems);
    EXPECT(!settingsFromKnobs({{"D1_LAUNCHER_START_ITEMS", "0"}}).startItems);
    // "Automatic reports" and "Show what I'm playing in Discord": on by default (empty value), "0" when off, read back; an older D1_DISCORD=0 reads as off.
    EXPECT(settingsFromKnobs({}).autoReports && settingsFromKnobs({}).discord);
    EXPECT(settingsToKnobs(LauncherSettings{}).at("D1_LAUNCHER_AUTO_REPORTS").empty() && settingsToKnobs(LauncherSettings{}).at("D1_LAUNCHER_DISCORD").empty());
    LauncherSettings quiet;
    quiet.autoReports = false;
    quiet.discord = false;
    EXPECT(settingsToKnobs(quiet).at("D1_LAUNCHER_AUTO_REPORTS") == "0" && settingsToKnobs(quiet).at("D1_LAUNCHER_DISCORD") == "0");
    EXPECT(!settingsFromKnobs(settingsToKnobs(quiet)).autoReports && !settingsFromKnobs(settingsToKnobs(quiet)).discord);
    EXPECT(settingsFromKnobs(settingsToKnobs(LauncherSettings{})).autoReports && settingsFromKnobs(settingsToKnobs(LauncherSettings{})).discord);
    EXPECT(!settingsFromKnobs({{"D1_DISCORD", "0"}}).discord && settingsFromKnobs({{"D1_DISCORD", "1"}}).discord);
    // Defaults: the video controls on at 1920x1080 too, the title's rate, no guard, and the layout on.
    const auto d = settingsToKnobs(LauncherSettings{});
    EXPECT(d.at("D1_VIDEO") == "1" && d.at("D1_FPS").empty() && d.at("D1_FPS_FAST_GUARD").empty());
    EXPECT(settingsFromKnobs({}).pcLayout && settingsFromKnobs({}).fps == -1);
    // Layout off unsets everything it brings, and uncapped is 0 (not unset).
    LauncherSettings off;
    off.pcLayout = false;
    off.kbmPrompts = true;
    off.fps = 0;
    const auto o = settingsToKnobs(off);
    EXPECT(o.at("D1_PC_LAYOUT").empty() && o.at("D1_MOUSE_CURSOR").empty() && o.at("D1_KBM_PROMPTS").empty() && o.at("D1_FPS") == "0");
    EXPECT(!settingsFromKnobs(o).pcLayout && settingsFromKnobs(o).fps == 0);
    EXPECT(validSensitivity("") && validSensitivity("0.6") && !validSensitivity("0") && !validSensitivity("x") && !validSensitivity("101"));

    // Key bindings: defaults round trip, a changed key is kept and takes its place in the file.
    auto keys = parseBindings("");
    EXPECT(keys.at("jump") == "space" && keys.at("sprint") == "lshift");
    EXPECT(parseBindings(writeBindingsIni(keys)) == keys);
    keys["jump"] = "x";
    const std::string ini = writeBindingsIni(keys);
    EXPECT(parseBindings(ini) == keys);
    EXPECT(ini.find("cross = x    # d1l:jump") != std::string::npos);
    EXPECT(ini.find("cross = enter") != std::string::npos);  // the fixed extras stay
    EXPECT(ini.find("l1 = f    # d1l:super") != std::string::npos && ini.find("r1 = f    # d1l:super") != std::string::npos);
    // The fork's own default layout is untagged, so it reads back as the defaults.
    EXPECT(parseBindings("cross = space            # jump\nl3 = lshift\n") == parseBindings(""));
    EXPECT(writePromptLabelsIni(keys).find("E002=R") != std::string::npos);
    // Reserved keys: Esc, function keys, Delete, keypad + and - cannot be bound.
    EXPECT(keyNameFromVirtualKey('Q', false) == "q" && keyNameFromVirtualKey(0x20, false) == "space");
    EXPECT(keyNameFromVirtualKey(0x1B, false).empty() && keyNameFromVirtualKey(0x73, false).empty());
    EXPECT(keyNameFromVirtualKey(0x2E, false).empty() && keyNameFromVirtualKey(0x6B, false).empty());
    EXPECT(keyLabel("lshift") == "Left Shift" && keyLabel("q") == "Q");

    // JSON: a config.json read, edited and written back keeps its other members and number text.
    Json cfg;
    std::string err;
    EXPECT(Json::parse("{\"GPU\":{\"window_width\":1920,\"x\":1.50},\"D1Video\":{\"fps\":60}}", cfg, err));
    cfg["D1Video"]["width"] = Json::number(2560);
    const std::string dumped = cfg.dump();
    Json again;
    EXPECT(Json::parse(dumped, again, err));
    EXPECT(again.find("GPU") && again.find("GPU")->find("x") && dumped.find("1.50") != std::string::npos);
    EXPECT(again.find("D1Video")->find("fps")->asInt() == 60 && again.find("D1Video")->find("width")->asInt() == 2560);
    EXPECT(!Json::parse("{\"a\":", again, err) && !err.empty());

    // The remembered last session: round trip, noise around it, unknown or missing values mean no choice.
    {
        Session ls = Session::Orbit;
        for (const Session x : {Session::Orbit, Session::Mission1, Session::Tower}) {
            ls = x == Session::Orbit ? Session::Tower : Session::Orbit;
            EXPECT(parseLastSession(formatLastSession(x), ls) && ls == x);
        }
        ls = Session::Orbit;
        EXPECT(parseLastSession("\xEF\xBB\xBF# note\r\nlast_session=mission1\r\n", ls) && ls == Session::Mission1);
        ls = Session::Tower;
        EXPECT(!parseLastSession("", ls) && !parseLastSession("last_session=nowhere\n", ls) && !parseLastSession("last_session=\n", ls) && ls == Session::Tower);
        EXPECT(!parseLastSession("x last_session=orbit\n", ls));
    }

    // The session's processes: children of a known process, never earlier than it or than the session, never the launcher.
    {
        const auto has = [](const std::vector<TrackedProc>& v, unsigned long id) {
            for (const TrackedProc& p : v) if (p.id == id) return true;
            return false;
        };
        // an exited parent (not in the snapshot) still claims its child; grandchildren join in one call
        std::vector<TrackedProc> known = {{100, 1000}};
        auto added = growSessionProcesses(known, {{300, 200, 1300}, {200, 100, 1200}}, 9, 900);
        EXPECT(added.size() == 2 && has(known, 200) && has(known, 300));
        // a reused parent id: a child older than the known parent is not its child; a newer one is (the id is held, so it is real)
        known = {{100, 1000}};
        added = growSessionProcesses(known, {{201, 100, 999}, {202, 100, 1001}}, 9, 900);
        EXPECT(added.size() == 1 && has(known, 202) && !has(known, 201));
        // a child created before the session started is not the session's
        known = {{100, 1000}};
        EXPECT(growSessionProcesses(known, {{210, 100, 1005}}, 9, 1100).empty());
        // an unrelated process whose parent id is coincidentally another unknown id
        known = {{100, 1000}};
        EXPECT(growSessionProcesses(known, {{220, 555, 1500}, {221, 220, 1600}}, 9, 900).empty() && known.size() == 1);
        // the launcher, id 0 and 4, and a process that is its own parent are never added
        known = {{100, 1000}};
        EXPECT(growSessionProcesses(known, {{9, 100, 1500}, {0, 100, 1500}, {4, 100, 1500}, {230, 230, 1500}, {231, 9, 1600}}, 9, 900).empty());
        // a cycle of unknown processes stays out; a known entry is not added twice
        known = {{100, 1000}};
        EXPECT(growSessionProcesses(known, {{240, 241, 1500}, {241, 240, 1500}}, 9, 900).empty());
        EXPECT(growSessionProcesses(known, {{100, 7, 1000}}, 9, 900).empty() && known.size() == 1);
        // a cycle that touches the session ends: both join once
        added = growSessionProcesses(known, {{250, 100, 1500}, {100, 250, 1000}, {251, 250, 1500}}, 9, 900);
        EXPECT(added.size() == 2 && known.size() == 3);
        // the same id with another creation time is another process: it is judged on its own parent
        known = {{100, 1000}, {300, 1200}};
        EXPECT(growSessionProcesses(known, {{300, 777, 1900}}, 9, 900).empty());
    }

    // The release's own PowerShell: <exe folder>\bin\pwsh\pwsh.exe, and its folder goes first on PATH exactly once.
    {
        EXPECT(bundledPwshExe(L"C:\\Games\\D1") == L"C:\\Games\\D1\\bin\\pwsh\\pwsh.exe");
        EXPECT(bundledPwshExe(L"C:\\Games\\D1\\") == L"C:\\Games\\D1\\bin\\pwsh\\pwsh.exe");
        EXPECT(bundledPwshDir(L"C:\\Games\\D1") == L"C:\\Games\\D1\\bin\\pwsh");
        EXPECT(bundledPwshExe(L"").empty());
        const std::wstring dir = L"C:\\Games\\D1\\bin\\pwsh";
        EXPECT(pathWithFirst(L"C:\\Windows;C:\\Tools", dir) == dir + L";C:\\Windows;C:\\Tools");
        EXPECT(pathWithFirst(L"", dir) == dir);
        EXPECT(pathWithFirst(dir, dir) == dir);
        const std::wstring once = pathWithFirst(L"C:\\Windows", dir);
        EXPECT(pathWithFirst(once, dir) == once);                                            // idempotent
        EXPECT(pathWithFirst(L"C:\\Windows;" + dir, dir) == dir + L";C:\\Windows;" + dir);   // elsewhere in PATH: still goes first
        EXPECT(pathWithFirst(dir + L"2;C:\\x", dir) == dir + L";" + dir + L"2;C:\\x");       // a longer folder name is not a match
        EXPECT(pathWithFirst(L"C:\\Windows", L"") == L"C:\\Windows");
    }

    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("launcher_tests: all passed");
    return 0;
}
