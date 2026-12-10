// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for FileGuard: the emulator's config.json and input_config ini files are changed for a session and
// put back byte for byte, also after a launcher that was killed; a partial or empty backup is never restored.
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <map>
#include <string>

#include "d1l/file_guard.h"
#include "d1l/session.h"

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

    // The F10 panel's saves are carried to the next start (synthetic config.json text only).
    {
        const std::string start = "{\"keep\": 7, \"D1Video\": {\"width\": 1920, \"height\": 1080, \"fps\": 60, \"fov\": 0}}";
        PanelKept k;
        std::string err;
        // A changed size, rate and field of view.
        const std::string live =
            "{\"keep\": 7, \"D1Video\": {\"width\": 2560, \"height\": 1440, \"fps\": 120, \"fov\": 85, \"look_sensitivity\": 1.5, "
            "\"ads_sensitivity\": 0.75, \"invert_y\": true, \"stats\": 2}}";
        EXPECT(panelKept(live, start, k, err) && k.any() && k.width == 2560 && k.height == 1440 && k.fps == 120);
        EXPECT(k.summary.find("size 2560x1440") != std::string::npos && k.summary.find("fps 120") != std::string::npos &&
               k.summary.find("fov 85") != std::string::npos);
        EXPECT(k.extras.find("\"fov\"") != std::string::npos && k.extras.find("1.5") != std::string::npos &&
               k.extras.find("\"invert_y\":true") != std::string::npos && k.extras.find("width") == std::string::npos &&
               k.extras.find("fps") == std::string::npos);
        // Uncapped is 0 (D1_FPS=0).
        EXPECT(panelKept("{\"D1Video\": {\"fps\": 0}}", start, k, err) && k.fps == 0 && k.width == 0 && k.extras.empty());
        // The knobs the Settings screen owns.
        std::map<std::string, std::string> knobs = {{"D1_FPS", "60"}, {"D1_OVERLAY", "1"}};
        setKnobsFromPanel(knobs, 2560, 1440, 120);
        EXPECT(knobs["D1_LAUNCHER_WIDTH"] == "2560" && knobs["D1_LAUNCHER_HEIGHT"] == "1440" && knobs["D1_FPS"] == "120" && knobs["D1_OVERLAY"] == "1");
        std::map<std::string, std::string> untouched = {{"D1_FPS", "60"}};
        setKnobsFromPanel(untouched, 0, 0, -1);
        EXPECT(untouched.size() == 1 && untouched["D1_FPS"] == "60");
        // A size that is not one of the three is ignored; so is an unchanged one.
        EXPECT(panelKept("{\"D1Video\": {\"width\": 1280, \"height\": 720}}", start, k, err) && k.width == 0 && !k.any());
        EXPECT(panelKept(start, start, k, err) && !k.any() && k.summary.empty());
        // Invalid values (fps, sensitivity out of range, stats 5) are not carried.
        EXPECT(panelKept("{\"D1Video\": {\"fps\": 5, \"look_sensitivity\": 50, \"stats\": 5}}", start, k, err) && !k.any());
        // An unparsable live config carries nothing.
        EXPECT(!panelKept("{\"D1Video\": {\"width\": 25", start, k, err) && !err.empty() && !k.any());
        EXPECT(!panelKept("", start, k, err) && !k.any());

        // The Settings screen changing a mouse value drops the kept one (the emulator would otherwise take the kept value back).
        {
            const std::string kept = "{\"fov\":85,\"look_sensitivity\":1.5,\"ads_sensitivity\":0.75,\"invert_y\":true}";
            const std::string noInvert = withoutMouseKeys(kept, false, false, true);
            EXPECT(noInvert.find("invert_y") == std::string::npos && noInvert.find("fov") != std::string::npos &&
                   noInvert.find("look_sensitivity") != std::string::npos && noInvert.find("ads_sensitivity") != std::string::npos);
            const std::string noLook = withoutMouseKeys(kept, true, true, false);
            EXPECT(noLook.find("look_sensitivity") == std::string::npos && noLook.find("ads_sensitivity") == std::string::npos &&
                   noLook.find("invert_y") != std::string::npos && noLook.find("fov") != std::string::npos);
            EXPECT(withoutMouseKeys(kept, false, false, false).find("invert_y") != std::string::npos);
            EXPECT(withoutMouseKeys("not json", true, true, true) == "not json");
            bool ch = false;
            std::string e2;
            EXPECT(withPanelSettings("{}", noInvert, ch, e2).find("invert_y") == std::string::npos);
        }

        // The merge at start keeps every other member, and only the five keys are taken.
        bool changed = false;
        const std::string extras = "{\"fov\": 85, \"look_sensitivity\": 1.5, \"invert_y\": true, \"stats\": 1, \"width\": 3840, \"fps\": 240, \"x\": 1}";
        const std::string merged = withPanelSettings(start, extras, changed, err);
        EXPECT(changed && err.empty() && merged.find("\"keep\": 7") != std::string::npos && merged.find("\"fov\": 85") != std::string::npos &&
               merged.find("\"look_sensitivity\": 1.5") != std::string::npos && merged.find("\"fps\": 60") != std::string::npos &&
               merged.find("\"width\": 1920") != std::string::npos && merged.find("3840") == std::string::npos && merged.find("\"x\"") == std::string::npos);
        EXPECT(withPanelSettings(merged, extras, changed, err) == merged && !changed);
        EXPECT(withPanelSettings(start, "", changed, err) == start && !changed);
        EXPECT(withPanelSettings(start, "not json", changed, err) == start && !changed);
        EXPECT(withPanelSettings("not json", extras, changed, err).empty() && !err.empty());

        // On disk: the merge rides the size write, the session restores config.json byte for byte, and the carry-over was read first.
        const fs::path cfg = dir / "keep-config.json";
        put(cfg, start);
        FileGuard g(cfg);
        EXPECT(g.applyVideo(2560, 1440, extras, err) && g.active());
        const std::string during = slurp(cfg);
        EXPECT(during.find("\"fov\": 85") != std::string::npos && during.find("2560") != std::string::npos && during.find("\"keep\": 7") != std::string::npos);
        // The panel saves while the session runs; the launcher reads it before the restore.
        std::string moved = live;
        moved.replace(moved.find("85"), 2, "95");  // the panel changed the field of view again
        put(cfg, moved);
        std::string liveNow = slurp(cfg);
        EXPECT(panelKept(liveNow, during, k, err) && k.width == 0 && k.fps == 120 && k.extras.find("95") != std::string::npos);
        EXPECT(g.restore(err) && slurp(cfg) == start);
        // No d1video.json (no extras): the size alone, as before; nothing to merge leaves a file at its size untouched.
        FileGuard plain(cfg);
        EXPECT(!plain.applyVideo(1920, 1080, "", err) && err.empty() && !plain.active() && slurp(cfg) == start);
        // An unparsable config.json: nothing merged, left as it is.
        const fs::path badCfg = dir / "keep-bad.json";
        put(badCfg, "not json");
        FileGuard bad(badCfg);
        EXPECT(!bad.applyVideo(1920, 1080, extras, err) && !err.empty() && !bad.active() && slurp(badCfg) == "not json");
        // A missing config.json with kept settings: written for the session, removed at its end.
        const fs::path none = dir / "keep-none.json";
        FileGuard fresh(none);
        EXPECT(fresh.applyVideo(1920, 1080, extras, err) && fresh.active() && slurp(none).find("\"fov\": 85") != std::string::npos);
        EXPECT(fresh.restore(err) && !fs::exists(none));
    }

    fs::remove_all(dir);
    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("guard_tests: all passed");
    return 0;
}
