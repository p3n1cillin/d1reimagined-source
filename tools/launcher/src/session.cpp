// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
#include "d1l/session.h"

#include "d1l/upload.h"

#include <algorithm>
#include <cctype>
#include <cstdio>
#include <cstdlib>

namespace d1l {
namespace {

std::string_view trim(std::string_view s) {
    while (!s.empty() && (s.front() == ' ' || s.front() == '\t' || s.front() == '\r')) s.remove_prefix(1);
    while (!s.empty() && (s.back() == ' ' || s.back() == '\t' || s.back() == '\r')) s.remove_suffix(1);
    return s;
}

const char* get(const std::map<std::string, std::string>& m, const char* key) {
    const auto it = m.find(key);
    return it == m.end() ? nullptr : it->second.c_str();
}

bool isOn(const std::map<std::string, std::string>& m, const char* key) {
    const char* v = get(m, key);
    return v && *v && std::string_view(v) != "0";
}

}  // namespace

std::string quoteArg(std::string_view arg) {
    if (!arg.empty() && arg.find_first_of(" \t\"") == std::string_view::npos) return std::string(arg);
    std::string out = "\"";
    std::size_t backslashes = 0;
    for (const char c : arg) {
        if (c == '\\') {
            ++backslashes;
            continue;
        }
        if (c == '"') {
            out.append(backslashes * 2 + 1, '\\');
        } else {
            out.append(backslashes, '\\');
        }
        backslashes = 0;
        out.push_back(c);
    }
    out.append(backslashes * 2, '\\');
    out.push_back('"');
    return out;
}

std::string lastLines(std::string_view text, std::size_t count) {
    std::vector<std::string> lines;
    std::size_t pos = 0;
    while (pos < text.size()) {
        std::size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        std::string line;
        bool escape = false;
        for (char c : text.substr(pos, end - pos)) {
            if (escape) {  // inside ESC [ ... <letter>
                if ((c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')) escape = false;
            } else if (c == '\x1b') {
                escape = true;
            } else if (c != '\r') {
                line.push_back(c);
            }
        }
        if (!trim(line).empty()) lines.push_back(std::move(line));
        pos = end + 1;
    }
    std::string out;
    for (std::size_t i = lines.size() > count ? lines.size() - count : 0; i < lines.size(); ++i) {
        if (!out.empty()) out.push_back('\n');
        out += lines[i];
    }
    return out;
}

std::string runFolderFromLog(std::string_view log) {
    constexpr std::string_view kKey = "run folder: ";
    std::string found;
    std::size_t pos = 0;
    while (pos < log.size()) {
        std::size_t end = log.find('\n', pos);
        if (end == std::string_view::npos) end = log.size();
        std::string_view line = log.substr(pos, end - pos);
        pos = end + 1;
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) line.remove_suffix(1);
        // The line starts with the key, or with the timestamp the lab script puts in front of it (an ISO time, one word).
        while (!line.empty() && (line.front() == ' ' || line.front() == '\t')) line.remove_prefix(1);
        if (!line.empty() && line.front() >= '0' && line.front() <= '9') {
            const std::size_t sp = line.find(' ');
            if (sp == std::string_view::npos) continue;
            line.remove_prefix(sp + 1);
            while (!line.empty() && line.front() == ' ') line.remove_prefix(1);
        }
        if (line.substr(0, kKey.size()) != kKey) continue;
        std::string_view rest = line.substr(kKey.size());
        const std::size_t paren = rest.find(" (manifest.json");
        if (paren != std::string_view::npos) rest = rest.substr(0, paren);
        if (!rest.empty()) found.assign(rest);
    }
    return found;
}

RunPick chooseRunFolder(std::string_view currentLog, std::string_view previousLog, const std::function<bool(const std::string&)>& exists) {
    if (std::string cur = runFolderFromLog(currentLog); !cur.empty() && exists(cur)) return {std::move(cur), false};
    if (std::string prev = runFolderFromLog(previousLog); !prev.empty() && exists(prev)) return {std::move(prev), true};
    return {};
}

std::string runFolderNote(bool fromPrevious) {
    return fromPrevious ? "the run folder comes from the previous start log (destiny-launcher.prev.log): the latest start named none"
                        : "the run folder comes from the latest start log (destiny-launcher.log)";
}

RelayChoice chooseRelaySession(bool fromPrevious, std::string_view sessionOfRun) {
    RelayChoice c;
    if (sessionOfRun.empty()) return c;
    if (fromPrevious) c.note = "relay session of the previous run (not the latest start): " + std::string(sessionOfRun);
    else c.meta = std::string(sessionOfRun);
    return c;
}

bool keepAsPreviousLog(std::string_view log) { return !runFolderFromLog(log).empty(); }

bool awaitingBootReport(bool scriptRunning, bool bootRunning, unsigned long long elapsedMs) {
    return (scriptRunning || bootRunning) && elapsedMs < 30000;
}

const std::vector<std::string>& relaySessionFiles() {
    static const std::vector<std::string> files = {"relay-session.txt", "boot/relay-session.txt"};
    return files;
}

std::vector<TrackedProc> growSessionProcesses(std::vector<TrackedProc>& known, const std::vector<SnapshotProc>& snapshot,
                                              unsigned long launcherId, unsigned long long sessionStart) {
    std::vector<TrackedProc> added;
    for (bool changed = true; changed;) {
        changed = false;
        for (const SnapshotProc& s : snapshot) {
            if (s.id == 0 || s.id == 4 || s.id == launcherId || s.id == s.parentId || s.created < sessionStart) continue;
            const auto sameProcess = [&](const TrackedProc& k) { return k.id == s.id && k.created == s.created; };
            if (std::any_of(known.begin(), known.end(), sameProcess)) continue;
            const auto parentOf = [&](const TrackedProc& k) { return k.id == s.parentId && s.created >= k.created; };
            if (!std::any_of(known.begin(), known.end(), parentOf)) continue;
            known.push_back({s.id, s.created});
            added.push_back({s.id, s.created});
            changed = true;
        }
    }
    return added;
}

bool isSessionEmulator(bool inJob, std::wstring_view imagePath, std::wstring_view emulatorExe, unsigned long long createdAt,
                       unsigned long long sessionStart) {
    if (inJob) return true;
    if (imagePath.empty() || emulatorExe.empty() || createdAt == 0 || createdAt <= sessionStart) return false;
    const auto same = [](std::wstring_view a, std::wstring_view b) {
        if (a.size() != b.size()) return false;
        for (std::size_t i = 0; i < a.size(); ++i) {
            wchar_t x = a[i], y = b[i];
            if (x == L'/') x = L'\\';
            if (y == L'/') y = L'\\';
            if (x >= L'A' && x <= L'Z') x = static_cast<wchar_t>(x - L'A' + L'a');
            if (y >= L'A' && y <= L'Z') y = static_cast<wchar_t>(y - L'A' + L'a');
            if (x != y) return false;
        }
        return true;
    };
    return same(imagePath, emulatorExe);
}

std::string startFailureText(std::string_view refused, std::string_view bootErr, std::string_view logTail,
                             std::string_view logPath, bool tester) {
    std::string refusal = lastLines(refused, 6);
    if (refusal.empty()) refusal = lastLines(bootErr, 6);
    std::string out;
    if (!refusal.empty()) {
        out += "The start was refused:\n\n" + refusal + "\n\n";
        if (tester) out += "The Setup window opens next: it shows what to fix. Then try again.\n\n";
    }
    out += "The game did not start.";
    if (!logTail.empty()) out += "\n\n" + std::string(logTail);
    out += "\n\nFull log: " + std::string(logPath);
    return out;
}

const char* sessionId(Session s) {
    switch (s) {
    case Session::Orbit: return "orbit";
    case Session::Mission1: return "mission1";
    case Session::Tower: return "tower";
    }
    return "orbit";
}

std::string Command::line() const {
    std::string out;
    for (const std::string& w : words) {
        if (!out.empty()) out.push_back(' ');
        out += quoteArg(w);
    }
    return out;
}

Command sessionCommand(Session s, std::string_view pwsh, std::string_view script, std::string_view name,
                       std::string_view settingsFile, bool dryRun, int activity, bool playTrace) {
    Command c;
    c.words = {std::string(pwsh), "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", std::string(script),
               "-Session", sessionId(s), "-Name", std::string(name)};
    if (!settingsFile.empty()) {
        c.words.push_back("-Settings");
        c.words.emplace_back(settingsFile);
    }
    if (activity > 0) {
        c.words.push_back("-Activity");
        c.words.push_back(std::to_string(activity));
    }
    if (playTrace) c.words.push_back("-PlayTrace");
    if (dryRun) c.words.push_back("-DryRun");
    return c;
}

bool parseLastSession(std::string_view text, Session& out) {
    constexpr std::string_view key = "last_session=";
    size_t pos = 0;
    while (pos <= text.size()) {
        size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        std::string_view line = text.substr(pos, end - pos);
        pos = end + 1;
        if (line.substr(0, 3) == "\xEF\xBB\xBF") line.remove_prefix(3);
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) line.remove_suffix(1);
        if (line.substr(0, key.size()) != key) continue;
        const std::string_view id = line.substr(key.size());
        for (const Session s : {Session::Orbit, Session::Mission1, Session::Tower}) {
            if (id == sessionId(s)) {
                out = s;
                return true;
            }
        }
    }
    return false;
}

namespace {
// The value of "<key>=<digits>" in the state file (the last such line), as a positive number up to 65535.
bool parseStateNumber(std::string_view text, std::string_view key, int& out) {
    bool found = false;
    std::size_t pos = 0;
    while (pos <= text.size()) {
        std::size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        std::string_view line = text.substr(pos, end - pos);
        pos = end + 1;
        if (line.substr(0, 3) == "\xEF\xBB\xBF") line.remove_prefix(3);
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) line.remove_suffix(1);
        if (line.size() > key.size() + 1 && line.substr(0, key.size()) == key && line[key.size()] == '=') {
            const std::string v(line.substr(key.size() + 1));
            char* stop = nullptr;
            const long n = std::strtol(v.c_str(), &stop, 10);
            if (*stop == '\0' && n >= 1 && n <= 65535) {
                out = static_cast<int>(n);
                found = true;
            }
        }
    }
    return found;
}
}  // namespace

bool parseLastActivity(std::string_view text, int& out) { return parseStateNumber(text, "last_activity", out); }
bool parseLastPick(std::string_view text, int& out) { return parseStateNumber(text, "last_pick", out); }

std::string formatLastSession(Session s, int activity, int lastPick) {
    std::string t = std::string("last_session=") + sessionId(s) + "\n";
    if (activity > 0) t += "last_activity=" + std::to_string(activity) + "\n";
    if (lastPick > 0) t += "last_pick=" + std::to_string(lastPick) + "\n";
    return t;
}

std::string runName(int year, int month, int day, int hour, int minute, int second) {
    char buf[40];
    std::snprintf(buf, sizeof buf, "play-%04d%02d%02d-%02d%02d%02d", year, month, day, hour, minute, second);
    return buf;
}

std::string knobProblem(const std::string& key, const std::string& value) {
    const auto whole = [&](long long lo, long long hi, bool allowEmpty, std::initializer_list<long long> also = {}) -> std::string {
        if (value.empty()) return allowEmpty ? "" : "needs a number";
        char* end = nullptr;
        const long long n = std::strtoll(value.c_str(), &end, 10);
        if (!end || *end != '\0') return "is not a whole number";
        for (const long long a : also) {
            if (n == a) return "";
        }
        return n < lo || n > hi ? "is out of range " + std::to_string(lo) + "-" + std::to_string(hi) : "";
    };
    if (key == "D1_FPS") return whole(10, 1000, true, {0});
    if (key == "D1_FPS_FLOOR") return whole(10, 60, true);
    if (key == "D1_FPS_FAST_GUARD") return value.empty() || value == "1" || value == "2" ? "" : "must be 1, 2 or empty";
    if (key == kKnobWidth) return whole(640, 7680, false);
    if (key == kKnobHeight) return whole(360, 4320, false);
    if (key == "D1_MOUSE_LOOK_SENS" || key == "D1_MOUSE_ADS_SENS") return validSensitivity(value) ? "" : "must be a number above 0 and up to 100";
    if (key == "D1_FULLSCREEN") return value.empty() || value == "off" || value == "borderless" || value == "exclusive" ? "" : "must be off, borderless or exclusive";
    return "";
}

std::map<std::string, std::string> parseKnobs(std::string_view text, std::vector<std::string>* warnings) {
    std::map<std::string, std::string> knobs;
    const auto warn = [&](int lineNo, const std::string& what) {
        if (warnings) warnings->push_back("launcher.env line " + std::to_string(lineNo) + ": " + what);
    };
    if (text.size() >= 3 && text.substr(0, 3) == "\xEF\xBB\xBF") text.remove_prefix(3);
    std::size_t pos = 0;
    int lineNo = 0;
    while (pos <= text.size()) {
        std::size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        const std::string_view line = trim(text.substr(pos, end - pos));
        pos = end + 1;
        ++lineNo;
        if (!line.empty() && line.front() != '#') {
            const std::size_t eq = line.find('=');
            const std::string key = eq == std::string_view::npos ? std::string() : std::string(trim(line.substr(0, eq)));
            const bool valid = key.rfind("D1_", 0) == 0 && std::all_of(key.begin(), key.end(), [](unsigned char c) { return std::isupper(c) || std::isdigit(c) || c == '_'; });
            if (!valid) {
                warn(lineNo, "ignored (not D1_KEY=VALUE)");
            } else {
                const std::string value(trim(line.substr(eq + 1)));
                const std::string problem = knobProblem(key, value);
                if (problem.empty()) knobs[key] = value;
                else warn(lineNo, key + " " + problem + ": ignored");
            }
        }
        if (end == text.size()) break;
    }
    return knobs;
}

std::string writeKnobs(const std::map<std::string, std::string>& knobs) {
    std::string out =
        "# Project Tiger launcher settings. Written by Destiny.exe (Settings); each line is an emulator knob\n"
        "# (the fork's d1/README.md has the table). An empty value unsets the knob. Applied at the next start.\n";
    for (const auto& [k, v] : knobs) out += k + "=" + v + "\n";
    return out;
}

bool validSensitivity(const std::string& v) {
    if (v.empty()) return true;
    char* end = nullptr;
    const double d = std::strtod(v.c_str(), &end);
    return end && *end == '\0' && d > 0.0 && d <= 100.0;
}

LauncherSettings settingsFromKnobs(const std::map<std::string, std::string>& knobs) {
    LauncherSettings s;
    if (const char* f = get(knobs, "D1_FULLSCREEN")) s.fullscreen = f;
    if (const char* f = get(knobs, "D1_FPS"); f && *f) s.fps = std::atoi(f) < 0 ? -1 : std::atoi(f);
    s.showFps = isOn(knobs, "D1_OVERLAY");
    if (const char* g = get(knobs, "D1_FPS_FAST_GUARD")) s.guard = std::string_view(g) == "2" ? 2 : std::string_view(g) == "1" ? 1 : 0;
    if (const char* f = get(knobs, "D1_FPS_FLOOR"); f && *f) s.floorFps = std::atoi(f);
    // The layout is on unless the file says it is off (a file without the key is the profile's default: on).
    s.pcLayout = !get(knobs, "D1_PC_LAYOUT") || isOn(knobs, "D1_PC_LAYOUT");
    s.kbmPrompts = isOn(knobs, "D1_KBM_PROMPTS");
    if (const char* v = get(knobs, "D1_MOUSE_LOOK_SENS")) s.lookSens = v;
    if (const char* v = get(knobs, "D1_MOUSE_ADS_SENS")) s.adsSens = v;
    s.invertY = isOn(knobs, "D1_MOUSE_INVERT_Y");
    s.teleport = isOn(knobs, "D1_TELEPORT");
    if (const char* v = get(knobs, kKnobWidth); v && knobProblem(kKnobWidth, v).empty()) s.width = std::atoi(v);
    if (const char* v = get(knobs, kKnobHeight); v && knobProblem(kKnobHeight, v).empty()) s.height = std::atoi(v);
    s.towerNpcs = isOn(knobs, kKnobTowerNpcs);
    s.fps60 = isOn(knobs, kKnobFps60);
    s.startItems = isOn(knobs, kKnobStartItems);
    s.autoReports = autoReportsEnabled(knobs);
    {
        const char* a = get(knobs, kKnobDiscord);
        const char* b = get(knobs, "D1_DISCORD");
        s.discord = !(a && std::string_view(a) == "0") && !(b && std::string_view(b) == "0");
    }
    return s;
}

std::map<std::string, std::string> settingsToKnobs(const LauncherSettings& s) {
    std::map<std::string, std::string> k;
    const auto flag = [](bool on) { return std::string(on ? "1" : ""); };
    // The D1 Video controls (the F10 panel) are on at every size, 1920x1080 included. D1_FPS still sets the rate (the emulator
    // takes it over a rate saved in config.json), and the size is written to config.json for the session (applyVideoSize).
    k["D1_VIDEO"] = "1";
    k["D1_FULLSCREEN"] = s.fullscreen;
    k["D1_FPS"] = s.fps < 0 ? "" : std::to_string(s.fps);
    k["D1_OVERLAY"] = flag(s.showFps);
    k["D1_FPS_FAST_GUARD"] = s.guard == 1 ? "1" : s.guard == 2 ? "2" : "";
    k["D1_FPS_FLOOR"] = s.guard != 0 && s.floorFps > 0 ? std::to_string(s.floorFps) : "";
    k["D1_PC_LAYOUT"] = flag(s.pcLayout);
    // The layout brings the mouse layers and the keyboard fallback (d1/PC-CONTROLS.md).
    k["D1_MOUSE_CURSOR"] = flag(s.pcLayout);
    k["D1_MOUSE_BUTTONS"] = flag(s.pcLayout);
    k["D1_MOUSE_LOOK"] = flag(s.pcLayout);
    k["D1_PAD_KEEP_KEYBOARD"] = flag(s.pcLayout);
    k["D1_KBM_PROMPTS"] = flag(s.kbmPrompts && s.pcLayout);
    k["D1_MOUSE_LOOK_SENS"] = s.lookSens;
    k["D1_MOUSE_ADS_SENS"] = s.adsSens;
    k["D1_MOUSE_INVERT_Y"] = flag(s.invertY);
    k["D1_TELEPORT"] = flag(s.teleport);
    k[kKnobWidth] = std::to_string(s.width);
    k[kKnobHeight] = std::to_string(s.height);
    k[kKnobTowerNpcs] = flag(s.towerNpcs);
    k[kKnobFps60] = flag(s.fps60);
    k[kKnobStartItems] = flag(s.startItems);
    // On is the default and is written as an empty value (read as on); "0" is the player's choice to turn it off.
    k[kKnobAutoReports] = s.autoReports ? "" : "0";
    k[kKnobDiscord] = s.discord ? "" : "0";
    k["D1_DISCORD"] = "";  // an older "D1_DISCORD=0" gives way to the launcher-only key above
    return k;
}

void setKnobsFromPanel(std::map<std::string, std::string>& knobs, int width, int height, int fps) {
    if (width > 0 && height > 0) {
        knobs[kKnobWidth] = std::to_string(width);
        knobs[kKnobHeight] = std::to_string(height);
    }
    if (fps >= 0) knobs["D1_FPS"] = std::to_string(fps);
}

}  // namespace d1l
