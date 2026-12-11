// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the detail of a bug report (d1l/diag.h): the timeline's lines, rotation and exit codes, the PC facts text, the Windows
// event records (a sample written for this test, with made-up names), the summary, the allow-list, the run folders and the order in which
// a too-large report is shortened. Synthetic text only: no key, address or name below is real. Run: build.ps1 -Test.
#include <chrono>
#include <cstdint>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <string>
#include <vector>

#include "d1l/diag.h"
#include "d1l/hosted.h"
#include "d1l/report.h"
#include "d1l/upload.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)
bool has(const std::string& s, const std::string& part) { return s.find(part) != std::string::npos; }

// Log-shaped text that deflate cannot shrink (random printable characters, 63 to a line), so a size limit still means about the same number of
// bytes before and after compression. Only the first line carries the tag.
std::string bigLog(const char* tag, std::size_t bytes) {
    std::string t = std::string(tag) + " log\n";
    std::uint32_t x = 2463534242u;
    for (const char* p = tag; *p; ++p) x = x * 31u + static_cast<unsigned char>(*p);
    while (t.size() < bytes) {
        for (int i = 0; i < 63; ++i) {
            x ^= x << 13; x ^= x >> 17; x ^= x << 5;
            t.push_back(static_cast<char>(33 + x % 90));
        }
        t.push_back('\n');
    }
    return t;
}

// What a reader of the zip would find in the files, uncompressed: names and bytes, joined (the privacy checks look here, not in the deflated zip).
std::string plainOf(const std::vector<d1l::ReportFile>& files) {
    std::string t;
    for (const d1l::ReportFile& f : files) t += f.name + "\n" + f.bytes + "\n";
    return t;
}

// A tester key shape and a server address, made up (the key is d1t_ and 32 letters or digits).
const std::string kKey = "d1t_" "0123456789abcdefghijklmnopqrstuv";
const std::string kAddress = "wss://relay.example.test/session/abc123";

// A synthetic dump folder: eboot.bin and a param.sfo with CATEGORY and TITLE_ID (the public SFO layout), no game bytes.
void writeDump(const std::filesystem::path& dir, const std::string& titleId, const std::string& category) {
    namespace fs = std::filesystem;
    const std::pair<std::string, std::string> rows[] = {{"CATEGORY", category}, {"TITLE_ID", titleId}};
    std::string keys, data, ents;
    const auto le = [](std::string& o, unsigned v, int n) { for (int i = 0; i < n; ++i) o += static_cast<char>((v >> (8 * i)) & 0xFF); };
    for (const auto& [k, v] : rows) {
        le(ents, static_cast<unsigned>(keys.size()), 2);
        le(ents, 0x0204, 2);
        le(ents, static_cast<unsigned>(v.size() + 1), 4);
        le(ents, static_cast<unsigned>(v.size() + 1), 4);
        le(ents, static_cast<unsigned>(data.size()), 4);
        keys += k + '\0';
        data += v + '\0';
    }
    std::string head("\0PSF", 4);
    le(head, 0x101, 4);
    le(head, static_cast<unsigned>(20 + ents.size()), 4);
    le(head, static_cast<unsigned>(20 + ents.size() + keys.size()), 4);
    le(head, 2, 4);
    fs::create_directories(dir / "sce_sys");
    std::ofstream(dir / "sce_sys" / "param.sfo", std::ios::binary) << head << ents << keys << data;
    std::ofstream(dir / "eboot.bin", std::ios::binary) << "x";
}
void writeFiles(const std::filesystem::path& dir, const std::string& prefix, int count) {
    std::filesystem::create_directories(dir);
    for (int i = 0; i < count; ++i) std::ofstream(dir / (prefix + std::to_string(i) + ".pkg"), std::ios::binary) << "x";
}
// Test attributes: a folder, an ordinary file, or (a name starting "online") a file with the recall-on-data-access bit.
unsigned long fakeAttributes(const std::filesystem::path& p) {
    std::error_code ec;
    if (std::filesystem::is_directory(p, ec)) return 0x10ul;
    return p.filename().string().rfind("online", 0) == 0 ? 0x20ul | 0x00400000ul : 0x20ul;
}
}  // namespace

int main() {
    using namespace d1l;

    // --- the timeline: line format, exit codes, command line, rotation.
    {
        EXPECT(isoUtcMs(2026, 12, 7, 9, 5, 3, 42) == "2026-12-07T09:05:03.042Z");
        const std::string iso = isoUtcMs(2026, 12, 7, 9, 5, 3, 42);
        EXPECT(eventLine(iso, "a\r\nb\tc") == iso + " a  b c\n");  // one event is one line
        EXPECT(hexCode(0xC0000005ul) == "0xC0000005" && hexCode(0) == "0x00000000" && hexCode(0xABul) == "0x000000AB");
        EXPECT(exitCodeText(0xC0000005ul) == "code=3221225477 hex=0xC0000005 (access violation)");
        EXPECT(exitCodeText(0) == "code=0 hex=0x00000000");
        EXPECT(exitCodeText(7) == "code=7 hex=0x00000007");
        EXPECT(std::string(exitMeaning(0xC0000135ul)) == "a required DLL was not found" && std::string(exitMeaning(0xC0000409ul)).find("fast-fail") != std::string::npos);
        EXPECT(std::string(exitMeaning(12345)).empty());
        EXPECT(processStartText("shadPS4.exe", 12, 7) == "process started: shadPS4.exe pid=12 parent=7");
        const std::string ended = processEndText("shadPS4.exe", 12, "2026-12-07T09:05:03.042Z", true, 0xC0000005ul, false);
        EXPECT(has(ended, "pid=12") && has(ended, "started=2026-12-07T09:05:03.042Z") && has(ended, "code=3221225477") && has(ended, "hex=0xC0000005") && !has(ended, "stopping"));
        EXPECT(has(processEndText("pwsh.exe", 3, "", true, 1, true), "was stopping the session"));
        EXPECT(has(processEndText("pwsh.exe", 3, "", false, 0, false), "exit code not readable"));
        // the command line: known words only, never a copied unknown word (a key or an address typed there stays out)
        const std::string args = safeLaunchArgs({"--orbit", "--size", "1920x1080", "--snapshot", "some-folder", kAddress, kKey, "--report", "out.zip", "--size", "oops;rm"});
        EXPECT(args == "--orbit --size 1920x1080 --snapshot <path> (other) (other) --report <path> --size (other)");
        EXPECT(!has(args, "relay") && !has(args, "d1t_") && !has(args, "some-folder") && !has(args, "out.zip"));
        EXPECT(safeLaunchArgs({}) == "(none)");
        EXPECT(safeLaunchArgs({"--mission1", "--activity", "168"}) == "--mission1 --activity 168");
        EXPECT(safeLaunchArgs({"--activity", "wss://relay.example/x"}) == "--activity (other)");
        EXPECT(safeLaunchArgs({"--orbit", "--updated-from", "0.1.7", "--updated-from", "bad;val"}) ==
               "--orbit --updated-from 0.1.7 --updated-from (other)");
        // rotation: the log never passes 1 MB, the older half is kept as .prev, and an empty log never rotates
        EXPECT(!eventLogNeedsRotation(0, 500) && !eventLogNeedsRotation(kEventLogMax - 10, 10) && eventLogNeedsRotation(kEventLogMax - 10, 11));
        EXPECT(!eventLogNeedsRotation(1000, 100));
        std::string current, previous;
        int rotations = 0;
        for (int i = 0; i < 30000; ++i) {
            const std::string line = eventLine(iso, "process started: x.exe pid=" + std::to_string(i) + " parent=1");
            if (eventLogNeedsRotation(current.size(), line.size())) {
                previous = current;
                current.clear();
                ++rotations;
            }
            current += line;
            EXPECT(current.size() <= kEventLogMax);
        }
        EXPECT(rotations >= 1 && !previous.empty() && previous.size() <= kEventLogMax && has(current, "pid=29999") && !has(current, " pid=0 "));
    }

    // --- facts about the PC.
    {
        CpuidBits b;
        b.leaf1Ecx = (1u << 28) | (1u << 20) | (1u << 12);
        b.leaf7Ebx = (1u << 5) | (1u << 8);
        b.leaf7 = true;
        EXPECT(cpuFeatureText(b) == "AVX yes, AVX2 yes, BMI1 no, BMI2 yes, F16C no, FMA yes, SSE4.2 yes");
        b.leaf7 = false;
        EXPECT(cpuFeatureText(b) == "AVX yes, AVX2 no, BMI1 no, BMI2 no, F16C no, FMA yes, SSE4.2 yes");
        EXPECT(formatBytes(700) == "700 B" && formatBytes(512ull << 20) == "512.0 MB" && formatBytes(3ull << 30) == "3.0 GB" && formatBytes(1536) == "1.5 KB");
        EXPECT(isRecallAttribute(0x00400000) && isRecallAttribute(0x00040000) && isRecallAttribute(0x1000) && !isRecallAttribute(0x20) && !isRecallAttribute(0));
        // The warning before a start for online-only game files: nothing for none, singular and plural, the fix named.
        EXPECT(onlineGameWarningText(0).empty() && onlineGameWarningText(-3).empty());
        EXPECT(onlineGameWarningText(2100) == "2100 game files are stored online only in OneDrive. The game can fail to start (or stop with a package error) while Windows downloads them. "
                                             "Right-click the game folder in File Explorer and choose \"Always keep on this device\", or move it out of OneDrive.");
        EXPECT(onlineGameWarningText(1).rfind("1 game file is stored online only", 0) == 0 && onlineGameWarningText(1).find("downloads it.") != std::string::npos);
        EXPECT(hasNonAscii("E:\\caf\xC3\xA9") && !hasNonAscii("E:\\cafe"));
        EXPECT(pathInOneDrive("X:\\Cloud\\OneDrive\\game", {"X:\\Cloud\\OneDrive"}) && pathInOneDrive("x:/cloud/onedrive/game", {"X:\\Cloud\\OneDrive\\"}));
        EXPECT(pathInOneDrive("X:\\OneDrive - Example\\game", {}) && !pathInOneDrive("X:\\data\\game", {"X:\\Cloud\\OneDrive"}));
        EXPECT(pathInOneDrive("X:\\Cloud\\OneDriveX\\game", {"X:\\Cloud\\Other"}));  // a folder named OneDrive... counts, wherever it is
        EXPECT(!pathInOneDrive("X:\\data\\game", {}));

        // launcher.env: known knobs only; an address, a key, an unknown knob and a key-shaped value stay out
        const std::map<std::string, std::string> knobs = {{"D1_FPS", "60"},      {"D1_SERVERS", "hosted"}, {"D1_LAUNCHER_RELAY_URL", kAddress}, {"D1_TESTER_KEY", kKey},
                                                          {"D1_UNKNOWN", "1"},   {"D1_FULLSCREEN", kKey},  {"D1_MOUSE_LOOK_SENS", std::string(100, '9')}};
        const std::vector<std::string> lines = knownKnobLines(knobs);
        EXPECT(lines.size() == 4 && lines[0] == "D1_FPS=60" && lines[1] == "D1_FULLSCREEN=(hidden)" && lines[2] == "D1_MOUSE_LOOK_SENS=" + std::string(64, '9') && lines[3] == "D1_SERVERS=hosted");
        for (const std::string& l : lines) EXPECT(!has(l, "relay") && !has(l, "d1t_") && !has(l, "UNKNOWN"));

        SystemFacts f;
        f.windows = Val::of("Windows 11 Pro 24H2 (10.0.26100.1), x64");
        f.elevated = Val::of("no");
        f.cpuName = Val::of("Test CPU 9000");
        f.cpuCount = Val::fail("the processor layout could not be read (Windows error 5)");
        f.cpuFeatures = Val::of("AVX yes");
        f.ramTotal = Val::of("15.9 GB usable");
        f.ramFree = Val::of("8.0 GB");
        f.commitLimit = Val::of("24.0 GB");
        GpuFacts g;
        g.name = "Test GPU";
        g.vendorId = "10DE";
        g.deviceId = "2684";
        g.dedicatedMemory = Val::of("8.0 GB");
        g.driverVersion = "31.0.15.1234";
        g.driverDate = "9-3-2026";
        g.main = true;
        f.gpus.push_back(g);
        GpuFacts g2;
        g2.name = "Second GPU";
        g2.dedicatedMemory = Val::fail("DXGI is not available");
        f.gpus.push_back(g2);
        f.vulkanLoader = Val::fail("not found in the Windows system folder");
        f.runtimes.push_back({"vcruntime140.dll (Windows system folder)", Val::of("14.40.1.2")});
        f.runtimes.push_back({"msvcp140.dll (Windows system folder)", Val::fail("not found")});
        f.monitors = {"2560x1440 at 144 Hz (primary)", "HDR (Windows advanced colour) of the active displays, in Windows' order: off"};
        FolderFacts rel;
        rel.label = "release";
        rel.path = "X:\\sample-release";
        rel.driveType = Val::of("fixed disk");
        rel.fileSystem = Val::of("NTFS");
        rel.freeSpace = Val::of("100.0 GB free of 500.0 GB");
        rel.pathLength = 12;
        rel.inOneDrive = true;
        rel.checked = "40 programs and libraries";
        rel.onlineOnly = {"shadPS4.exe"};
        f.folders.push_back(rel);
        f.settings = {"D1_FPS=60"};
        f.mode = Val::of("our servers");
        f.session = Val::fail("no session was started since the launcher opened");
        f.sessionStarted = Val::fail("no session was started since the launcher opened");
        const std::string t = formatSystemText(f);
        EXPECT(has(t, "version: Windows 11 Pro 24H2") && has(t, "cores and threads: not readable: the processor layout could not be read (Windows error 5)"));
        EXPECT(has(t, "adapter 1 (the main one): Test GPU") && has(t, "vendor id: 10DE, device id: 2684") && has(t, "driver version: 31.0.15.1234, driver date: 9-3-2026"));
        EXPECT(has(t, "adapter 2: Second GPU") && has(t, "dedicated memory: not readable: DXGI is not available"));
        EXPECT(has(t, "Vulkan loader (vulkan-1.dll): not readable: not found in the Windows system folder"));
        EXPECT(has(t, "vcruntime140.dll (Windows system folder): present, version 14.40.1.2") && has(t, "msvcp140.dll (Windows system folder): not present or not readable: not found"));
        EXPECT(has(t, "monitors: 2\n  1: 2560x1440 at 144 Hz (primary)") && has(t, "[folder: release]") && has(t, "inside OneDrive: yes"));
        EXPECT(has(t, "online-only files (data fetched when opened), among 40 programs and libraries: 1\n  shadPS4.exe") && has(t, "D1_FPS=60"));
        EXPECT(has(t, "session: not readable: no session was started") && has(t, "mode: our servers"));
        EXPECT(!has(t, "COMPUTERNAME") && !has(t, "USERNAME"));
    }

    // The game folder's package count is the real total, not the 30 names kept for the list.
    {
        SystemFacts f;
        FolderFacts game;
        game.label = "game";
        game.checked = "2100 package files (the packages folder of the game dump)";
        for (int i = 0; i < 30; ++i) game.onlineOnly.push_back("p" + std::to_string(i) + ".pkg");
        game.onlineOnlyTotal = 42;
        f.folders.push_back(game);
        const std::string t = formatSystemText(f);
        EXPECT(has(t, "[folder: game]") && has(t, "among 2100 package files (the packages folder of the game dump): 42\n  p0.pkg") && has(t, "  ... and 12 more\n"));
        f.folders[0].onlineOnly.clear();
        f.folders[0].onlineOnlyTotal = 0;
        EXPECT(has(formatSystemText(f), "game dump): none\n"));
        // A layout that was not found is not "0 files: none".
        f.folders[0].checked.clear();
        f.folders[0].notChecked = "packages folder not found";
        const std::string nf = formatSystemText(f);
        EXPECT(has(nf, "not checked: packages folder not found\n") && !has(nf, "among"));
    }

    // The scan of the game dump's packages folders, on a temporary tree (the attributes are the test's own).
    {
        namespace fs = std::filesystem;
        const fs::path tmp = fs::temp_directory_path() / ("d1l-pkgscan-" + std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()));
        fs::create_directories(tmp);
        // Not there, and empty: nothing found / nothing counted.
        EXPECT(gamePackageDirs(tmp / "nothing").empty() && gamePackageDirs(tmp).empty());
        PackageScan s = scanPackageDirs({tmp / "nothing"}, 100, fakeAttributes);
        EXPECT(s.checked == 0 && s.onlineTotal == 0 && !s.budgetHit);
        fs::create_directories(tmp / "empty" / "packages");
        EXPECT(gamePackageDirs(tmp / "empty").size() == 1);
        s = scanPackageDirs(gamePackageDirs(tmp / "empty"), 100, fakeAttributes);
        EXPECT(s.checked == 0 && s.onlineTotal == 0 && !s.budgetHit && packageScanText(s, 1) == "0 package files in 1 packages folder");
        // Plain files count, online-only ones too (the total is the full one, the names the first 30); subfolders are looked into.
        writeFiles(tmp / "one" / "packages", "p", 12);
        writeFiles(tmp / "one" / "packages", "online", 35);
        writeFiles(tmp / "one" / "packages" / "sub", "q", 3);
        s = scanPackageDirs(gamePackageDirs(tmp / "one"), 1000, fakeAttributes);
        EXPECT(s.checked == 50 && s.onlineTotal == 35 && s.names.size() == kOnlineNamesKept && !s.budgetHit);
        // The budget runs out: a lower bound, and it says so.
        s = scanPackageDirs(gamePackageDirs(tmp / "one"), 10, fakeAttributes);
        EXPECT(s.budgetHit && s.checked <= 10 && has(packageScanText(s, 1), "stopped after the first " + std::to_string(kPackageScanBudget) + " entries"));
        // An unreadable file is skipped.
        s = scanPackageDirs(gamePackageDirs(tmp / "one"), 1000, [](const fs::path&) -> unsigned long { return 0xFFFFFFFFul; });
        EXPECT(s.checked == 0);

        // Layouts: a merged dump, a base with its update beside it (named or not), the update itself, a parent holding both.
        writeDump(tmp / "m" / "CUSA00219", "CUSA00219", "gd");
        writeFiles(tmp / "m" / "CUSA00219" / "packages", "b", 2);
        EXPECT(gamePackageDirs(tmp / "m" / "CUSA00219") == std::vector<fs::path>{tmp / "m" / "CUSA00219" / "packages"});
        writeDump(tmp / "s" / "CUSA00219", "CUSA00219", "gd");
        writeDump(tmp / "s" / "CUSA00219-UPDATE", "CUSA00219", "gp");
        writeFiles(tmp / "s" / "CUSA00219" / "packages", "b", 2);
        writeFiles(tmp / "s" / "CUSA00219-UPDATE" / "packages", "u", 3);
        const std::vector<fs::path> both = {tmp / "s" / "CUSA00219" / "packages", tmp / "s" / "CUSA00219-UPDATE" / "packages"};
        for (const fs::path& given : {tmp / "s" / "CUSA00219", tmp / "s" / "CUSA00219-UPDATE", tmp / "s"}) {
            const std::vector<fs::path> got = gamePackageDirs(given);
            EXPECT(got.size() == 2 && got[0] == both[0] && got[1] == both[1]);
        }
        EXPECT(scanPackageDirs(gamePackageDirs(tmp / "s"), 100, fakeAttributes).checked == 5);
        // Two dump folders of any names, packages only under the first: only that one. Any names for the pair (a parent holding exactly one of each).
        writeDump(tmp / "a" / "dumpA", "CUSA00568", "gd");
        writeDump(tmp / "a" / "dumpB", "CUSA00568", "gp");
        writeFiles(tmp / "a" / "dumpA" / "packages", "b", 1);
        EXPECT(gamePackageDirs(tmp / "a").size() == 1);
        fs::remove_all(tmp);
    }

    // --- Windows' event records: a sample of the XML Windows renders (made-up names), parsed and filtered.
    {
        const std::string crash =
            "<Event xmlns='http://schemas.microsoft.com/win/2004/08/events/event'><System><Provider Name='Application Error'/><EventID Qualifiers='0'>1000</EventID>"
            "<Level>2</Level><TimeCreated SystemTime='2026-12-06T10:11:12.1234567Z'/><Channel>Application</Channel></System><EventData>"
            "<Data>shadPS4.exe</Data><Data>1.0.0.0</Data><Data>6543abcd</Data><Data>ntdll.dll</Data><Data>192.0.2.2</Data><Data>11223344</Data><Data>c0000005</Data>"
            "<Data>000000000001a2b3</Data><Data>1a2c</Data><Data>01dbfeedc0ffee</Data><Data>E:\\fake &amp; release\\emu\\shadPS4.exe</Data><Data>C:\\Windows\\SYSTEM32\\ntdll.dll</Data>"
            "</EventData></Event>";
        WinEvent e;
        EXPECT(parseEventXml(crash, "Application", e));
        EXPECT(e.id == 1000 && e.provider == "Application Error" && e.timeUtc == "2026-12-06T10:11:12Z" && e.channel == "Application");
        EXPECT(e.program == "shadPS4.exe" && e.module == "ntdll.dll" && e.exception == "c0000005" && e.offset == "000000000001a2b3");
        EXPECT(has(e.data, "E:\\fake & release\\emu\\shadPS4.exe") && has(e.data, " | "));
        WinEvent none;
        EXPECT(!parseEventXml("<Event><System></System></Event>", "Application", none) && !parseEventXml("", "System", none));

        const auto make = [](const std::string& channel, int id, const std::string& provider, const std::string& when, const std::string& data) {
            WinEvent w;
            w.channel = channel;
            w.id = id;
            w.provider = provider;
            w.timeUtc = when;
            w.data = data;
            return w;
        };
        const std::vector<std::string> roots = {"X:\\sample-release"};
        EXPECT(isOurProgramText("Faulting application name: shadPS4.exe, version", roots) && isOurProgramText("C:\\x\\Destiny.exe", roots));
        EXPECT(isOurProgramText("d1-responder.exe | 1.0", roots) && isOurProgramText("E:\\a\\shadnet-server.exe", roots) && isOurProgramText("SHADPS4.EXE", roots));
        EXPECT(!isOurProgramText("notshadps4.exe", roots) && !isOurProgramText("xd1-foo.exe", roots) && !isOurProgramText("d1-.exe", roots) && !isOurProgramText("mydestiny.exe", roots));
        EXPECT(!isOurProgramText("othergame.exe | ntdll.dll", roots) && !isOurProgramText("", roots));
        EXPECT(isOurProgramText("X:\\sample-release\\bin\\pwsh\\pwsh.exe", roots) && isOurProgramText("x:/SAMPLE-RELEASE/bin/pwsh/pwsh.exe", roots));
        EXPECT(!isOurProgramText("C:\\Program Files\\PowerShell\\7\\pwsh.exe", roots) && !isOurProgramText("pwsh.exe", roots) && !isOurProgramText("X:\\sample-release\\bin\\pwsh\\pwsh.exe", {}));

        EXPECT(wantedEvent("Application", 1000, "Application Error") && wantedEvent("Application", 1001, "Windows Error Reporting") && wantedEvent("Application", 1002, "Application Hang") &&
               wantedEvent("Application", 1026, ".NET Runtime"));
        EXPECT(!wantedEvent("Application", 1000, "Some Other Source") && !wantedEvent("Application", 1337, "Application Error"));
        EXPECT(wantedEvent("System", 4101, "Display") && wantedEvent("System", 13, "nvlddmkm") && wantedEvent("System", 1, "AMDKMDAG") && wantedEvent("System", 2, "igfx") &&
               !wantedEvent("System", 41, "Microsoft-Windows-Kernel-Power"));
        const std::string appPath = eventsXPath("Application", 14), sysPath = eventsXPath("System", 14);
        EXPECT(has(appPath, "EventID=1000") && has(appPath, "EventID=1026") && has(appPath, "1209600000") && !has(appPath, "4101"));
        EXPECT(has(sysPath, "EventID=4101") && has(sysPath, "'nvlddmkm'") && has(sysPath, "'amdwddmg'") && has(sysPath, "'amdkmdag'") && has(sysPath, "'igfx'"));

        std::vector<WinEvent> all = {
            make("Application", 1000, "Application Error", "2026-12-01T00:00:01Z", "shadPS4.exe | old"),
            make("Application", 1000, "Application Error", "2026-12-05T00:00:00Z", "othergame.exe | someone else's crash"),
            make("Application", 1002, "Application Hang", "2026-12-06T00:00:00Z", "Destiny.exe | hung"),
            make("Application", 1000, "Application Error", "2026-12-07T00:00:00Z", "d1-responder.exe | newest"),
            make("System", 4101, "Display", "2026-12-04T00:00:00Z", "Display driver nvlddmkm stopped responding"),
            make("System", 41, "Microsoft-Windows-Kernel-Power", "2026-12-06T00:00:00Z", "the system rebooted"),
            make("System", 13, "nvlddmkm", "2026-12-03T00:00:00Z", "reset"),
        };
        const std::vector<WinEvent> kept = selectOurEvents(all, roots, 2, 5);
        EXPECT(kept.size() == 4 && kept[0].data == "d1-responder.exe | newest" && kept[1].data == "Destiny.exe | hung" && kept[2].channel == "System" && kept[3].channel == "System");
        for (const WinEvent& k : kept) EXPECT(!has(k.data, "othergame") && !has(k.data, "rebooted") && !has(k.data, "old"));
        EXPECT(selectOurEvents(all, roots, 40, 1).size() == 4);  // one system record only, three of ours
        EXPECT(selectOurEvents({}, roots, 40, 20).empty());
        const std::string text = formatWindowsEvents(kept, "the System log could not be queried (Windows error 5)");
        EXPECT(has(text, "last 14 days") && has(text, "(Windows error 5)") && has(text, "2026-12-07T00:00:00Z  Application log  id 1000  Application Error") && !has(text, "othergame"));
        EXPECT(has(formatWindowsEvents({e}, ""), "program: shadPS4.exe  faulting module: ntdll.dll  exception: c0000005  offset: 000000000001a2b3"));
        EXPECT(has(formatWindowsEvents({}, ""), "no matching records"));
    }

    // --- emulator-exit.log and the summary.
    {
        const std::string log = "started 2026-12-07T10:00:00.123Z pid=1234\r\n"
                                "noise that is ignored\r\n"
                                "exited 2026-12-07T10:00:45.323Z pid=1234 after=45.2s code=3221225477 hex=0xC0000005 window=no meaning=access violation in the emulator\r\n";
        const EmulatorExit x = parseEmulatorExitLog(log);
        EXPECT(x.started && x.exited && x.startedAt == "2026-12-07T10:00:00.123Z" && x.exitedAt == "2026-12-07T10:00:45.323Z" && x.pid == 1234);
        EXPECT(x.afterSeconds > 45.1 && x.afterSeconds < 45.3 && x.haveCode && x.code == 3221225477ul && x.window == "no" && x.meaning == "access violation in the emulator");
        const EmulatorExit dash = parseEmulatorExitLog("exited 2026-12-07T10:00:45Z pid=1 after=3s code=0 hex=0x00000000 window=yes meaning=-\n");
        EXPECT(dash.exited && dash.haveCode && dash.code == 0 && dash.window == "yes" && dash.meaning.empty() && !dash.started);
        const EmulatorExit running = parseEmulatorExitLog("started 2026-12-07T10:00:00Z pid=9\n");
        EXPECT(running.started && !running.exited && !running.haveCode);
        const EmulatorExit empty = parseEmulatorExitLog("");
        EXPECT(!empty.started && !empty.exited && !empty.haveCode && empty.afterSeconds < 0);

        SessionFacts facts;
        facts.mode = "our servers";
        facts.session = "orbit";
        facts.startedUtc = "2026-12-07T09:59:00.000Z";
        facts.lastOutcome = "the game closed";
        const std::string s = buildSummaryText("Tester release 0.1.9", facts, x);
        EXPECT(s.rfind("summary:\n", 0) == 0 && has(s, "release: Tester release 0.1.9") && has(s, "mode: our servers") && has(s, "session: orbit") && has(s, "last outcome: the game closed"));
        EXPECT(has(s, "emulator exit code: code=3221225477 hex=0xC0000005 (access violation) (from emulator-exit.log), the script says: access violation in the emulator"));
        EXPECT(has(s, "seconds until the emulator ended: 45.2") && has(s, "game window seen: no") && s.size() > 2 && s.substr(s.size() - 2) == "\n\n");
        // without the script's file: what the launcher saw
        facts.emulatorExitKnown = true;
        facts.emulatorExitCode = 0;
        facts.secondsUntilEnd = 12.34;
        facts.windowSeen = 1;
        const std::string s2 = buildSummaryText("L", facts, parseEmulatorExitLog(""));
        EXPECT(has(s2, "emulator exit code: code=0 hex=0x00000000 (read by the launcher)") && has(s2, "seconds until the emulator ended: 12.3") && has(s2, "game window seen: yes"));
        // nothing known at all: it says so and why
        const std::string s3 = buildSummaryText("L", SessionFacts{}, parseEmulatorExitLog(""));
        EXPECT(has(s3, "mode: unknown") && has(s3, "emulator exit code: not recorded (no emulator-exit.log") && has(s3, "game window seen: unknown") && has(s3, "seconds until the emulator ended: unknown"));
        EXPECT(has(buildSummaryText("L", SessionFacts{}, running), "has a start but no end"));
    }

    // --- the allow-list: exact names only; the exclusion list still wins.
    {
        for (const char* ok : {"boot.console", "run/boot/plan.txt", "receipt.json", "listeners.txt", "servers-stopped.txt", "boot-refused.txt", "emulator.env", "server-environment.txt",
                               "server.env", "relay-session.txt", "boot\\guest-files\\a\\crash_info.txt", "play-1.console", "emulator-exit.log", "settings-play-1.env",
                               "launcher.log", "boot.err", "BOOT.CONSOLE", "boot-progress.log", "run/boot-progress.log"}) {
            EXPECT(reportFileAllowed(ok));
        }
        for (const char* bad : {"notes.txt", "manifest.json", "config.json", "paths.json", "launcher-state.txt", "player-store.json", "tester-key.txt", "tls.key", "server.env.bak",
                                "eboot.elf", "frames/receipt.json", "settings.env", "run.env", "screenshot.console", "secret.console", "token.log", "plan.txt.exe", "emulator.envx", "x.pem",
                                "install-id.txt", "data/receipt.json.old", ".env"}) {
            EXPECT(!reportFileAllowed(bad));
        }
    }

    // --- run folders: the sibling names of a mission1 run and the previous runs.
    {
        EXPECT((siblingNames("a-b-c") == std::vector<std::string>{"b-c", "c"}) && siblingNames("nodash").empty() && siblingNames("trailing-").empty());
        // The session's logs: a hosted start's run folder is one level below the staging folder that holds "<name>" and "<name>.console";
        // an older layout has them beside the run folder. Both are looked for; the first existing one wins.
        {
            namespace fs = std::filesystem;
            const fs::path tmp = fs::temp_directory_path() / ("d1l-sessionlogs-" + std::to_string(std::chrono::steady_clock::now().time_since_epoch().count()));
            const auto touch = [](const fs::path& p) { fs::create_directories(p.parent_path()); std::ofstream(p) << "x"; };
            const auto firstExisting = [&](const fs::path& run) -> std::string {
                for (const SessionLogPath& c : sessionLogPaths(run)) {
                    if (fs::is_regular_file(c.dir / "launcher.log") || fs::is_regular_file(c.console)) return c.name + "|" + (fs::is_regular_file(c.console) ? c.console.parent_path().filename().string() : c.dir.parent_path().filename().string());
                }
                return "";
            };
            // pure choice: for "<time>-<name>" the same level first, then the one above
            const fs::path hostedRun = tmp / "cfw-staging" / "contained-boot" / "20261207-210946-play-1";
            const std::vector<SessionLogPath> paths = sessionLogPaths(hostedRun);
            EXPECT(paths.size() == 6 && paths[0].name == "210946-play-1" && paths[1].dir == tmp / "cfw-staging" / "210946-play-1" && paths[2].name == "play-1" &&
                   paths[2].console == hostedRun.parent_path() / "play-1.console" && paths[3].console == tmp / "cfw-staging" / "play-1.console" &&
                   paths[3].dir == tmp / "cfw-staging" / "play-1" && paths[4].name == "1");
            EXPECT(sessionLogPaths(tmp / "nodash").empty());
            // hosted layout: nothing beside the run folder, the logs one level up
            touch(tmp / "cfw-staging" / "play-1.console");
            touch(tmp / "cfw-staging" / "play-1" / "launcher.log");
            fs::create_directories(hostedRun);
            EXPECT(firstExisting(hostedRun) == "play-1|cfw-staging");
            // old layout: beside the run folder, found first
            const fs::path oldRun = tmp / "runs" / "20261207-210946-old-2";
            fs::create_directories(oldRun);
            touch(tmp / "runs" / "old-2.console");
            EXPECT(firstExisting(oldRun) == "old-2|runs");
            // neither: nothing
            const fs::path none = tmp / "elsewhere" / "t-nothing";
            fs::create_directories(none);
            EXPECT(firstExisting(none).empty());
            std::error_code ec;
            fs::remove_all(tmp, ec);
        }
        const std::vector<DirInfo> dirs = {{"t1-runA", 10}, {"runA", 11}, {"t2-runB", 20}, {"runB", 21}, {"t3-runC", 30}, {"runC", 31}, {"t4-runD", 40}, {"runD", 41}, {"loose", 5}};
        EXPECT((pickPreviousRuns(dirs, "t3-runC", 2) == std::vector<std::string>{"t2-runB", "t1-runA"}));  // not the siblings, nothing newer
        EXPECT((pickPreviousRuns(dirs, "t3-runC", 1) == std::vector<std::string>{"t2-runB"}));
        EXPECT((pickPreviousRuns(dirs, "t1-runA", 2) == std::vector<std::string>{"loose"}));
        EXPECT(pickPreviousRuns(dirs, "t3-runC", 0).empty() && pickPreviousRuns({}, "x", 2).empty());
    }

    // --- shortening: the middle of a text, and the order of the cuts.
    {
        std::string lines;
        for (int i = 1; i <= 1000; ++i) lines += "row " + std::to_string(i) + "\n";
        const std::string cut = cutMiddle(lines, 200, 300);
        EXPECT(cut.rfind("row 1\n", 0) == 0 && has(cut, "left out here (the middle of the log)") && cut.size() < lines.size() / 5 && cut.size() > 9 && cut.compare(cut.size() - 9, 9, "row 1000\n") == 0);
        EXPECT(cutMiddle("short\n", 100, 100) == "short\n");

        const std::size_t mb = 1024 * 1024;
        const std::vector<ReportFile> start = {{"report.txt", "the report\n"},
                                               {"system.txt", "system facts\n"},
                                               {"previous-1/launcher.log", bigLog("prev1", mb)},
                                               {"previous-2/launcher.log", bigLog("prev2", mb)},
                                               {"run/d1-responder.log", bigLog("server", 3 * mb)},
                                               {"run/emulator.log", bigLog("emu", 6 * mb)},
                                               {"launcher/destiny-launcher.log", "launcher\n"}};
        const std::size_t total = zipSize(start);
        const std::string emuOriginal = start[5].bytes, serverOriginal = start[4].bytes;

        // fits: untouched
        const StagedTrim same = trimReportFilesStaged(start, total);
        EXPECT(same.fits && same.dropped.empty() && same.shortened.empty() && same.files.size() == start.size() && same.files[0].bytes == "the report\n");

        // 1. the previous runs go first, the older one first
        const StagedTrim a = trimReportFilesStaged(start, total - mb / 2);
        EXPECT(a.fits && a.dropped == std::vector<std::string>{"previous-2/launcher.log"} && a.shortened.empty() && zipSize(a.files) <= total - mb / 2);
        EXPECT(has(a.files[0].bytes, "Left out to keep the report") && has(a.files[0].bytes, "previous-2/launcher.log") && a.files[0].bytes.rfind("the report\n", 0) == 0);
        const StagedTrim b = trimReportFilesStaged(start, total - mb * 3 / 2);
        EXPECT(b.fits && (b.dropped == std::vector<std::string>{"previous-2/launcher.log", "previous-1/launcher.log"}) && b.shortened.empty());

        // 2. then the beginnings of the server logs; the emulator log is not touched yet
        const StagedTrim c = trimReportFilesStaged(start, total - 4 * mb);
        EXPECT(c.fits && c.dropped.size() == 2 && c.shortened.size() == 1 && has(c.shortened[0], "run/d1-responder.log") && has(c.shortened[0], "beginning"));
        std::string server, emu;
        for (const ReportFile& f : c.files) {
            if (f.name == "run/d1-responder.log") server = f.bytes;
            if (f.name == "run/emulator.log") emu = f.bytes;
        }
        EXPECT(!server.empty() && server.size() < serverOriginal.size() / 2 && has(server, "earlier lines left out") && server.substr(server.size() - 40) == serverOriginal.substr(serverOriginal.size() - 40));
        EXPECT(emu == emuOriginal && zipSize(c.files) <= total - 4 * mb && has(c.files[0].bytes, "Shortened to keep the report"));

        // 3. then the middle of the emulator log: both ends stay, the gap is marked
        const StagedTrim d = trimReportFilesStaged(start, total - 7 * mb);
        std::string emu2, server2;
        for (const ReportFile& f : d.files) {
            if (f.name == "run/emulator.log") emu2 = f.bytes;
            if (f.name == "run/d1-responder.log") server2 = f.bytes;
        }
        EXPECT(d.fits && d.dropped.size() == 2 && d.shortened.size() == 2 && zipSize(d.files) <= total - 7 * mb);
        EXPECT(!emu2.empty() && emu2.size() < emuOriginal.size() && emu2.rfind(emuOriginal.substr(0, 40), 0) == 0 && has(emu2, "left out here (the middle of the log)") &&
               emu2.substr(emu2.size() - 40) == emuOriginal.substr(emuOriginal.size() - 40));
        EXPECT(server2.size() < 80 * 1024 && has(d.files[0].bytes, "run/emulator.log") && has(d.files[0].bytes, "the start and the end are both kept"));

        // 4. last of all the largest file whole (the same rule as before); report.txt is never dropped
        const StagedTrim e = trimReportFilesStaged(start, 150 * 1024);
        EXPECT(e.files.size() >= 1 && e.files[0].name == "report.txt" && zipSize(e.files) <= 150 * 1024 + 4096 && !e.dropped.empty());
        const StagedTrim tiny = trimReportFilesStaged({{"report.txt", std::string(2000, 'r')}}, 100);
        EXPECT(!tiny.fits && tiny.files.size() == 1);
        // no report.txt: nothing to annotate, still shortened
        const StagedTrim none = trimReportFilesStaged({{"previous-1/a.log", bigLog("p", mb)}, {"run/emulator.log", "x\n"}}, 1000);
        EXPECT(none.dropped.size() == 1 && none.files.size() == 1 && none.files[0].name == "run/emulator.log");
    }

    // --- the play trace (playtrace.txt): on the allow-list, and the first thing cut when the report is too large: its first 2 MB and last 8 MB stay.
    {
        for (const char* ok : {"playtrace.txt", "boot/playtrace.txt", "run\\boot\\PLAYTRACE.TXT"}) EXPECT(reportFileAllowed(ok));
        for (const char* bad : {"playtrace.txt.bak", "old-playtrace.txt", "playtrace.bin", "frames/playtrace.txt"}) EXPECT(!reportFileAllowed(bad));
        EXPECT(isPlaytraceName("run/playtrace.txt") && isPlaytraceName("playtrace.txt") && isPlaytraceName("run-sibling/play-1/playtrace.txt"));
        EXPECT(!isPlaytraceName("run/playtrace.txt.bak") && !isPlaytraceName("run/emulator.log"));

        // cutPlaytrace: the marker line, at line breaks, counting what was left out.
        const std::string small = "a\nb\nc\nd\ne\n";
        EXPECT(cutPlaytrace(small, 100, 100) == small && cutPlaytrace(small, 5, 5) == small);  // not longer than head + tail
        EXPECT(cutPlaytrace(small, 4, 4) == "a\nb\nE 0 note trimmed 2 bytes\nd\ne\n");
        EXPECT(cutPlaytrace("a\nb\nc\nd\ne\nf\n", 5, 5) == "a\nb\nE 0 note trimmed 4 bytes\ne\nf\n");  // a line cut in two at either end goes ("c", "d")
        EXPECT(joinPlaytraceEnds("a\nb", "x\ny\n", 100, false) == "a\nE 0 note trimmed 96 bytes\ny\n");  // the tail piece began inside a line
        EXPECT(joinPlaytraceEnds("a\n", "x\ny\n", 10, true) == "a\nE 0 note trimmed 4 bytes\nx\ny\n");

        // The marker carries the last time of the kept start (S or E line), so the trace never goes back in time.
        EXPECT(joinPlaytraceEnds("# h\nS 100 1\nE 250 state x\nS 300 2\n", "S 900 9\n", 500, true) == "# h\nS 100 1\nE 250 state x\nS 300 2\nE 300 note trimmed 458 bytes\nS 900 9\n");
        EXPECT(joinPlaytraceEnds("S 12 1\nS 4", "S 900 9\n", 100, true) == "S 12 1\nE 12 note trimmed 85 bytes\nS 900 9\n");  // a partial last line goes first
        EXPECT(joinPlaytraceEnds("# h\nS x 1\nS 1x 2\n", "S 9\n", 100, true) == "# h\nS x 1\nS 1x 2\nE 0 note trimmed 79 bytes\nS 9\n");  // no usable time: 0

        const std::size_t mb = 1024 * 1024;
        const std::string header = "# d1-playtrace 1\n# start_utc 2030-01-01T00:00:00.000Z\n";
        const std::string last = "E 123456 stop clean\n";
        const std::string trace = header + bigLog("S", 12 * mb) + last;
        const std::string cut = cutPlaytrace(trace);
        const std::string marker = "E 0 note trimmed ";
        EXPECT(cut.size() < 10 * mb + 4096 && cut.size() > 10 * mb - 4096);
        EXPECT(cut.rfind(header, 0) == 0 && cut.size() > last.size() && cut.compare(cut.size() - last.size(), last.size(), last) == 0);  // the start and the end of the run
        const std::size_t at = cut.find(marker);
        EXPECT(at != std::string::npos && at > 2 * mb - 4096 && at <= 2 * mb && cut[at - 1] == '\n');
        if (at != std::string::npos) {
            const std::size_t lineEnd = cut.find('\n', at);
            const std::string line = cut.substr(at, lineEnd - at + 1);
            EXPECT(line.size() > marker.size() + 7 && line.compare(line.size() - 7, 7, " bytes\n") == 0);
            const std::size_t n = static_cast<std::size_t>(std::stoull(line.substr(marker.size())));
            EXPECT(n + (cut.size() - line.size()) == trace.size());  // the number is exactly what is missing
        }

        // In the staged trim it is stage 0: nothing else is touched while cutting the trace is enough.
        const std::vector<ReportFile> start = {{"report.txt", "the report\n"},
                                               {"previous-1/launcher.log", bigLog("prev1", mb)},
                                               {"run/d1-responder.log", bigLog("server", mb)},
                                               {"run/playtrace.txt", trace},
                                               {"run/emulator.log", bigLog("emu", mb)}};
        const std::size_t total = zipSize(start);
        const StagedTrim same = trimReportFilesStaged(start, total);
        EXPECT(same.fits && same.dropped.empty() && same.shortened.empty() && same.files[3].bytes == trace);  // fits: the trace is whole
        const StagedTrim t = trimReportFilesStaged(start, total - mb);
        EXPECT(t.fits && t.dropped.empty() && t.shortened.size() == 1 && has(t.shortened[0], "run/playtrace.txt"));
        EXPECT(t.files.size() == start.size() && t.files[1].bytes == start[1].bytes && t.files[2].bytes == start[2].bytes && t.files[4].bytes == start[4].bytes);
        EXPECT(t.files[3].bytes == cut && zipSize(t.files) <= total - mb);
        EXPECT(has(t.files[0].bytes, "Shortened to keep the report") && has(t.files[0].bytes, "run/playtrace.txt"));
        // A trace that is already within 10 MB is not touched; the other cuts then follow in their order.
        const std::vector<ReportFile> modest = {{"report.txt", "r\n"}, {"previous-1/launcher.log", bigLog("prev1", mb)}, {"run/playtrace.txt", header + bigLog("S", 3 * mb) + last}};
        const StagedTrim m = trimReportFilesStaged(modest, zipSize(modest) - mb / 2);
        EXPECT(m.fits && m.dropped == std::vector<std::string>{"previous-1/launcher.log"} && m.shortened.empty() && m.files.size() == 2 && m.files[1].name == "run/playtrace.txt" && m.files[1].bytes == modest[2].bytes);
    }

    // --- nothing secret reaches the zip: a key and an address planted in every new source are hidden by the redaction every file goes through.
    {
        Redaction hide;
        hide.paths = {{"D:\\Fake" "Home\\someone", "%USERPROFILE%"}};
        hide.names = {{"someone", "%USERNAME%"}};
        hide.secrets = {kAddress, "a-secret-that-has-no-shape"};
        const std::string plant = "begin " + kKey + " middle " + kAddress + " " + std::string("a-secret-that-has-no-shape") + " path D:\\Fake" "Home\\someone\\x end\n";
        std::vector<ReportFile> sources;
        for (const char* name : {"run/boot.console", "run/boot.err", "run/plan.txt", "run/receipt.json", "run/listeners.txt", "run/servers-stopped.txt", "run/boot-refused.txt",
                                 "run/emulator.env", "run/server.env", "run/boot/server-environment.txt", "run/boot/relay-session.txt", "run/boot/guest-files/x/crash_info.txt",
                                 "run/boot/emulator-exit.log", "run/emulator.log", "run-sibling/play-1/launcher.log", "run-sibling/play-1.console",
                                 "previous-1/launcher.log", "previous-1/boot/boot.err", "previous-2/emulator.log", "run/settings-play-1.env", "launcher/destiny-launcher-events.log",
                                 "launcher/destiny-launcher-events.prev.log", "launcher/destiny-launcher.log", "run/playtrace.txt", "run-sibling/play-1/playtrace.txt"}) {
            EXPECT(reportFileAllowed(std::string(name).substr(std::string(name).find('/') + 1)));  // every new source is on the allow-list
            sources.push_back({name, plant});
        }
        // the facts: system.txt with the key as a launcher.env value, windows-events.txt with the address in a record, the summary with it in the script's words
        SystemFacts f;
        f.settings = knownKnobLines({{"D1_FULLSCREEN", kKey}, {"D1_SERVERS", "hosted"}});
        f.mode = Val::fail("planted " + kKey + " " + kAddress);
        sources.push_back({"system.txt", formatSystemText(f)});
        WinEvent w;
        w.channel = "Application";
        w.id = 1000;
        w.provider = "Application Error";
        w.timeUtc = "2026-12-07T00:00:00Z";
        w.data = "Destiny.exe | " + plant;
        sources.push_back({"windows-events.txt", formatWindowsEvents({w}, plant)});
        EmulatorExit x;
        x.exited = true;
        x.meaning = kKey + " " + kAddress;
        SessionFacts sf;
        sf.lastOutcome = "see " + kAddress;
        const std::string summary = buildSummaryText("Tester release " + kKey, sf, x);

        std::vector<ReportFile> hidden;
        for (const ReportFile& s : sources) hidden.push_back({s.name, redactUserPaths(s.bytes, hide)});
        std::vector<ReportFile> files;
        std::vector<std::string> names;
        for (const ReportFile& h : hidden) names.push_back(h.name);
        files.push_back({"report.txt", buildReportText("L " + kKey, "release " + kAddress, {}, names, hide, {"note " + kAddress}, summary)});
        for (ReportFile& h : hidden) files.push_back(std::move(h));
        const StagedTrim trimmed = trimReportFilesStaged(files, 40 * 1024);  // the cut report is hidden too
        const std::string zip = plainOf(trimmed.files);  // (the zip itself is deflated)
        EXPECT(!zip.empty() && !has(zip, kKey) && !has(zip, kAddress) && !has(zip, "relay.example.test") && !has(zip, "a-secret-that-has-no-shape") && !has(zip, "someone"));
        EXPECT(has(zip, "(hidden)") && has(zip, "%USERPROFILE%"));
        const std::string whole = plainOf(files);
        EXPECT(!has(whole, kKey) && !has(whole, kAddress) && !has(whole, "a-secret-that-has-no-shape") && has(whole, "summary:"));
    }

    // --- known fatal lines of the emulator log: each entry found or not, both present (the specific one first), the quoted line hidden.
    {
        const std::string sku = "[Lib.Kernel] <Error> networking:sku_manager: failed to validate signature\n";
        const std::string ud2 = "[Core] <Critical> the guest's own fatal-error ud2: it ended itself\n";
        const std::string other = "[Core] <Info> nothing of note here\n";
        EXPECT(fatalLinesText("").empty() && fatalLinesText(other + other).empty());

        const std::string one = fatalLinesText(other + sku + other);
        EXPECT(has(one, "sku_config.txt in your game folder is damaged or missing (the game checks its signature and closes itself about 6 seconds in).") && has(one, "a good copy is 440 bytes.") && !has(one, "processor"));
        EXPECT(has(one, "log line: [Lib.Kernel] <Error> networking:sku_manager: failed to validate signature") && !has(one, "stopped itself after an error"));

        const std::string two = fatalLinesText(other + ud2);
        EXPECT(has(two, "The game stopped itself after an error.") && !has(two, "closed itself after a fatal error of its own") && has(two, "log line: [Core] <Critical> the guest's own fatal-error ud2"));
        EXPECT(!has(two, "sku_config.txt"));

        // both present, in either order in the log: the specific one first, the generic one second
        for (const std::string& log : {other + ud2 + sku, other + sku + ud2}) {
            const std::string both = fatalLinesText(log);
            const std::size_t a = both.find("sku_config.txt"), b = both.find("stopped itself after an error");
            EXPECT(a != std::string::npos && b != std::string::npos && a < b);
            EXPECT(both.size() > 2 && both.compare(both.size() - 2, 2, "\n\n") == 0);  // ends with a blank line
        }

        // a long or odd line is quoted on one line, shortened; and the report's redaction hides a key or a path in it
        const std::string noisy = "[Lib] sku_manager noise\r\n[Lib.Kernel] networking:sku_manager: failed to validate signature " + kKey + " D:\\Fake" "Home\\someone\\game " + std::string(600, 'z') + "\r\n";
        const std::string q = fatalLinesText(noisy);
        EXPECT(has(q, "failed to validate signature") && q.find('\r') == std::string::npos && q.size() < 1200);
        Redaction hide;
        hide.paths = {{"D:\\Fake" "Home\\someone", "%USERPROFILE%"}};
        hide.names = {{"someone", "%USERNAME%"}};
        const std::string hidden = redactUserPaths(q, hide);
        EXPECT(!has(hidden, kKey) && !has(hidden, "someone") && has(hidden, "(hidden)"));

        // it sits in the summary block of report.txt, under what the script and the emulator said
        const std::string report = buildReportText("L", "release", {}, {"system.txt"}, hide, {}, buildSummaryText("L", SessionFacts{}, EmulatorExit{}) + fatalLinesText(sku + ud2));
        EXPECT(has(report, "known fatal line:") && report.find("sku_config.txt") < report.find("stopped itself after an error"));
    }

    // --- the failure dialog says the real reason: the table's words (never the log line), a hosted emulator refusal, and today's texts otherwise.
    {
        const std::string sku = "[Lib.Kernel] <Error> networking:sku_manager: failed to validate signature\n";
        const std::string ud2 = "[Core] <Critical> the guest's own fatal-error ud2: it ended itself\n";
        const std::string fixed = "Destiny could not start on our servers. Please send us a crash report, so we can see why.";
        const std::string refusal = "The game's emulator ended after 12 seconds with exit code 3221225477.\nmore detail on a second line\n";
        const std::vector<std::string> none;

        // hosted: the emulator's refusal line is shown (first line only) with a sentence asking for a bug report; another refusal is not
        const std::string said = windowFailureText(refusal, "", "", "log.txt", true, true, none);
        EXPECT(said == "The game's emulator ended after 12 seconds with exit code 3221225477.\nPlease send us a bug report, so we can see why.");
        EXPECT(!has(said, "second line"));
        EXPECT(windowFailureText("Refusing to start: something else\n", "", "", "log.txt", true, true, none) == fixed);
        EXPECT(windowFailureText(" The game's emulator ended", "", "", "log.txt", true, true, none) == fixed);  // exact start only
        EXPECT(windowFailureText("", "", "", "log.txt", true, true, none) == fixed);
        EXPECT(emulatorRefusalLine("The game's emulator " + std::string(500, 'x'), none).size() == 300);  // capped

        // Setup opens behind the failure dialog in tester mode, unless the emulator itself ended
        EXPECT(setupOpensAfterFailure(true, "Refusing to start: the lab adapter was not found.\n", ""));
        EXPECT(setupOpensAfterFailure(true, "", "boot.err text"));
        EXPECT(!setupOpensAfterFailure(true, "", "") && !setupOpensAfterFailure(false, "Refusing to start: x\n", "e"));
        EXPECT(!setupOpensAfterFailure(true, "The game's emulator ended after 12 seconds with exit code 3.\n", "") &&
               !setupOpensAfterFailure(true, "The game's emulator ended after 12 seconds with exit code 3.\n", "boot.err text") &&
               !setupOpensAfterFailure(true, "\xEF\xBB\xBFThe game's emulator ended.\n", ""));
        EXPECT(setupOpensAfterFailure(true, " The game's emulator ended", "") && setupOpensAfterFailure(true, "The game's emulatorX", ""));

        // a line with a planted key, address or user path is never shown (the fixed text stands)
        const std::vector<std::string> bads = {"The game's emulator ended; key " + kKey, "The game's emulator ended, see " + kAddress,
                                               std::string("The game's emulator ended; log in D:\\Fake" "Home\\someone\\x")};
        for (const std::string& bad : bads) {
            EXPECT(windowFailureText(bad + "\n", "", "", "log.txt", true, true, none) == fixed);
            EXPECT(windowFailureText(bad + "\n", "", "", "log.txt", true, true, {kAddress}) == fixed);
        }
        // a secret this process knows, even without a shape, is not shown either
        EXPECT(windowFailureText("The game's emulator ended; token a-secret-that-has-no-shape\n", "", "", "log.txt", true, true, {"a-secret-that-has-no-shape"}) == fixed);

        // a known fatal line: the table's explanation alone, in hosted and local mode, never the log line (a planted key stays out)
        const std::string noisy = "[Lib.Kernel] " + kKey + " " + kAddress + " D:\\Fake" "Home\\someone\\g networking:sku_manager: failed to validate signature\n";
        for (const bool hostedMode : {true, false}) {
            const std::string t = windowFailureText(refusal, "", "disk full", "log.txt", true, hostedMode, none, noisy);
            EXPECT(t == fatalExplanation(noisy) && has(t, "sku_config.txt") && has(t, "Copy it again from your own dump in binary mode"));
            EXPECT(!has(t, kKey) && !has(t, kAddress) && !has(t, "someone") && !has(t, "Kernel") && !has(t, "disk full"));
        }
        // specific before generic, in either order in the log
        for (const std::string& log : {ud2 + sku, sku + ud2}) EXPECT(windowFailureText("", "", "", "log.txt", true, true, none, log) == fatalExplanation(log) && has(fatalExplanation(log), "sku_config.txt"));
        EXPECT(has(windowFailureText("", "", "", "log.txt", true, false, none, ud2), "The game stopped itself after an error."));
        // specific only: the generic entry alone gives nothing, the specific one still does
        EXPECT(fatalExplanation(ud2, true).empty() && fatalExplanation(sku + ud2, true) == fatalExplanation(sku) && fatalExplanation(ud2) == "The game stopped itself after an error.");
        EXPECT(fatalExplanation("[Core] <Critical> crash: mnemonic: ud2 at 0x0\n") == "The game stopped itself after an error.");
        EXPECT(fatalExplanation("[Core] <Critical> illegal instruction, mnemonic: vpermd\n").empty());

        // the game's window opened and the emulator ended on its own: "The game closed unexpectedly"
        EXPECT(unexpectedCloseText(true, 0, 30, "").empty());                    // a normal close
        EXPECT(unexpectedCloseText(false, 0xFFFFFFFFul, 30, "").empty());        // unreadable code
        EXPECT(unexpectedCloseText(false, 0, -1, "").empty());
        EXPECT(unexpectedCloseText(true, 0xFFFFFFFFul, 13, "") ==
               "The game closed by itself 13 s after it started (exit code 0xFFFFFFFF).\n"
               "If you closed it yourself, you can ignore this. Otherwise please send us a bug report, so we can see why.");
        EXPECT(has(unexpectedCloseText(true, 0xC0000005ul, 13, ""), "(exit code 0xC0000005: access violation)"));
        EXPECT(has(unexpectedCloseText(true, 3, 119.4, ""), "119 s after it started") && has(unexpectedCloseText(true, 3, 0.2, ""), "0 s after it started"));
        EXPECT(has(unexpectedCloseText(true, 3, 120, ""), "2 minutes after it started") && has(unexpectedCloseText(true, 3, 1800, ""), "30 minutes after it started"));
        EXPECT(has(unexpectedCloseText(true, 3, -1, ""), "The game closed by itself (exit code 0x00000003).") && !has(unexpectedCloseText(true, 3, -1, ""), " s "));
        // the generic fatal line's sentence is added before the advice
        const std::string withLine = unexpectedCloseText(true, 0xFFFFFFFFul, 13, fatalExplanation(ud2));
        EXPECT(has(withLine, "(exit code 0xFFFFFFFF).\nThe game stopped itself after an error.\nIf you closed it yourself"));
        EXPECT(unexpectedCloseText(true, 0, 13, fatalExplanation(ud2)).empty());  // code 0: nothing, whatever the log says

        // nothing found: today's texts, unchanged
        const std::string quiet = "[Core] <Info> nothing of note\n";
        EXPECT(windowFailureText("", "", "relay hosted vps line", "log.txt", true, true, none, quiet) == fixed);
        EXPECT(windowFailureText("", "", "disk full", "log.txt", true, false, none, quiet) == windowFailureText("", "", "disk full", "log.txt", true, false, none));
        EXPECT(windowFailureText("", "", "disk full", "log.txt", true, false, none, quiet).find("disk full") != std::string::npos);
    }

    // --- emulator-exit.log lines the script could not fill in: "code=? hex=? ... meaning=the exit code could not be read".
    {
        const EmulatorExit x = parseEmulatorExitLog("started 2026-12-07T00:00:00Z pid=5\nexited 2026-12-07T00:00:09Z pid=5 after=9.0 code=? hex=? window=yes meaning=the exit code could not be read\n");
        EXPECT(x.started && x.exited && !x.haveCode && x.meaning == "the exit code could not be read");
        const std::string s = buildSummaryText("L", SessionFacts{}, x);
        EXPECT(has(s, "emulator exit code: not readable") && has(s, "the exit code could not be read") && !has(s, "code=0") && !has(s, "has a start but no end"));
    }

    // --- UTF-16 logs are converted to UTF-8 before the redaction sees them; a UTF-8 byte order mark does not hide the first line.
    {
        const auto utf16 = [](const std::string& ascii, bool bigEndian, bool bom) {
            std::string out;
            if (bom) out += bigEndian ? std::string("\xFE\xFF", 2) : std::string("\xFF\xFE", 2);
            for (const char c : ascii) {
                if (bigEndian) {
                    out.push_back('\0');
                    out.push_back(c);
                } else {
                    out.push_back(c);
                    out.push_back('\0');
                }
            }
            return out;
        };
        Redaction hide;
        hide.paths = {{"D:\\Fake" "Home\\someone", "%USERPROFILE%"}};
        hide.names = {{"someone", "%USERNAME%"}};
        const std::string plain = "first line " + kKey + " path D:\\Fake" "Home\\someone\\x name someone end\n";
        for (const bool big : {false, true}) {
            for (const bool bom : {true, false}) {
                const std::string raw = utf16(plain, big, bom);
                EXPECT(looksUtf16(raw) && toUtf8Text(raw) == plain);
                EXPECT(!has(raw, "d1t_"));  // the bytes as they are hold no readable key: the redaction would find nothing
                const std::string red = redactUserPaths(toUtf8Text(raw), hide);
                EXPECT(!has(red, kKey) && !has(red, "someone") && !has(red, "d1t_") && has(red, "(hidden)") && has(red, "%USERPROFILE%"));
            }
        }
        // a surrogate pair becomes one 4-byte character; a lone one the replacement character
        EXPECT(toUtf8Text(std::string("\xFF\xFE" "a\0" "\x3D\xD8\x00\xDE" "b\0", 10)) == "a\xF0\x9F\x98\x80" "b");
        EXPECT(toUtf8Text(std::string("\xFF\xFE" "a\0" "\x3D\xD8" "b\0", 8)) == "a\xEF\xBF\xBD" "b");
        // UTF-8 with a byte order mark: the mark goes, and the first line is redacted like any other
        const std::string withBom = "\xEF\xBB\xBF" "someone said hi\n";
        EXPECT(toUtf8Text(withBom) == "someone said hi\n" && redactUserPaths(toUtf8Text(withBom), hide) == "%USERNAME% said hi\n");
        // anything else is returned as it is (a few NUL bytes in text are not UTF-16)
        EXPECT(toUtf8Text("plain text\n") == "plain text\n" && toUtf8Text(std::string("ab\0cd", 5)) == std::string("ab\0cd", 5) && toUtf8Text("").empty());
        EXPECT(!looksUtf16("plain text that is long enough to look at") && !looksUtf16(""));
        // the file's head decides for its tail: a tail that is mostly CJK text has no zero bytes to show it is UTF-16, so on its own it
        // would be taken for bytes and its user name would stay unreadable to the redaction
        const std::string head = utf16(std::string(300, 'a') + "\n", false, true);
        std::string tail;
        for (int i = 0; i < 60; ++i) tail += std::string("\xE5\x65\x2C\x67\x9E\x8A", 6);  // three CJK characters, little endian
        tail += utf16(" someone says hi\n", false, false);
        EXPECT(sniffEncoding(head) == TextEncoding::Utf16LE && sniffEncoding(tail) == TextEncoding::Utf8);
        EXPECT(!has(toUtf8Text(tail), "someone"));  // alone, the tail is taken for bytes
        const std::string viaHead = toUtf8Text(tail, sniffEncoding(head));
        EXPECT(has(viaHead, "someone says hi") && has(viaHead, "\xE6\x97\xA5\xE6\x9C\xAC\xE8\xAA\x9E"));
        const std::string hiddenTail = redactUserPaths(viaHead, hide);
        EXPECT(!has(hiddenTail, "someone") && has(hiddenTail, "%USERNAME% says hi"));
        EXPECT(sniffEncoding(utf16("x", true, true)) == TextEncoding::Utf16BE && toUtf8Text("abc", TextEncoding::Utf8) == "abc");
        // the order given wins over what the bytes look like, and a mark of the same order at the start is dropped once
        EXPECT(toUtf8Text(utf16("ab", true, true), TextEncoding::Utf16BE) == "ab" && toUtf8Text(utf16("ab", false, false), TextEncoding::Utf16LE) == "ab");
    }

    // --- keys glued to each other or to other text are each hidden whole (no "_<body>" is left behind).
    {
        const std::string glued = std::string(37, 'x') + kKey + std::string(37, 'x') + kKey + std::string(5, 'y') + kKey + "\n";
        const std::string out = redactUserPaths(glued, Redaction());
        EXPECT(out == std::string(37, 'x') + "(hidden)(hidden)(hidden)\n");
        EXPECT(redactUserPaths(kKey + kKey, Redaction()) == "(hidden)(hidden)" && redactUserPaths("a" + kKey + "b", Redaction()) == "a(hidden)");
    }

    // --- paths written with encoded separators, colons and blanks, a file: URL or doubled backslashes are hidden too.
    {
        Redaction hide;
        hide.paths = {{"D:\\Fake" "Home\\someone", "%USERPROFILE%"}, {"D:\\Fake Home\\some one", "%DOCUMENTS%"}};
        hide.names = {{"someone", "%USERNAME%"}, {"MYPC-1", "%COMPUTERNAME%"}, {"some one", "%USERNAME%"}};
        hide.secrets = {kAddress};
        for (const char* text : {"D%3A%5CFakeHome%5Csomeone%5Cx.log", "d%3a%5cfakehome%5csomeone%5cx.log", "D:%2FFakeHome%2Fsomeone%2Fx.log", "D%3A%2FFakeHome%2fsomeone",
                                 "file:///D:/FakeHome/someone/x.log", "file:///D%3A/FakeHome/someone/x.log", "D:\\\\FakeHome\\\\someone\\\\x.log",
                                 "{\"p\":\"D:\\\\FakeHome\\\\someone\\\\x\"}", "see D:/FakeHome/someone and more"}) {
            const std::string out = redactUserPaths(text, hide);
            EXPECT(!has(out, "someone") && !has(out, "FakeHome") && !has(out, "fakehome") && has(out, "%USERPROFILE%"));
        }
        const std::string spaced = redactUserPaths("D%3A%5CFake%20Home%5Csome%20one%5Cdoc.txt and D:\\Fake Home\\some one\\a", hide);
        EXPECT(!has(spaced, "some%20one") && !has(spaced, "Fake%20Home") && !has(spaced, "some one") && has(spaced, "%DOCUMENTS%"));
        // another user's folder, written encoded
        for (const char* text : {"C%3A%5CUs" "ers%5Cjane%20doe%5CDesktop%5Cx", "file:///C:/Us" "ers/jane/x", "c%3a%2fus" "ers%2fjane"}) {
            const std::string out = redactUserPaths(text, hide);
            EXPECT(!has(out, "jane") && has(out, "%USERPROFILE%"));
        }
        // a bare name next to an encoded separator, the PC name in a UNC path (plain and encoded)
        EXPECT(!has(redactUserPaths("a%5Csomeone%5Cb", hide), "someone"));
        EXPECT(!has(redactUserPaths("\\\\mypc-1\\share and %5C%5CMYPC-1%5Cshare", hide), "mypc") && !has(redactUserPaths("\\\\mypc-1\\share and %5C%5CMYPC-1%5Cshare", hide), "MYPC"));
        // the address, written with an encoded scheme separator
        EXPECT(!has(redactUserPaths("to wss%3A%2F%2Frelay.example.test%2Fsession%2Fabc123 now", hide), "relay.example.test"));
        // names that only look alike stay
        EXPECT(redactUserPaths("D:\\Fake" "Home\\someone2\\x", hide).find("someone2") != std::string::npos);
    }

    // --- a tail cut leaves no half of a key behind: the partial first line goes, in a log with blanks and in one without.
    {
        std::string log;
        for (int i = 0; i < 2000; ++i) log += "alpha beta ";
        const std::size_t keyAt = log.size();
        log += kKey + " tail of the single line";
        for (int i = 0; i < 100; ++i) log += " gamma delta";
        const std::size_t cutInKey = keyAt + 10;  // the kept part begins inside the key
        const std::string t = tailBytes(log, log.size() - cutInKey);
        EXPECT(has(t, "earlier lines left out") && has(t, "gamma delta") && !has(t, "ghijkl") && !has(t, "6789abcd") && !has(t, kKey.substr(10)));
        EXPECT(!has(redactUserPaths(t, Redaction()), "mnopqr"));

        // no blank anywhere: the first 4096 bytes go
        const std::string solid = std::string(10000, 'z') + kKey + std::string(10000, 'y');
        const std::string t2 = tailBytes(solid, solid.size() - (10000 + 10));
        EXPECT(has(t2, "earlier lines left out") && !has(t2, "ghijkl") && has(t2, "yyyyyyyy") && t2.size() < solid.size() - 10000 - 10 - 4000 + 200);

        // the cut falls right after a line end: nothing is partial, nothing more is dropped
        EXPECT(has(tailBytes("aaa\nbbb ccc\n", 8), "bbb ccc\n") && !has(tailBytes("aaa\nbbb ccc\n", 8), "aaa"));
        EXPECT(dropFirstPartialLine("par\nrest\n") == "rest\n" && dropFirstPartialLine("tok rest") == "rest" && dropFirstPartialLine("onetoken").empty() && dropFirstPartialLine("").empty());
        EXPECT(dropFirstPartialLine(std::string(10000, 'q')).size() == 10000 - 4096);

        // the shortened line of a fatal-line quote is hidden before it is cut to 400 characters
        const std::string look = "networking:sku_manager: failed to validate signature";
        const std::string longLine = look + " " + std::string(325, 'y') + " " + kKey + " end\n";  // the key straddles the 400-character mark
        const std::string quoted = fatalLinesText(longLine, Redaction());
        EXPECT(has(quoted, "(hidden)") && !has(quoted, "0123456789abcdefg") && !has(quoted, "d1t_") && has(quoted, "failed to validate signature"));
        const std::string far = fatalLinesText(std::string(5000, 'p') + " " + look + " " + kKey + "\n", Redaction());  // the look text is far into the line
        EXPECT(has(far, "failed to validate signature") && !has(far, "0123456789abcdefg") && far.size() < 1200);
    }

    // --- server addresses the exact-value hiding cannot know: URLs, hosts that stood in one, and resolved addresses with a port.
    {
        std::vector<ReportFile> files = {
            {"run/relay.err.log", "relay connect failed: https://relay.example.test:8443/v1/x?y=1 (os error)\nconnect to 203.0.113.9:443 refused\n"
                                  "loopback http://127.0.0.1:9000/ and http://localhost:80 and ws://localhost:1234 and [::1] stay\n"
                                  "ours https://d1reimagined.com/a and https://github.com/someone/x stay\nuser http://bob:pw@elsewhere.example.test/z end\n"
                                  "plain ws://other.example.test/s and Wss%3A%2F%2Fenc.example.test%2Fq done\n"},
            {"run/boot.console", "resolving relay.example.test ... host Relay.Example.Test:8443 again; relay.example.testing is another; (relay.example.test)\n"},
            {"launcher/destiny-launcher.log", "address 203.0.113.9 resolved, 203.0.113.99 is not it\n"},
            {"emulator/shad_log.txt", "connect relay.example.test and https://game.example.test/x and 203.0.113.9:443\n"},
            {"previous-1/emulator.log", "https://game.example.test/y relay.example.test\n"},
        };
        hideServerAddresses(files);
        const std::string& relayErr = files[0].bytes;
        EXPECT(!has(relayErr, "relay.example.test") && !has(relayErr, "8443") && !has(relayErr, "203.0.113.9") && !has(relayErr, "elsewhere") && !has(relayErr, "bob") && !has(relayErr, "other.example"));
        EXPECT(!has(relayErr, "enc.example.test"));
        EXPECT(has(relayErr, "http://127.0.0.1:9000/") && has(relayErr, "http://localhost:80") && has(relayErr, "ws://localhost:1234") && has(relayErr, "[::1]"));
        EXPECT(has(relayErr, "https://d1reimagined.com/a") && has(relayErr, "https://github.com/someone/x"));
        EXPECT(has(relayErr, "(hidden)") && has(relayErr, "relay connect failed: "));
        EXPECT(files[1].bytes == "resolving (hidden) ... host (hidden) again; relay.example.testing is another; ((hidden))\n");
        EXPECT(!has(files[2].bytes, "203.0.113.9 ") && has(files[2].bytes, "203.0.113.99"));
        // the emulator's logs are hidden like the others: hosts and addresses
        EXPECT(files[3].bytes == "connect (hidden) and (hidden) and (hidden)\n" && files[4].bytes == "(hidden) (hidden)\n");
        EXPECT(serverAddressesApplyTo("run/emulator.log") && serverAddressesApplyTo("previous-1/boot/emulator.log") && serverAddressesApplyTo("emulator/shad_log.txt") &&
               serverAddressesApplyTo("run/relay.log") && serverAddressesApplyTo("run/boot.console") && serverAddressesApplyTo("launcher/destiny-launcher.log"));
        // nothing to hide: nothing changes
        std::vector<ReportFile> calm = {{"run/relay.log", "d1-relay: ready session=s-1 slot=2 from http://localhost:8080\n"}};
        hideServerAddresses(calm);
        EXPECT(calm[0].bytes == "d1-relay: ready session=s-1 slot=2 from http://localhost:8080\n");
    }

    // --- the names of the zip entries are redacted like their contents.
    {
        Redaction hide;
        hide.paths = {{"D:\\Fake" "Home\\someone", "%USERPROFILE%"}};
        hide.names = {{"someone", "%USERNAME%"}};
        std::vector<ReportFile> files = {{"run-sibling/someone-1/launcher.log", "x"}, {"run/D%3A%5CFakeHome%5Csomeone%5Cx.log", "y"}, {"run/relay.log", "z"}, {"previous-1/boot/boot.err", "w"}};
        redactFileNames(files, hide);
        EXPECT(files[0].name == "run-sibling/%USERNAME%-1/launcher.log" && !has(files[1].name, "someone") && files[2].name == "run/relay.log" && files[3].name == "previous-1/boot/boot.err");
        EXPECT(files[0].bytes == "x" && files[1].bytes == "y");
        const std::string zip = makeZip(files);
        EXPECT(!has(zip, "someone") && has(zip, "%USERNAME%-1"));
    }

    // --- an online-only file is never opened: the decision from its attributes (the Windows side asks this before every open).
    {
        EXPECT(mayOpenForReport(0x20) && mayOpenForReport(0x80) && mayOpenForReport(0x10) && mayOpenForReport(0));
        EXPECT(!mayOpenForReport(0x1000) && !mayOpenForReport(0x40000) && !mayOpenForReport(0x400000) && !mayOpenForReport(0x400020) && !mayOpenForReport(0x1020));
        EXPECT(!mayOpenForReport(0xFFFFFFFFul));  // not readable at all (missing)
        EXPECT(onlineOnlyNote("previous-1/emulator.log") == "previous-1/emulator.log: online only (stored in the cloud, not on this PC), not read");
    }

    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("diag_tests: all passed");
    return 0;
}
