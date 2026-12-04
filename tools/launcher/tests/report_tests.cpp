// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the bug report core (d1l/report.h): the redaction of user paths, the exclusion list, the report text and the
// zip. Synthetic text only. Run: build.ps1 -Test. `report_tests --write-zip <file>` also writes a sample zip, which
// tests/test_bug_report.py reads back with Python's zipfile.
#include <cstdio>
#include <cstring>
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

    // --- the report text.
    {
        std::vector<CheckResult> checks = {{"pwsh", true, "PowerShell 7.5", ""},
                                           {"game", false, "not a folder: C:\\Us" "ers\\Jane Doe\\dump", "Choose it"}};
        const std::string t = buildReportText("Tester release 0.1.0", "D1 Reimagined tester release 0.1.0\ncommit abc123\n", checks,
                                              {"run/a.err", "launcher/b.log"}, "C:\\Us" "ers\\Jane Doe");
        EXPECT(has(t, "Tester release 0.1.0") && has(t, "commit abc123"));
        EXPECT(has(t, "1 of 2 passed") && has(t, "FAIL game") && has(t, "ok   pwsh") && has(t, "fix: Choose it"));
        EXPECT(has(t, "run/a.err") && has(t, "Never included"));
        EXPECT(!has(t, "Jane") && has(t, "%USERPROFILE%\\dump"));
        const std::string none = buildReportText("Developer checkout", "", {}, {}, "");
        EXPECT(has(none, "not checked yet") && has(none, "(none found)") && has(none, "not found: a developer checkout"));
    }

    // --- crc32 and the zip layout (stored entries; the sample file written below is read back by Python).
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
