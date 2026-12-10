// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for FileGuard: the emulator's config.json and input_config ini files are changed for a session and
// put back byte for byte, also after a launcher that was killed; a partial or empty backup is never restored.
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <string>

#include "d1l/file_guard.h"

namespace fs = std::filesystem;
namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)

std::string slurp(const fs::path& p) {
    std::ifstream in(p, std::ios::binary);
    return std::string(std::istreambuf_iterator<char>(in), {});
}
void put(const fs::path& p, const std::string& t) { std::ofstream(p, std::ios::binary | std::ios::trunc) << t; }
bool noTemps(const fs::path& dir) {
    for (const auto& e : fs::directory_iterator(dir)) {
        if (e.path().extension() == ".tmp") return false;
    }
    return true;
}
}  // namespace

int main() {
    using namespace d1l;
    const fs::path dir = fs::temp_directory_path() / "d1launcher-test-guard";
    fs::remove_all(dir);
    fs::create_directories(dir);
    const fs::path cfg = dir / "config.json";
    const std::string original =
        "\xEF\xBB\xBF{\r\n  \"GPU\": {\"window_width\": 1920, \"x\": 1.50},\r\n\t\"D1Video\":{\"fps\":60,\"width\":1920,\"height\":1080}\r\n}";
    std::string err;
    bool recovered = false;

    // config.json: no change needed leaves the file and writes nothing.
    put(cfg, original);
    {
        FileGuard g(cfg);
        EXPECT(!g.applyVideoSize(1920, 1080, err) && err.empty() && !g.active() && slurp(cfg) == original);
        EXPECT(!fs::exists(g.backupPath()) && !fs::exists(g.metaPath()));
    }
    // A config.json that does not parse (empty, cut short, not an object): an error, nothing written and no backup, so the
    // launcher can leave the file as it is at the default size and still start the game.
    for (const std::string bad : {std::string(), std::string("{\"D1Video\":{\"width\":25"), std::string("[1920, 1080]")}) {
        put(cfg, bad);
        FileGuard g(cfg);
        EXPECT(!g.applyVideoSize(1920, 1080, err) && !err.empty() && !g.active() && slurp(cfg) == bad);
        EXPECT(!fs::exists(g.backupPath()) && !fs::exists(g.metaPath()) && noTemps(dir));
    }
    put(cfg, original);
    // A size the F10 panel saved earlier does not beat the chosen default 1920x1080: it is set for the session and restored.
    {
        const std::string saved = "{\"D1Video\":{\"fps\":60,\"width\":2560,\"height\":1440}}";
        put(cfg, saved);
        FileGuard g(cfg);
        EXPECT(g.applyVideoSize(1920, 1080, err) && g.active() && slurp(cfg).find("1920") != std::string::npos && slurp(cfg).find("2560") == std::string::npos);
        EXPECT(g.restore(err) && slurp(cfg) == saved && noTemps(dir));
        put(cfg, original);
    }
    // A size is applied for the session; the emulator rewrites the file at exit; restore brings the original back.
    {
        FileGuard g(cfg);
        EXPECT(g.applyVideoSize(2560, 1440, err) && g.active());
        const std::string during = slurp(cfg);
        EXPECT(during != original && during.find("2560") != std::string::npos && during.find("1.50") != std::string::npos);
        EXPECT(fs::exists(g.backupPath()) && fs::exists(g.metaPath()) && slurp(g.backupPath()) == original && noTemps(dir));
        put(cfg, "{\"rewritten\": true}");
        EXPECT(g.restore(err) && !g.active() && slurp(cfg) == original && fnv1a(slurp(cfg)) == g.originalHash());
        EXPECT(!fs::exists(g.backupPath()) && !fs::exists(g.metaPath()) && noTemps(dir));
    }
    // A launcher killed mid-session leaves the backup; the next start puts the original back and says so.
    {
        FileGuard killed(cfg);
        EXPECT(killed.applyVideoSize(3840, 2160, err));
        FileGuard next(cfg);
        EXPECT(next.recoverStale(err, recovered) && recovered && err.empty() && slurp(cfg) == original);
        EXPECT(!fs::exists(next.backupPath()) && !fs::exists(next.metaPath()));
        FileGuard clean(cfg);  // nothing stale: nothing recovered
        EXPECT(clean.recoverStale(err, recovered) && !recovered && slurp(cfg) == original);
    }
    // A partial, empty or mismatching backup is not restored: the file is left alone and the backup stays.
    {
        FileGuard killed(cfg);
        EXPECT(killed.applyVideoSize(2560, 1440, err));
        const std::string during = slurp(cfg);
        const std::string backup = slurp(killed.backupPath());
        put(killed.backupPath(), backup.substr(0, backup.size() / 2));  // partial
        FileGuard a(cfg);
        EXPECT(!a.recoverStale(err, recovered) && !recovered && !err.empty() && slurp(cfg) == during && fs::exists(a.backupPath()));
        put(killed.backupPath(), "");  // empty
        EXPECT(!a.recoverStale(err, recovered) && !recovered && slurp(cfg) == during);
        std::string flipped = backup;
        flipped[10] = static_cast<char>(flipped[10] ^ 1);  // same length, different bytes
        put(killed.backupPath(), flipped);
        EXPECT(!a.recoverStale(err, recovered) && !recovered && slurp(cfg) == during);
        fs::remove(killed.metaPath());  // no record at all
        put(killed.backupPath(), backup);
        EXPECT(!a.recoverStale(err, recovered) && !recovered && slurp(cfg) == during);
        fs::remove(killed.backupPath());
        fs::remove(killed.metaPath());
    }
    // A file with no D1Video at the default size needs no change; a broken file is refused untouched; a missing file is created and removed on restore.
    put(cfg, "{\"a\":1}");
    {
        FileGuard g(cfg);
        EXPECT(!g.applyVideoSize(1920, 1080, err) && err.empty() && slurp(cfg) == "{\"a\":1}");
        put(cfg, "not json");
        FileGuard bad(cfg);
        EXPECT(!bad.applyVideoSize(2560, 1440, err) && !err.empty() && slurp(cfg) == "not json" && !fs::exists(bad.backupPath()));
        const fs::path fresh = dir / "newuser" / "config.json";
        FileGuard missingDefault(fresh);
        EXPECT(!missingDefault.applyVideoSize(1920, 1080, err) && err.empty() && !fs::exists(fresh));
        FileGuard missingSized(fresh);
        EXPECT(missingSized.applyVideoSize(2560, 1440, err) && err.empty() && fs::exists(fresh) && !fs::exists(missingSized.backupPath()) &&
               fs::exists(missingSized.metaPath()));
        const std::string created = slurp(fresh);
        EXPECT(created.find("2560") != std::string::npos && created.find("1440") != std::string::npos);
        EXPECT(missingSized.restore(err) && err.empty() && !fs::exists(fresh) && !fs::exists(missingSized.metaPath()));
    }

    // An input_config ini file that exists: the player's bindings for the session, the original after.
    const fs::path inputs = dir / "input_config";
    fs::create_directories(inputs);
    const fs::path ini = inputs / "d1-pc.ini";
    const std::string fork = "cross = space            # jump\r\nl3 = lshift\r\n";
    const std::string mine = "cross = x    # d1l:jump\nl3 = lshift\n";
    put(ini, fork);
    {
        FileGuard g(ini);
        EXPECT(!g.apply(fork, err) && err.empty() && !g.active());  // the same bytes: nothing to do
        EXPECT(g.apply(mine, err) && slurp(ini) == mine && slurp(g.backupPath()) == fork);
        EXPECT(g.restore(err) && slurp(ini) == fork && !fs::exists(g.backupPath()) && !fs::exists(g.metaPath()) && noTemps(inputs));
    }
    // An ini file the session adds: removed at the end, and at a stale recovery only while it is still the session's.
    const fs::path prompts = inputs / "d1-kbm-prompts.ini";
    {
        FileGuard g(prompts);
        EXPECT(g.apply("E002=X\n", err) && slurp(prompts) == "E002=X\n" && !fs::exists(g.backupPath()) && fs::exists(g.metaPath()));
        EXPECT(g.restore(err) && !fs::exists(prompts) && !fs::exists(g.metaPath()));
        FileGuard killed(prompts);
        EXPECT(killed.apply("E002=X\n", err));
        FileGuard next(prompts);
        EXPECT(next.recoverStale(err, recovered) && recovered && !fs::exists(prompts) && !fs::exists(next.metaPath()));
        FileGuard killed2(prompts);
        EXPECT(killed2.apply("E002=X\n", err));
        put(prompts, "E002=changed by someone\n");
        FileGuard next2(prompts);
        EXPECT(!next2.recoverStale(err, recovered) && !recovered && slurp(prompts) == "E002=changed by someone\n");
    }
    // Writes go through a temporary name and a rename.
    {
        const fs::path f = dir / "durable.txt";
        EXPECT(writeDurable(f, "abc") && slurp(f) == "abc" && noTemps(dir));
        EXPECT(writeDurable(f, "") && slurp(f).empty() && writeDurable(f, "longer text") && slurp(f) == "longer text" && noTemps(dir));
    }

    fs::remove_all(dir);
    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("guard_tests: all passed");
    return 0;
}
