// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the bug report core (d1l/report.h): the redaction of user paths, the exclusion list, the report text and the
// zip. Synthetic text only. Run: build.ps1 -Test. `report_tests --write-zip <file>` also writes a sample zip, which
// tests/test_bug_report.py reads back with Python's zipfile.
#include <cstdio>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <string>

#include "d1l/report.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)
bool has(const std::string& s, const char* part) { return s.find(part) != std::string::npos; }

std::vector<d1l::ReportFile> sampleFiles() {
    std::vector<d1l::ReportFile> v;
    v.push_back({"report.txt", "hello report\n"});
    v.push_back({"run\\boot\\d1-responder.err", "error line\n"});
    v.push_back({"launcher/destiny-launcher.log", std::string("a\0b", 3) + "\n"});
    return v;
}
}  // namespace

int main(int argc, char** argv) {
    using namespace d1l;

    // --- redaction: the home folder, other users' folders, slash styles, case, doubled backslashes.
    {
        const std::string profile = "C:\\Us" "ers\\Jane Doe";
        EXPECT(redactUserPaths("opened C:\\Us" "ers\\Jane Doe\\AppData\\Local\\x.log ok", profile) == "opened %USERPROFILE%\\AppData\\Local\\x.log ok");
        EXPECT(redactUserPaths("c:/us" "ers/jane doe/Desktop/r.zip", profile) == "%USERPROFILE%/Desktop/r.zip");
        EXPECT(redactUserPaths("{\"p\":\"C:\\\\Us" "ers\\\\Jane Doe\\\\d\"}", profile) == "{\"p\":\"%USERPROFILE%\\\\d\"}");
        // another user, a short name, another drive's \Users: replaced without being told
        EXPECT(redactUserPaths("D:\\Us" "ers\\bob\\x and C:\\Us" "ers\\JANEDO~1\\y", profile) == "%USERPROFILE%\\x and %USERPROFILE%\\y");
        // a home folder outside \Users, and a longer name that only starts like it
        EXPECT(redactUserPaths("E:\\people\\jane\\a", "E:\\people\\jane") == "%USERPROFILE%\\a");
        EXPECT(redactUserPaths("E:\\people\\jane2\\a", "E:\\people\\jane") == "E:\\people\\jane2\\a");
        // a trailing slash on the profile; drive letters and other paths stay
        EXPECT(redactUserPaths("F:\\dumps\\CUSA00219 and D:\\D1Reimagined\\run", "C:\\Us" "ers\\Jane Doe\\") == "F:\\dumps\\CUSA00219 and D:\\D1Reimagined\\run");
        EXPECT(redactUserPaths("", profile).empty());
        EXPECT(redactUserPaths("no paths here", "") == "no paths here");
        const std::string out = redactUserPaths("a C:\\Us" "ers\\Jane Doe\\one b C:\\Us" "ers\\Jane Doe\\two", profile);
        EXPECT(!has(out, "Jane") && !has(out, "Us" "ers"));
    }

    // --- the wider redaction: other folders, the bare names, other encodings.
    {
        const auto usr = [](const char* drive, const char* name) { return std::string(drive) + ":\\Us" + "ers\\" + name; };
        Redaction r;
        r.paths = {{usr("C", "Jane Doe"), "%USERPROFILE%"},
                   {"C:\\Us" "ers\\Jane Doe\\AppData\\Local", "%LOCALAPPDATA%"},
                   {"D:\\Apps\\Local", "%LOCALAPPDATA%"},            // LOCALAPPDATA on another drive
                   {"D:\\OneDrive", "%ONEDRIVE%"},                  // a OneDrive away from the profile
                   {"D:\\OneDrive\\Desktop", "%DESKTOP%"},           // its redirected Desktop: the longer folder wins
                   {"\\\\fileserver\\homes\\jdoe", "%HOMESHARE%"}};  // a UNC home
        r.names = {{"Jane Doe", "%USERNAME%"}, {"DESKTOP-ABC1", "%COMPUTERNAME%"}, {"ab", "%SHORT%"}};
        EXPECT(redactUserPaths("D:\\OneDrive\\Desktop\\run\\x.log", r) == "%DESKTOP%\\run\\x.log");
        EXPECT(redactUserPaths("D:\\OneDrive\\Documents\\a", r) == "%ONEDRIVE%\\Documents\\a");
        EXPECT(redactUserPaths("\\\\fileserver\\homes\\jdoe\\Desktop\\z", r) == "%HOMESHARE%\\Desktop\\z");
        EXPECT(redactUserPaths("D:\\Apps\\Local\\Temp\\d1reimagined", r) == "%LOCALAPPDATA%\\Temp\\d1reimagined");
        EXPECT(redactUserPaths(usr("C", "Jane Doe") + "\\AppData\\Local\\Temp", r) == "%LOCALAPPDATA%\\Temp");  // the more specific one
        // a bare user name inside a sentence (any case), with a space in it, and the computer name; whole tokens only
        EXPECT(redactUserPaths("Signed in as jane doe, on host desktop-abc1.", r) == "Signed in as %USERNAME%, on host %COMPUTERNAME%.");
        EXPECT(redactUserPaths("janedoe Jane Doer xJane Doe Jane Doe2", r) == "janedoe Jane Doer xJane Doe Jane Doe2");
        EXPECT(redactUserPaths("ab and AB stay", r) == "ab and AB stay");   // under 3 characters: not a name
        // the fallback takes the whole folder name up to a separator or quote, ASCII or not
        EXPECT(redactUserPaths(usr("E", "Jos\xC3\xA9 Garc\xC3\xAD" "a") + "\\x \"" + usr("F", "\xD0\x98\xD0\xB2\xD0\xB0\xD0\xBD") + "\"", Redaction{}) ==
               "%USERPROFILE%\\x \"%USERPROFILE%\"");
        EXPECT(redactUserPaths("path " + usr("E", "bob") + " ok", Redaction{}) == "path %USERPROFILE% ok");   // no separator: up to the blank
        // JosÃ© in UTF-8 and in the ANSI code page (Latin-1 \xE9): both are given, both are hidden, as paths and as names
        Redaction j;
        j.paths = {{usr("C", "Jos\xC3\xA9"), "%USERPROFILE%"}, {usr("C", "Jos\xE9"), "%USERPROFILE%"}};
        j.names = {{"Jos\xC3\xA9", "%USERNAME%"}, {"Jos\xE9", "%USERNAME%"}};
        EXPECT(redactUserPaths(usr("C", "Jos\xC3\xA9") + "\\a and " + usr("C", "Jos\xE9") + "\\b", j) == "%USERPROFILE%\\a and %USERPROFILE%\\b");
        EXPECT(redactUserPaths("hello Jos\xC3\xA9 and Jos\xE9!", j) == "hello %USERNAME% and %USERNAME%!");
        EXPECT(redactUserPaths("Jos\xC3\xA9s stays", j) == "Jos\xC3\xA9s stays");
        // the report text hides them too
        std::vector<CheckResult> checks = {{"game", false, "no folder " + usr("C", "Jane Doe") + "\\dump on DESKTOP-ABC1", ""}};
        const std::string t = buildReportText("L", "", checks, {}, r, {"the last run folder is not inside the data folder"});
        EXPECT(has(t, "%USERPROFILE%\\dump on %COMPUTERNAME%") && !has(t, "Jane") && has(t, "notes:") && has(t, "not inside the data folder"));
    }

    // --- short names, Wine paths, a truncated computer name, login tickets.
    {
        Redaction r;
        r.names = {{"ab", "%USERNAME%"}, {"X1", "%COMPUTERNAME%"}, {"my-long-hostname-01", "%COMPUTERNAME%"}, {"MY-LONG-HOSTNA", "%COMPUTERNAME%"}};
        // a 2-character user: as a path segment only
        EXPECT(redactUserPaths("C:\\Programs\\ab\\x and /srv/ab/y and D:\\Dumps\\AB", r) == "C:\\Programs\\%USERNAME%\\x and /srv/%USERNAME%/y and D:\\Dumps\\%USERNAME%");
        EXPECT(redactUserPaths("ab and cab and abc and tab/ab2 and lab\\x and a.b", r) == "ab and cab and abc and tab/ab2 and lab\\x and a.b");
        EXPECT(redactUserPaths("C:\\Us" "ers\\ab\\AppData and C%3A%5CUs" "ers%5Cab%5Cx", r) == "%USERPROFILE%\\AppData and %USERPROFILE%%5Cx");
        // a 2-character computer name: the exact token, in its own case
        EXPECT(redactUserPaths("host X1 (X1) x1 X12 AX1", r) == "host %COMPUTERNAME% (%COMPUTERNAME%) x1 X12 AX1");
        // the full host name and the 15-character one Wine reports, both
        EXPECT(redactUserPaths("on my-long-hostname-01 / MY-LONG-HOSTNA", r) == "on %COMPUTERNAME% / %COMPUTERNAME%");
        // Wine: the Unix user from Z:\home\<user>\ and /home/<user>/ (no name given), also JSON-escaped and %5C
        const Redaction none;
        EXPECT(redactUserPaths("Z:\\home\\ab2\\.wine\\x.log", none) == "Z:\\home\\%USERNAME%\\.wine\\x.log");
        EXPECT(redactUserPaths("/ho" "me/zz/.local/share and \"/ho" "me/zz\"", none) == "/ho" "me/%USERNAME%/.local/share and \"/home/%USERNAME%\"");
        EXPECT(redactUserPaths("{\"p\":\"Z:\\\\home\\\\jo\\\\a\"}", none) == "{\"p\":\"Z:\\\\home\\\\%USERNAME%\\\\a\"}");
        EXPECT(redactUserPaths("Z%3A%5Chome%5Cqq%5Cf", none) == "Z%3A%5Chome%5C%USERNAME%%5Cf");
        EXPECT(redactUserPaths("homesick /homework/x home/ not-a-home/x", none) == "homesick /homework/x home/ not-a-home/x");
        EXPECT(redactUserPaths("/home/%USERNAME%/x", none) == "/home/%USERNAME%/x");
        // a short user name ends at a line end, a blank, a comma or a closing bracket too
        EXPECT(redactUserPaths("D:\\Games\\ab\r\nx D:\\Games\\ab\nD:\\Games\\ab, (D:\\Games\\ab) [D:\\Games\\ab] D:\\Games\\ab z", r) ==
               "D:\\Games\\%USERNAME%\r\nx D:\\Games\\%USERNAME%\nD:\\Games\\%USERNAME%, (D:\\Games\\%USERNAME%) [D:\\Games\\%USERNAME%] D:\\Games\\%USERNAME% z");
        // generic host and home names are never registered (bug_report.cpp skips them), so "localhost" and "root" stay readable
        for (const char* g : {"localhost", "LocalHost.LocalDomain", "root", "TMP", "temp", "home", "user", "Users", "wine", "Public", "default", "admin"}) EXPECT(isGenericName(g));
        EXPECT(!isGenericName("my-long-hostname-01") && !isGenericName("ab") && !isGenericName("roots"));
        EXPECT(redactUserPaths("http://localhost:8080 as root", none) == "http://localhost:8080 as root");
        // login tickets are never collected
        EXPECT(!reportFileAllowed("uploads/ticket_drop-0001.bin") && !reportFileAllowed("uploads\\ticket_drop-0001.log") && !reportFileAllowed("run/ticket_drop.log"));
        EXPECT(!reportFileAllowed("run/uploads/ticket-abc.log") && !reportFileAllowed("run\\boot\\uploads\\Ticket.err"));
        EXPECT(reportFileAllowed("run/uploads/other.log") && reportFileAllowed("run/ticketing.log"));
    }

    // --- pathInside: below, not equal, not a sibling that shares a prefix; case, "." and ".." do not matter.
    {
        namespace fs = std::filesystem;
        const fs::path base = fs::temp_directory_path() / "d1l_report_tests";
        fs::remove_all(base);
        fs::create_directories(base / "Data" / "runs" / "a");
        fs::create_directories(base / "Data2");
        EXPECT(pathInside(base / "Data" / "runs" / "a", base / "Data"));
        EXPECT(pathInside(base / "Data" / "runs" / "a", base / "DATA" / "runs"));                 // case
        EXPECT(pathInside(base / "Data" / "runs" / ".." / "runs" / "a", base / "Data"));          // ..
        EXPECT(pathInside(base / "Data" / "not-made-yet" / "x", base / "Data"));                  // need not exist
        EXPECT(!pathInside(base / "Data", base / "Data"));                                       // equal is not inside
        EXPECT(!pathInside(base / "Data2" / "a", base / "Data"));                                // a shared prefix
        EXPECT(!pathInside(base / "Data" / ".." / "Data2", base / "Data"));                      // climbs out
        EXPECT(!pathInside(base / "Data", base / "Data" / "runs"));                              // the parent is not inside
        EXPECT(!pathInside(fs::path(), base) && !pathInside(base, fs::path()));
        fs::remove_all(base);
    }

    // --- the emulator's live log stands in only while the run has no emulator.log of its own.
    EXPECT(needsLiveEmulatorLog({}));
    EXPECT(needsLiveEmulatorLog({"run/activity-host.log", "run/relay.log", "launcher/destiny-launcher.log"}));
    EXPECT(!needsLiveEmulatorLog({"run/relay.log", "run/emulator.log"}));
    EXPECT(!needsLiveEmulatorLog({"run/boot/Emulator.LOG"}));                 // the orbit layout, any case
    EXPECT(needsLiveEmulatorLog({"launcher/emulator.log"}));                  // only a run's own file counts
    EXPECT(needsLiveEmulatorLog({"run/not-emulator.log"}));
    EXPECT(std::string(kLiveEmulatorLogRel) == "user\\log\\shad_log.txt" && std::string(kLiveEmulatorLogName) == "emulator/shad_log.txt");
    EXPECT(!reportFileAllowed("user/config.json"));                           // the live log's folder is not walked: one fixed file

    // --- the exclusion list: only logs, and never game data, frames, config or secrets.
    EXPECT(reportFileAllowed("boot/d1-responder.log"));
    EXPECT(reportFileAllowed("boot\\emulator.err"));
    EXPECT(reportFileAllowed("shadps4.LOG"));
    EXPECT(reportFileAllowed("server.log"));
    EXPECT(!reportFileAllowed(""));
    EXPECT(!reportFileAllowed("notes.txt"));      // not a log
    EXPECT(!reportFileAllowed("run.log.bak"));
    EXPECT(!reportFileAllowed("manifest.json"));
    EXPECT(!reportFileAllowed("later-56578-full_en.bin"));
    EXPECT(!reportFileAllowed("later-56578-eboot.elf"));
    EXPECT(!reportFileAllowed("eboot.bin"));
    EXPECT(!reportFileAllowed("user/config.json"));
    EXPECT(!reportFileAllowed("paths.json"));
    EXPECT(!reportFileAllowed("frames/frame-001.png"));
    EXPECT(!reportFileAllowed("frames/notes.log"));            // inside a frames folder
    EXPECT(!reportFileAllowed("screenshots\\desktop.png"));
    EXPECT(!reportFileAllowed("capture/cap.log"));
    EXPECT(!reportFileAllowed("config.json.log"));              // the exclusion wins over the .log rule
    EXPECT(!reportFileAllowed("manifest.err"));
    EXPECT(!reportFileAllowed("eboot-check.log"));
    EXPECT(!reportFileAllowed("server.key"));
    EXPECT(!reportFileAllowed("tls.pem"));
    EXPECT(!reportFileAllowed("token.log"));
    EXPECT(!reportFileAllowed("game.pkg"));
    EXPECT(!reportFileAllowed("param.sfo"));
    EXPECT(!reportFileAllowed("rec/run.mp4"));

    // --- tail and ordering.
    {
        const std::string big = "line1\nline2\nline3\nline4\n";
        EXPECT(tailBytes(big, 100) == big);
        const std::string t = tailBytes(big, 12);
        EXPECT(has(t, "earlier lines left out") && has(t, "line4") && !has(t, "line1"));
        EXPECT(tailBytes("", 5).empty());
        std::vector<ReportFile> v = {{"run/b.log", ""}, {"run/z.err", ""}, {"launcher/a.log", ""}, {"run/boot/a.err", ""}};
        orderReportFiles(v);
        EXPECT(v[0].name == "run/boot/a.err" && v[1].name == "run/z.err" && v[2].name == "launcher/a.log" && v[3].name == "run/b.log");
    }

    // --- zip entry names cannot climb out or name a drive.
    EXPECT(zipEntryName("run\\boot\\x.err") == "run/boot/x.err");
    EXPECT(zipEntryName("../../evil.log") == "evil.log");
    EXPECT(zipEntryName("C:\\Windows\\x.log") == "C/Windows/x.log");  // the colon is dropped: no drive path
    EXPECT(zipEntryName("/abs/./x.log") == "abs/x.log");
    EXPECT(zipEntryName("").empty());
    EXPECT(reportFileAllowed("d1_crash.txt"));
    EXPECT(reportFileAllowed("user\\log\\d1_crash.txt"));
    EXPECT(std::string(kEmulatorCrashName) == "emulator/d1_crash.txt");
    // the set-aside copy is never in a report, whatever folder it is in
    EXPECT(!reportFileAllowed("d1_crash.previous.txt"));
    EXPECT(!reportFileAllowed("user\\log\\d1_crash.previous.txt"));
    EXPECT(!reportFileAllowed("emulator/d1_crash.previous.txt"));

    // --- a session start sets the earlier run's d1_crash.txt aside (d1_crash.previous.txt), never deleting it.
    {
        namespace fs = std::filesystem;
        const fs::path dir = fs::temp_directory_path() / "d1l-crash-rotate-test";
        std::error_code ec;
        fs::remove_all(dir, ec);
        fs::create_directories(dir / "user" / "log");
        const auto put = [&](const char* name, const char* text) { std::ofstream(dir / "user" / "log" / name, std::ios::binary) << text; };
        const auto get = [&](const char* name) {
            std::ifstream f(dir / "user" / "log" / name, std::ios::binary);
            return std::string(std::istreambuf_iterator<char>(f), {});
        };
        EXPECT(!rotateEmulatorCrash(dir));  // nothing to set aside
        EXPECT(!rotateEmulatorCrash(fs::path()));
        put("d1_crash.txt", "old run");
        EXPECT(rotateEmulatorCrash(dir));
        EXPECT(!fs::exists(dir / "user" / "log" / "d1_crash.txt") && get("d1_crash.previous.txt") == "old run");
        put("d1_crash.txt", "newer run");  // an older .previous is overwritten
        EXPECT(rotateEmulatorCrash(dir));
        EXPECT(!fs::exists(dir / "user" / "log" / "d1_crash.txt") && get("d1_crash.previous.txt") == "newer run");
        EXPECT(!rotateEmulatorCrash(dir) && get("d1_crash.previous.txt") == "newer run");  // a clean session keeps the previous one
        fs::remove_all(dir, ec);
    }

    // --- the report text.
    {
        std::vector<CheckResult> checks = {{"pwsh", true, "PowerShell 7.5", ""},
                                           {"game", false, "not a folder: C:\\Us" "ers\\Jane Doe\\dump", "Choose it"}};
        const std::string t = buildReportText("Tester release 0.1.0", "Project Tiger tester release 0.1.0\ncommit abc123\n", checks,
                                              {"run/a.err", "launcher/b.log"}, Redaction::forProfile("C:\\Us" "ers\\Jane Doe"));
        EXPECT(has(t, "Tester release 0.1.0") && has(t, "commit abc123"));
        EXPECT(has(t, "1 of 2 passed") && has(t, "FAIL game") && has(t, "ok   pwsh") && has(t, "fix: Choose it"));
        EXPECT(has(t, "run/a.err") && has(t, "Never included"));
        EXPECT(!has(t, "Jane") && has(t, "%USERPROFILE%\\dump"));
        const std::string none = buildReportText("Developer checkout", "", {}, {}, Redaction{});
        EXPECT(has(none, "not checked yet") && has(none, "(none found)") && has(none, "not found: a developer checkout"));
    }

    // --- crc32 and the zip layout (small entries stay stored, see deflate_tests; the sample file written below is read back by Python).
    EXPECT(crc32("123456789") == 0xCBF43926u);
    EXPECT(crc32("") == 0);
    {
        const std::string z = makeZip(sampleFiles());
        EXPECT(z.size() > 60 && z.compare(0, 4, "PK\x03\x04") == 0);
        EXPECT(has(z, "run/boot/d1-responder.err") && has(z, "error line"));
        EXPECT(z.compare(z.size() - 22, 4, "PK\x05\x06") == 0);
        EXPECT(static_cast<unsigned char>(z[z.size() - 12]) == 3);  // entries in the end record
        EXPECT(makeZip({}).size() == 22);
        if (argc == 3 && std::strcmp(argv[1], "--write-zip") == 0) {
            std::ofstream(argv[2], std::ios::binary) << z;
        }
    }

    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("report_tests: all passed");
    return 0;
}
