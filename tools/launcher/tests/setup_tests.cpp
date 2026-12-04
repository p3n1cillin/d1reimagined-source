// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the first-run setup logic (d1l/setup.h): dump-folder pick, paths.json merge, check lines.
// Uses empty stand-in files in a temporary folder; no game files. Run: build.ps1 -Test
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <string>

#include "d1l/json.h"
#include "d1l/setup.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)

namespace fs = std::filesystem;

void touch(const fs::path& p) {
    fs::create_directories(p.parent_path());
    std::ofstream(p, std::ios::binary) << "x";
}
void makeDump(const fs::path& dir) {
    touch(dir / "eboot.bin");
    touch(dir / "sce_sys" / "param.sfo");
}
}  // namespace

int main() {
    using namespace d1l;
    const fs::path tmp = fs::temp_directory_path() / "d1l_setup_tests";
    fs::remove_all(tmp);
    fs::create_directories(tmp);

    // Tester mode: the release's own emulator next to the exe.
    EXPECT(!testerModeAt(tmp / "rel"));
    touch(tmp / "rel" / "bin" / "shadPS4" / "shadPS4.exe");
    EXPECT(testerModeAt(tmp / "rel"));
    EXPECT(!testerModeAt(fs::path()));
    const ReleasePaths rp = releasePaths("C:\\rel");
    EXPECT(rp.shadps4 == "C:/rel/bin/shadPS4" && rp.serverBin == "C:/rel/bin/servers");
    EXPECT(defaultDataRoot("D:\\appdata\\local") == "D:/appdata/local/D1Reimagined" && defaultDataRoot("").empty());

    // Dump pick: the CUSA00219 folder itself, or a parent with exactly one such child.
    makeDump(tmp / "a" / "CUSA00219");
    DumpPick p = pickDumpFolder(tmp / "a" / "CUSA00219");
    EXPECT(p.ok && p.folder == (tmp / "a" / "CUSA00219").generic_string());
    p = pickDumpFolder(tmp / "a");
    EXPECT(p.ok && p.folder == (tmp / "a" / "CUSA00219").generic_string());
    makeDump(tmp / "renamed");  // a folder with eboot.bin, whatever its name
    EXPECT(pickDumpFolder(tmp / "renamed").ok);
    // Parent with none, with two, and an incomplete one.
    fs::create_directories(tmp / "empty");
    p = pickDumpFolder(tmp / "empty");
    EXPECT(!p.ok && !p.error.empty() && p.folder.empty());
    makeDump(tmp / "two" / "CUSA00219");
    fs::create_directories(tmp / "two" / "cusa00219x");
    EXPECT(pickDumpFolder(tmp / "two").ok);  // a different name is not a second match
    makeDump(tmp / "twin" / "CUSA00219");
    fs::create_directories(tmp / "twin" / "sub");
    EXPECT(pickDumpFolder(tmp / "twin").ok);
    touch(tmp / "noparam" / "CUSA00219" / "eboot.bin");
    p = pickDumpFolder(tmp / "noparam");
    EXPECT(!p.ok && p.error.find("param.sfo") != std::string::npos);
    touch(tmp / "noeboot" / "CUSA00219" / "sce_sys" / "param.sfo");
    p = pickDumpFolder(tmp / "noeboot" / "CUSA00219");
    EXPECT(!p.ok && p.error.find("eboot.bin") != std::string::npos);
    EXPECT(!pickDumpFolder(tmp / "does-not-exist").ok);
    EXPECT(!pickDumpFolder(fs::path()).ok);

    // Non-ASCII folders come back as UTF-8, whatever the ANSI code page (u-umlaut = C3 BC, e-acute = C3 A9).
    const fs::path uml = tmp / pathFromUtf8("J\xC3\xBCrgen") / "CUSA00219";
    makeDump(uml);
    p = pickDumpFolder(uml.parent_path());
    EXPECT(p.ok && p.folder.find("J\xC3\xBCrgen/CUSA00219") != std::string::npos);
    EXPECT(pickDumpFolder(pathFromUtf8(p.folder)).ok);  // and round-trips
    const ReleasePaths jose = releasePaths(pathFromUtf8("C:\\Jos\xC3\xA9"));
    EXPECT(jose.shadps4 == "C:/Jos\xC3\xA9/bin/shadPS4" && jose.serverBin == "C:/Jos\xC3\xA9/bin/servers");
    EXPECT(defaultDataRoot("D:\\Jos\xC3\xA9") == "D:/Jos\xC3\xA9/D1Reimagined");
    // Characters no ANSI code page here can hold (Japanese "nihon"): a dump inside, a sibling beside it, and an
    // incomplete dump must neither throw nor garble.
    const std::string nihon = "\xE6\x97\xA5\xE6\x9C\xAC";
    makeDump(tmp / "cjk" / pathFromUtf8(nihon) / "CUSA00219");
    fs::create_directories(tmp / "cjk2" / pathFromUtf8(nihon));
    makeDump(tmp / "cjk2" / "CUSA00219");
    p = pickDumpFolder(tmp / "cjk" / pathFromUtf8(nihon));
    EXPECT(p.ok && p.folder.find(nihon + "/CUSA00219") != std::string::npos);
    EXPECT(pickDumpFolder(tmp / "cjk2").ok);  // scanning a parent whose other child has such a name
    touch(tmp / "cjk3" / pathFromUtf8(nihon) / "CUSA00219" / "eboot.bin");
    p = pickDumpFolder(tmp / "cjk3" / pathFromUtf8(nihon));
    EXPECT(!p.ok && p.error.find(nihon) != std::string::npos);

    // paths.json: new file, and a merge that keeps other keys and their order.
    std::string out, err;
    EXPECT(mergePathsJson("", "D:/data", "E:/CUSA00219", "C:/rel/bin/shadPS4", "C:/rel/bin/servers", out, err));
    Json j;
    EXPECT(Json::parse(out, j, err));
    EXPECT(j.find("root")->asString() == "D:/data" && j.find("game")->asString() == "E:/CUSA00219");
    EXPECT(j.find("shadps4")->asString() == "C:/rel/bin/shadPS4" && j.find("server_bin")->asString() == "C:/rel/bin/servers");
    EXPECT(mergePathsJson("{\"keep\":\"me\",\"root\":\"old\",\"n\":3}", "D:/data", "g", "s", "b", out, err));
    EXPECT(Json::parse(out, j, err));
    EXPECT(j.find("keep")->asString() == "me" && j.find("n")->asInt() == 3 && j.find("root")->asString() == "D:/data");
    EXPECT(j.members().front().first == "keep");
    EXPECT(mergePathsJson("\xEF\xBB\xBF{\"keep\":1}", "r", "g", "s", "b", out, err) && out.find("keep") != std::string::npos);
    // A damaged or foreign file is left alone.
    EXPECT(!mergePathsJson("{\"a\":", "r", "g", "s", "b", out, err) && !err.empty());
    EXPECT(!mergePathsJson("[1,2]", "r", "g", "s", "b", out, err));
    // Backslashes in a value survive as valid JSON.
    EXPECT(mergePathsJson("", "D:\\data", "g", "s", "b", out, err) && Json::parse(out, j, err) && j.find("root")->asString() == "D:\\data");

    // Check lines.
    CheckResult c;
    EXPECT(parseCheckLine("{\"check\":\"game\",\"ok\":false,\"detail\":\"no eboot\",\"fix\":\"pick the folder\"}\r", c));
    EXPECT(c.id == "game" && !c.ok && c.detail == "no eboot" && c.fix == "pick the folder");
    EXPECT(parseCheckLine("  {\"check\":\"pwsh\",\"ok\":true}", c) && c.ok && c.detail.empty() && c.fix.empty());
    EXPECT(!parseCheckLine("", c) && !parseCheckLine("hello", c) && !parseCheckLine("{not json", c));
    EXPECT(!parseCheckLine("{\"ok\":true}", c) && !parseCheckLine("{\"check\":\"x\"}", c) && !parseCheckLine("{\"check\":\"x\",\"ok\":\"yes\"}", c));
    const std::string sample =
        "WARNING: something\n"
        "{\"check\":\"pwsh\",\"ok\":true,\"detail\":\"7.4\",\"fix\":\"\"}\r\n"
        "\n"
        "{\"check\":\"manifest\",\"ok\":false,\"detail\":\"missing\",\"fix\":\"Prepare game data\"}\n"
        "{\"check\":\"network\",\"ok\":false,\"detail\":\"no adapter\",\"fix\":\"run setup\"}";  // no trailing newline
    const auto checks = parseCheckOutput(sample);
    EXPECT(checks.size() == 3 && checks[0].id == "pwsh" && checks[2].id == "network");
    EXPECT(!allChecksPassed(checks, 0) && !allChecksPassed(checks, 1));
    EXPECT(checkFailed(checks, "manifest") && !checkFailed(checks, "pwsh") && !checkFailed(checks, "absent"));
    EXPECT(allChecksPassed(parseCheckOutput("{\"check\":\"a\",\"ok\":true}\n{\"check\":\"b\",\"ok\":true}\n"), 0));
    EXPECT(!allChecksPassed(parseCheckOutput("{\"check\":\"a\",\"ok\":true}\n"), 1));  // the exit code counts too
    EXPECT(!allChecksPassed({}, 0));                                                       // no output is not a pass
    EXPECT(describeCheck(checks[1]).find("Fix: Prepare game data") != std::string::npos);
    EXPECT(describeCheck(checks[0]).find("Fix") == std::string::npos);

    // Offers.
    Offers o = offersFor(checks, true);
    EXPECT(o.prepareData && o.network && !o.installPwsh);
    o = offersFor(parseCheckOutput("{\"check\":\"network\",\"ok\":false}"), true);
    EXPECT(!o.prepareData && o.network);
    o = offersFor({}, false);
    EXPECT(o.installPwsh && !o.prepareData && !o.network);
    o = offersFor(parseCheckOutput("{\"check\":\"pwsh\",\"ok\":false}"), true);
    EXPECT(o.installPwsh);
    EXPECT(std::string(kInstallPwshCommand) == "winget install --id Microsoft.PowerShell");

    // Newer check ids: eboot_elf is fixed by "Prepare game data" too; an unknown id is a plain row with no offer.
    o = offersFor(parseCheckOutput("{\"check\":\"eboot_elf\",\"ok\":false,\"detail\":\"d\",\"fix\":\"f\"}\n{\"check\":\"manifest\",\"ok\":true}"), true);
    EXPECT(o.prepareData && !o.network && !o.installPwsh);
    o = offersFor(parseCheckOutput("{\"check\":\"future_check\",\"ok\":false,\"detail\":\"d\",\"fix\":\"f\"}"), true);
    EXPECT(!o.prepareData && !o.network && !o.installPwsh);
    EXPECT(describeCheck(parseCheckOutput("{\"check\":\"future_check\",\"ok\":false,\"detail\":\"d\",\"fix\":\"f\"}")[0]).find("future_check") != std::string::npos);
    o = offersFor(parseCheckOutput("{\"check\":\"eboot_elf\",\"ok\":true}"), true);
    EXPECT(!o.prepareData);

    // The Setup screen's plain labels; an unknown id is shown as is; passed count.
    EXPECT(plainCheckLabel("pwsh") == "PowerShell 7" && plainCheckLabel("param_sfo") == "Game info (param.sfo)");
    EXPECT(plainCheckLabel("eboot_elf") == "Server executable image" && plainCheckLabel("network") == "Network");
    EXPECT(plainCheckLabel("future_check") == "future_check" && plainCheckLabel("").empty());
    EXPECT(passedCount(checks) == 1 && passedCount({}) == 0);

    // Input cleaning, relative paths, a nested CUSA folder, and script output that is not UTF-8.
    EXPECT(cleanPathInput("  \"D:/dumps/x\"  ") == "D:/dumps/x" && cleanPathInput("\"\"") .empty() && cleanPathInput("a b") == "a b");
    EXPECT(isValidUtf8("plain \xE2\x9C\x93") && !isValidUtf8("caf\xE9") && !isValidUtf8("\xE2\x9C") && !isValidUtf8("\xC0\x80"));
    makeDump(tmp / "slash" / "CUSA00219");
    EXPECT(pickDumpFolder((tmp / "slash" / "CUSA00219").string() + "/").ok);
    EXPECT(pickDumpFolder((tmp / "slash").string() + "/").ok);
    EXPECT(pickDumpFolderText("  \"" + (tmp / "slash" / "CUSA00219").string() + "\"  ").ok);
    EXPECT(pickDumpFolderText("\"" + (tmp / "slash").string() + "\"").folder == (tmp / "slash" / "CUSA00219").generic_string());
    EXPECT(!pickDumpFolderText("").ok && !pickDumpFolderText("   ").ok);
    p = pickDumpFolderText("dumps/CUSA00219");
    EXPECT(!p.ok && p.error.find("full path") != std::string::npos);
    EXPECT(!pickDumpFolder("CUSA00219").ok);
    makeDump(tmp / "nest" / "CUSA00219" / "CUSA00219");
    p = pickDumpFolder(tmp / "nest" / "CUSA00219");
    EXPECT(p.ok && p.folder == (tmp / "nest" / "CUSA00219" / "CUSA00219").generic_string());
    EXPECT(pickDumpFolder(tmp / "nest").ok);
    // BOM on the first line, noise in front of the object on a line, a non-bool ok.
    EXPECT(parseCheckOutput("\xEF\xBB\xBF{\"check\":\"pwsh\",\"ok\":true}\n{\"check\":\"game\",\"ok\":true}\n").size() == 2);
    EXPECT(parseCheckOutput("log: {\"check\":\"pwsh\",\"ok\":true}\n").empty());
    EXPECT(parseCheckOutput("{\"check\":\"pwsh\",\"ok\":1}\n{\"check\":\"game\",\"ok\":null}\n{\"check\":\"x\",\"ok\":true} trailing\n").empty());

    // Text for the results box (an EDIT control) gets CRLF line ends.
    EXPECT(toCrlf("") == "");
    EXPECT(toCrlf("a\nb") == "a\r\nb");
    EXPECT(toCrlf("a\r\nb\r\n") == "a\r\nb\r\n");
    EXPECT(toCrlf("a\n\nb\rc\n") == "a\r\n\r\nb\r\nc\r\n");
    EXPECT(toCrlf("one line") == "one line");

    // What stops a start: any failed check but emulator_config.
    {
        std::vector<CheckResult> rs = {{"pwsh", true, "ok", ""}, {"emulator_config", false, "differs", "start once"}};
        EXPECT(blockingChecksText(rs).empty());
        rs.push_back({"network", false, "no block rule", "Set up network"});
        const std::string text = blockingChecksText(rs);
        EXPECT(text.find("network") != std::string::npos && text.find("Set up network") != std::string::npos);
        EXPECT(text.find("emulator_config") == std::string::npos && text.find("pwsh") == std::string::npos);
        rs.push_back({"manifest", false, "missing", ""});
        EXPECT(blockingChecksText(rs).find("manifest") != std::string::npos);
    }

    // Commands.
    EXPECT(setupCheckCommand("pwsh.exe", "C:/my repo/tools/ps4_setup/d1-tester-setup.ps1").line() ==
           "pwsh.exe -NoProfile -ExecutionPolicy Bypass -File \"C:/my repo/tools/ps4_setup/d1-tester-setup.ps1\" -Json");
    EXPECT(setupMakeManifestCommand("pwsh.exe", "s.ps1").line() == "pwsh.exe -NoProfile -ExecutionPolicy Bypass -File s.ps1 -MakeManifest");

    fs::remove_all(tmp);
    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("setup_tests: all passed");
    return 0;
}
