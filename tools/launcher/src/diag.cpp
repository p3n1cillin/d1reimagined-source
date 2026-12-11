// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the detail of a bug report (see d1l/diag.h). Portable, unit tested.
#include "d1l/diag.h"

#include "d1l/setup.h"

#include <algorithm>
#include <cctype>
#include <cstdio>
#include <cstdlib>
#include <set>

namespace d1l {

namespace {

char lowerChar(char c) { return static_cast<char>(std::tolower(static_cast<unsigned char>(c))); }

std::string lowered(std::string_view s) {
    std::string out(s);
    for (char& c : out) c = lowerChar(c);
    return out;
}

bool startsWith(std::string_view s, std::string_view prefix) { return s.size() >= prefix.size() && s.compare(0, prefix.size(), prefix) == 0; }
bool endsWith(std::string_view s, std::string_view suffix) { return s.size() >= suffix.size() && s.compare(s.size() - suffix.size(), suffix.size(), suffix) == 0; }

std::string flatten(std::string_view s) {
    std::string out;
    out.reserve(s.size());
    for (const char c : s) out.push_back(static_cast<unsigned char>(c) < 0x20 || c == 0x7F ? ' ' : c);
    return out;
}

std::string oneDecimal(double v) {
    char buf[40];
    std::snprintf(buf, sizeof buf, "%.1f", v);
    return buf;
}

std::string yesNo(bool b) { return b ? "yes" : "no"; }

std::string mbText(std::size_t bytes) { return std::to_string(bytes / (1024 * 1024)); }

}  // namespace

// --- the timeline ----------------------------------------------------------------------------------------------------------------

std::string isoUtcMs(int year, int month, int day, int hour, int minute, int second, int millis) {
    char buf[48];
    std::snprintf(buf, sizeof buf, "%04d-%02d-%02dT%02d:%02d:%02d.%03dZ", year, month, day, hour, minute, second, millis);
    return buf;
}

std::string eventLine(std::string_view isoMs, std::string_view text) { return std::string(isoMs) + " " + flatten(text) + "\n"; }

bool eventLogNeedsRotation(unsigned long long currentSize, std::size_t incoming) { return currentSize > 0 && currentSize + incoming > kEventLogMax; }

std::string hexCode(unsigned long code) {
    char buf[24];
    std::snprintf(buf, sizeof buf, "0x%08lX", code & 0xFFFFFFFFul);
    return buf;
}

const char* exitMeaning(unsigned long code) {
    switch (code & 0xFFFFFFFFul) {
    case 0xC0000005ul: return "access violation";
    case 0xC0000006ul: return "in-page error";
    case 0xC000001Dul: return "illegal instruction";
    case 0xC0000017ul: return "not enough memory";
    case 0xC0000094ul: return "integer divide by zero";
    case 0xC00000FDul: return "stack overflow";
    case 0xC000007Bul: return "invalid image format (32-bit and 64-bit mixed)";
    case 0xC0000135ul: return "a required DLL was not found";
    case 0xC0000139ul: return "entry point not found in a DLL";
    case 0xC0000142ul: return "a DLL failed to initialise";
    case 0xC000013Aul: return "ended by Ctrl+C or a console close";
    case 0xC0000374ul: return "heap corruption";
    case 0xC0000409ul: return "stack buffer overrun or fast-fail";
    case 0x80000003ul: return "breakpoint";
    case 0xE06D7363ul: return "uncaught C++ exception";
    default: return "";
    }
}

std::string exitCodeText(unsigned long code) {
    std::string t = "code=" + std::to_string(code & 0xFFFFFFFFul) + " hex=" + hexCode(code);
    if (const std::string m = exitMeaning(code); !m.empty()) t += " (" + m + ")";
    return t;
}

std::string unexpectedCloseText(bool haveCode, unsigned long code, double secondsAlive, std::string_view genericFatalSentence) {
    if (!haveCode || (code & 0xFFFFFFFFul) == 0) return {};
    std::string when;
    if (secondsAlive >= 0) {
        const long long s = static_cast<long long>(secondsAlive + 0.5);
        when = s >= 120 ? " " + std::to_string((s + 30) / 60) + " minutes after it started" : " " + std::to_string(s) + " s after it started";
    }
    std::string meaning = exitMeaning(code);
    if (!meaning.empty()) meaning = ": " + meaning;
    std::string text = "The game closed by itself" + when + " (exit code " + hexCode(code) + meaning + ").";
    if (!genericFatalSentence.empty()) text += "\n" + std::string(genericFatalSentence);
    return text + "\nIf you closed it yourself, you can ignore this. Otherwise please send us a bug report, so we can see why.";
}

std::string processStartText(std::string_view name, unsigned long pid, unsigned long parentPid) {
    return "process started: " + std::string(name) + " pid=" + std::to_string(pid) + " parent=" + std::to_string(parentPid);
}

std::string processEndText(std::string_view name, unsigned long pid, std::string_view startedIso, bool haveCode, unsigned long code, bool stoppedByLauncher) {
    std::string t = "process ended: " + std::string(name) + " pid=" + std::to_string(pid);
    if (!startedIso.empty()) t += " started=" + std::string(startedIso);
    t += haveCode ? " " + exitCodeText(code) : std::string(" exit code not readable");
    if (stoppedByLauncher) t += " (the launcher was stopping the session; code 1 is what it ends processes with)";
    return t;
}

std::string safeLaunchArgs(const std::vector<std::string>& args) {
    std::string out;
    const auto add = [&](const std::string& w) { out += (out.empty() ? "" : " ") + w; };
    for (std::size_t i = 0; i < args.size(); ++i) {
        const std::string a = lowered(args[i]);
        if (a == "--dry-run" || a == "--orbit" || a == "--mission1" || a == "--tower") {
            add(a);
        } else if (a == "--activity") {  // the activity index: digits only, else not copied
            const std::string v = i + 1 < args.size() ? args[i + 1] : std::string();
            const bool plain = !v.empty() && v.size() <= 5 && std::all_of(v.begin(), v.end(), [](char c) { return std::isdigit(static_cast<unsigned char>(c)); });
            add(a + " " + (plain ? v : std::string("(other)")));
            if (i + 1 < args.size()) ++i;
        } else if (a == "--snapshot" || a == "--report") {
            add(a + " <path>");
            if (i + 1 < args.size()) ++i;
        } else if (a == "--size" || a == "--scale" || a == "--updated-from") {
            std::string v = i + 1 < args.size() ? args[i + 1] : std::string();
            const bool plain = !v.empty() && v.size() <= 32 && std::all_of(v.begin(), v.end(), [](char c) { return std::isdigit(static_cast<unsigned char>(c)) || c == 'x' || c == ',' || c == '.'; });
            add(a + " " + (plain ? v : std::string("(other)")));
            if (i + 1 < args.size()) ++i;
        } else {
            add("(other)");
        }
    }
    return out.empty() ? "(none)" : out;
}

// --- PC facts ----------------------------------------------------------------------------------------------------------------------

std::string showVal(const Val& v) { return v.ok ? v.text : "not readable: " + v.text; }

std::string formatBytes(unsigned long long bytes) {
    if (bytes < 1024) return std::to_string(bytes) + " B";
    static const char* const units[] = {"B", "KB", "MB", "GB", "TB"};
    double v = static_cast<double>(bytes);
    int u = 0;
    while (v >= 1024.0 && u < 4) {
        v /= 1024.0;
        ++u;
    }
    return oneDecimal(v) + " " + units[u];
}

std::string cpuFeatureText(const CpuidBits& b) {
    const auto bit = [](std::uint32_t w, int n) { return ((w >> n) & 1u) != 0; };
    const auto item = [&](const char* name, bool on) { return std::string(name) + " " + yesNo(on); };
    std::string t = item("AVX", bit(b.leaf1Ecx, 28)) + ", " + item("AVX2", b.leaf7 && bit(b.leaf7Ebx, 5)) + ", " + item("BMI1", b.leaf7 && bit(b.leaf7Ebx, 3)) + ", " +
                    item("BMI2", b.leaf7 && bit(b.leaf7Ebx, 8)) + ", " + item("F16C", bit(b.leaf1Ecx, 29)) + ", " + item("FMA", bit(b.leaf1Ecx, 12)) + ", " +
                    item("SSE4.2", bit(b.leaf1Ecx, 20));
    return t;
}

bool isRecallAttribute(unsigned long attributes) {
    constexpr unsigned long kOffline = 0x00001000ul, kRecallOnOpen = 0x00040000ul, kRecallOnDataAccess = 0x00400000ul;
    return (attributes & (kOffline | kRecallOnOpen | kRecallOnDataAccess)) != 0;
}

bool mayOpenForReport(unsigned long attributes) { return attributes != 0xFFFFFFFFul && !isRecallAttribute(attributes); }

std::string onlineGameWarningText(int count) {
    if (count <= 0) return {};
    const std::string n = std::to_string(count);
    return (count == 1 ? "1 game file is stored online only in OneDrive. " : n + " game files are stored online only in OneDrive. ") +
           "The game can fail to start (or stop with a package error) while Windows downloads " + (count == 1 ? "it" : "them") +
           ". Right-click the game folder in File Explorer and choose \"Always keep on this device\", or move it out of OneDrive.";
}

std::vector<std::filesystem::path> gamePackageDirs(const std::filesystem::path& game) {
    namespace fs = std::filesystem;
    std::vector<fs::path> candidates;
    const DumpPick pick = pickDumpFolder(game);
    if (pick.ok) {
        candidates.push_back(pathFromUtf8(pick.folder) / "packages");
        if (!pick.update.empty()) candidates.push_back(pathFromUtf8(pick.update) / "packages");
    } else {
        candidates.push_back(game / "packages");  // not recognised as a dump: the folder as given
    }
    std::vector<fs::path> found;
    std::error_code ec;
    for (const fs::path& c : candidates) {
        if (fs::is_directory(c, ec)) found.push_back(c);
    }
    return found;
}

namespace {

void scanPackageDir(const std::filesystem::path& dir, int depth, int* budget, const AttributesFn& attributes, PackageScan& out) {
    constexpr unsigned long kInvalid = 0xFFFFFFFFul, kDirectory = 0x10ul, kReparsePoint = 0x400ul;
    std::error_code ec;
    for (std::filesystem::directory_iterator it(dir, std::filesystem::directory_options::skip_permission_denied, ec), end; !ec && it != end; it.increment(ec)) {
        if (--*budget < 0) {
            out.budgetHit = true;
            return;
        }
        const unsigned long a = attributes(it->path());
        if (a == kInvalid) continue;
        if (a & kDirectory) {
            if (depth < 2 && !(a & kReparsePoint)) scanPackageDir(it->path(), depth + 1, budget, attributes, out);
            if (out.budgetHit) return;
            continue;
        }
        ++out.checked;
        if (!isRecallAttribute(a)) continue;
        ++out.onlineTotal;
        if (out.names.size() < kOnlineNamesKept) { const std::u8string n8 = it->path().filename().u8string(); out.names.emplace_back(n8.begin(), n8.end()); }  // u8string: string() throws on MSVC for a name the code page can't hold
    }
}

}  // namespace

PackageScan scanPackageDirs(const std::vector<std::filesystem::path>& dirs, int budget, const AttributesFn& attributes) {
    PackageScan out;
    for (const std::filesystem::path& d : dirs) {
        scanPackageDir(d, 0, &budget, attributes, out);
        if (out.budgetHit) break;
    }
    return out;
}

std::string packageScanText(const PackageScan& scan, std::size_t folderCount) {
    std::string t = std::to_string(scan.checked) + " package files in " + std::to_string(folderCount) + (folderCount == 1 ? " packages folder" : " packages folders");
    if (scan.budgetHit) t += " (stopped after the first " + std::to_string(kPackageScanBudget) + " entries)";
    return t;
}

std::string onlineOnlyNote(std::string_view name) { return std::string(name) + ": online only (stored in the cloud, not on this PC), not read"; }

bool hasNonAscii(std::string_view path) {
    return std::any_of(path.begin(), path.end(), [](char c) { return static_cast<unsigned char>(c) >= 0x80; });
}

bool pathInOneDrive(std::string_view path, const std::vector<std::string>& roots) {
    const auto norm = [](std::string_view s) {
        std::string o = lowered(s);
        for (char& c : o) {
            if (c == '\\') c = '/';
        }
        while (o.size() > 1 && o.back() == '/') o.pop_back();
        return o;
    };
    const std::string p = norm(path);
    for (const std::string& r : roots) {
        const std::string n = norm(r);
        if (!n.empty() && (p == n || (startsWith(p, n) && p.size() > n.size() && p[n.size()] == '/'))) return true;
    }
    std::size_t pos = 0;
    while (pos <= p.size()) {
        std::size_t end = p.find('/', pos);
        if (end == std::string::npos) end = p.size();
        if (startsWith(std::string_view(p).substr(pos, end - pos), "onedrive")) return true;
        pos = end + 1;
    }
    return false;
}

std::vector<std::string> knownKnobLines(const std::map<std::string, std::string>& knobs) {
    static const char* const known[] = {"D1_SERVERS", "D1_DISCORD", "D1_FPS", "D1_FPS_FLOOR", "D1_FPS_FAST_GUARD", "D1_FULLSCREEN", "D1_OVERLAY", "D1_PC_LAYOUT",
                                        "D1_KBM_PROMPTS", "D1_MOUSE_LOOK", "D1_MOUSE_LOOK_SENS", "D1_MOUSE_ADS_SENS", "D1_MOUSE_INVERT_Y", "D1_TELEPORT", "D1_MOUSE_CURSOR",
                                        "D1_MOUSE_BUTTONS", "D1_PAD_KEEP_KEYBOARD", "D1_VIDEO", "D1_LAUNCHER_WIDTH", "D1_LAUNCHER_HEIGHT", "D1_LAUNCHER_TOWER_NPCS", "D1_LAUNCHER_FPS60", "D1_LAUNCHER_START_ITEMS"};
    std::vector<std::string> out;
    for (const auto& [name, value] : knobs) {
        if (std::none_of(std::begin(known), std::end(known), [&](const char* k) { return name == k; })) continue;
        std::string v = hideSecretsIn(flatten(value), {});
        if (v.size() > 64) v.resize(64);
        out.push_back(name + "=" + v);
    }
    return out;
}

std::string formatSystemText(const SystemFacts& f) {
    std::string t = "Project Tiger: facts about this PC, read when the report was made\n";
    t += "Never read or written here: the computer name, the user name, e-mail, serial numbers, network addresses, the list of installed\n"
         "programs, window titles.\n\n";
    t += "[Windows]\n";
    t += "version: " + showVal(f.windows) + "\n";
    t += "Destiny.exe runs as administrator: " + showVal(f.elevated) + "\n\n";
    t += "[processor and memory]\n";
    t += "processor: " + showVal(f.cpuName) + "\n";
    t += "cores and threads: " + showVal(f.cpuCount) + "\n";
    t += "instructions: " + showVal(f.cpuFeatures) + "\n";
    t += "memory installed or usable: " + showVal(f.ramTotal) + "\n";
    t += "memory free now: " + showVal(f.ramFree) + "\n";
    t += "commit limit (memory plus page file): " + showVal(f.commitLimit) + "\n\n";
    t += "[graphics]\n";
    if (f.gpus.empty()) t += "graphics adapters: " + showVal(f.gpuList) + "\n";
    for (std::size_t i = 0; i < f.gpus.size(); ++i) {
        const GpuFacts& g = f.gpus[i];
        t += "adapter " + std::to_string(i + 1) + (g.main ? " (the main one)" : "") + ": " + (g.name.empty() ? "(no name)" : g.name) + "\n";
        t += "  vendor id: " + (g.vendorId.empty() ? "not readable" : g.vendorId) + ", device id: " + (g.deviceId.empty() ? "not readable" : g.deviceId) + "\n";
        t += "  dedicated memory: " + showVal(g.dedicatedMemory) + "\n";
        t += "  driver version: " + (g.driverVersion.empty() ? "not readable" : g.driverVersion) + ", driver date: " + (g.driverDate.empty() ? "not readable" : g.driverDate) + "\n";
    }
    t += "Vulkan loader (vulkan-1.dll): " + showVal(f.vulkanLoader) + "\n";
    t += "monitors: ";
    if (f.monitors.empty()) t += showVal(f.monitorList) + "\n";
    else t += std::to_string(f.monitors.size()) + "\n";
    for (std::size_t i = 0; i < f.monitors.size(); ++i) t += "  " + std::to_string(i + 1) + ": " + f.monitors[i] + "\n";
    t += "\n[Visual C++ runtime]\n";
    for (const DllFacts& d : f.runtimes) t += d.name + ": " + (d.version.ok ? "present, version " + d.version.text : "not present or not readable: " + d.version.text) + "\n";
    for (const FolderFacts& d : f.folders) {
        t += "\n[folder: " + d.label + "]\n";
        t += "path: " + d.path + "\n";
        t += "path length: " + std::to_string(d.pathLength) + " characters; non-ASCII characters in the path: " + yesNo(d.nonAscii) + "\n";
        t += "drive type: " + showVal(d.driveType) + ", file system: " + showVal(d.fileSystem) + "\n";
        t += "free space: " + showVal(d.freeSpace) + "\n";
        t += "inside OneDrive: " + yesNo(d.inOneDrive) + "\n";
        if (!d.notChecked.empty()) {
            t += "online-only files (data fetched when opened): not checked: " + d.notChecked + "\n";
        } else if (!d.checked.empty()) {
            t += "online-only files (data fetched when opened), among " + d.checked + ": ";
            const std::size_t total = std::max<std::size_t>(d.onlineOnly.size(), d.onlineOnlyTotal > 0 ? static_cast<std::size_t>(d.onlineOnlyTotal) : 0);
            if (total == 0) t += "none\n";
            else {
                t += std::to_string(total) + "\n";
                for (const std::string& n : d.onlineOnly) t += "  " + n + "\n";
                if (total > d.onlineOnly.size()) t += "  ... and " + std::to_string(total - d.onlineOnly.size()) + " more\n";
            }
        }
    }
    t += "\n[the launcher]\n";
    t += "mode: " + showVal(f.mode) + "\n";
    t += "session: " + showVal(f.session) + "\n";
    t += "session started (UTC): " + showVal(f.sessionStarted) + "\n";
    t += "launcher.env (known settings only):";
    if (f.settings.empty()) t += " none\n";
    else {
        t += "\n";
        for (const std::string& s : f.settings) t += "  " + s + "\n";
    }
    return t;
}

// --- Windows' crash records --------------------------------------------------------------------------------------------------------

namespace {

bool tagBoundary(char c) { return c == ' ' || c == '>' || c == '/' || c == '\t' || c == '\r' || c == '\n'; }

// The position of "<tag" (a whole tag name) at or after `from`, or npos.
std::size_t findTag(std::string_view xml, std::string_view tag, std::size_t from) {
    const std::string open = "<" + std::string(tag);
    while (from < xml.size()) {
        const std::size_t at = xml.find(open, from);
        if (at == std::string_view::npos) return at;
        const std::size_t after = at + open.size();
        if (after < xml.size() && tagBoundary(xml[after])) return at;
        from = at + 1;
    }
    return std::string_view::npos;
}

std::string xmlDecode(std::string_view s) {
    static const std::pair<const char*, char> ents[] = {{"&lt;", '<'}, {"&gt;", '>'}, {"&quot;", '"'}, {"&apos;", '\''}, {"&amp;", '&'}};
    std::string out;
    for (std::size_t i = 0; i < s.size();) {
        bool done = false;
        if (s[i] == '&') {
            for (const auto& [e, ch] : ents) {
                const std::size_t n = std::char_traits<char>::length(e);
                if (s.compare(i, n, e) == 0) {
                    out.push_back(ch);
                    i += n;
                    done = true;
                    break;
                }
            }
        }
        if (!done) out.push_back(s[i++]);
    }
    return out;
}

std::string attrOf(std::string_view xml, std::string_view tag, std::string_view attr) {
    const std::size_t at = findTag(xml, tag, 0);
    if (at == std::string_view::npos) return {};
    const std::size_t close = xml.find('>', at);
    const std::string_view head = xml.substr(at, close == std::string_view::npos ? std::string_view::npos : close - at);
    const std::string want = " " + std::string(attr) + "=";
    const std::size_t a = head.find(want);
    if (a == std::string_view::npos) return {};
    const std::size_t q = a + want.size();
    if (q >= head.size() || (head[q] != '\'' && head[q] != '"')) return {};
    const std::size_t end = head.find(head[q], q + 1);
    if (end == std::string_view::npos) return {};
    return xmlDecode(head.substr(q + 1, end - q - 1));
}

std::string textOf(std::string_view xml, std::string_view tag) {
    const std::size_t at = findTag(xml, tag, 0);
    if (at == std::string_view::npos) return {};
    const std::size_t open = xml.find('>', at);
    if (open == std::string_view::npos || xml[open - 1] == '/') return {};
    const std::size_t end = xml.find("</" + std::string(tag) + ">", open);
    if (end == std::string_view::npos) return {};
    return xmlDecode(xml.substr(open + 1, end - open - 1));
}

std::vector<std::string> dataValues(std::string_view xml) {
    std::vector<std::string> v;
    std::size_t from = 0;
    for (;;) {
        const std::size_t at = findTag(xml, "Data", from);
        if (at == std::string_view::npos) break;
        const std::size_t open = xml.find('>', at);
        if (open == std::string_view::npos) break;
        if (xml[open - 1] == '/') {
            v.emplace_back();
            from = open + 1;
            continue;
        }
        const std::size_t end = xml.find("</Data>", open);
        if (end == std::string_view::npos) break;
        v.push_back(xmlDecode(xml.substr(open + 1, end - open - 1)));
        from = end + 7;
    }
    return v;
}

bool nameChar(char c) { return std::isalnum(static_cast<unsigned char>(c)) || c == '_' || c == '-' || c == '.'; }

// `name` (lower case) in `lower` as a whole file name: not preceded by a name character.
bool hasProgram(const std::string& lower, std::string_view name) {
    for (std::size_t at = lower.find(name); at != std::string::npos; at = lower.find(name, at + 1)) {
        if (at == 0 || !nameChar(lower[at - 1])) return true;
    }
    return false;
}

// "d1-<letters, digits, - and _>.exe" as a whole file name.
bool hasD1Program(const std::string& lower) {
    for (std::size_t at = lower.find("d1-"); at != std::string::npos; at = lower.find("d1-", at + 1)) {
        if (at > 0 && nameChar(lower[at - 1])) continue;
        std::size_t i = at + 3;
        while (i < lower.size() && (std::isalnum(static_cast<unsigned char>(lower[i])) || lower[i] == '-' || lower[i] == '_')) ++i;
        if (i > at + 3 && lower.compare(i, 4, ".exe") == 0) return true;
    }
    return false;
}

std::string slashLower(std::string_view s) {
    std::string o = lowered(s);
    for (char& c : o) {
        if (c == '\\') c = '/';
    }
    return o;
}

}  // namespace

bool parseEventXml(std::string_view xml, const std::string& channel, WinEvent& out) {
    WinEvent e;
    e.channel = channel;
    e.id = std::atoi(textOf(xml, "EventID").c_str());
    if (e.id <= 0) return false;
    e.provider = attrOf(xml, "Provider", "Name");
    const std::string when = attrOf(xml, "TimeCreated", "SystemTime");
    e.timeUtc = when.size() >= 19 ? when.substr(0, 19) + "Z" : when;
    const std::vector<std::string> values = dataValues(xml);
    for (const std::string& v : values) e.data += (e.data.empty() ? "" : " | ") + flatten(v);
    if (e.id == 1000 && e.provider == "Application Error" && values.size() >= 8) {
        e.program = flatten(values[0]);
        e.module = flatten(values[3]);
        e.exception = flatten(values[6]);
        e.offset = flatten(values[7]);
    }
    out = std::move(e);
    return true;
}

std::string eventsXPath(const std::string& channel, int days) {
    const std::string window = "TimeCreated[timediff(@SystemTime) <= " + std::to_string(static_cast<long long>(days) * 86400000ll) + "]";
    if (channel == "System") {
        return "*[System[(EventID=4101 or Provider[@Name='nvlddmkm'] or Provider[@Name='amdwddmg'] or Provider[@Name='amdkmdag'] or Provider[@Name='igfx']) and " + window + "]]";
    }
    return "*[System[(EventID=1000 or EventID=1001 or EventID=1002 or EventID=1026) and " + window + "]]";
}

bool wantedEvent(const std::string& channel, int id, std::string_view provider) {
    if (channel == "System") {
        const std::string p = lowered(provider);
        return id == 4101 || p == "nvlddmkm" || p == "amdwddmg" || p == "amdkmdag" || p == "igfx";
    }
    return (id == 1000 && provider == "Application Error") || (id == 1001 && provider == "Windows Error Reporting") ||
           (id == 1002 && provider == "Application Hang") || (id == 1026 && provider == ".NET Runtime");
}

bool isOurProgramText(std::string_view text, const std::vector<std::string>& releaseRoots) {
    const std::string lower = lowered(text);
    if (hasProgram(lower, "shadps4.exe") || hasProgram(lower, "destiny.exe") || hasProgram(lower, "shadnet-server.exe") || hasD1Program(lower)) return true;
    if (hasProgram(lower, "pwsh.exe")) {
        const std::string slashed = slashLower(text);
        for (const std::string& r : releaseRoots) {
            std::string root = slashLower(r);
            while (!root.empty() && root.back() == '/') root.pop_back();
            if (!root.empty() && slashed.find(root + "/") != std::string::npos) return true;
        }
    }
    return false;
}

std::vector<WinEvent> selectOurEvents(std::vector<WinEvent> events, const std::vector<std::string>& releaseRoots, std::size_t maxApplication, std::size_t maxSystem) {
    std::stable_sort(events.begin(), events.end(), [](const WinEvent& a, const WinEvent& b) { return a.timeUtc > b.timeUtc; });
    std::vector<WinEvent> out;
    std::size_t apps = 0, systems = 0;
    for (WinEvent& e : events) {
        if (!wantedEvent(e.channel, e.id, e.provider)) continue;
        if (e.channel == "System") {
            if (systems >= maxSystem) continue;
            ++systems;
        } else {
            if (apps >= maxApplication || !isOurProgramText(e.data, releaseRoots)) continue;
            ++apps;
        }
        out.push_back(std::move(e));
    }
    return out;
}

std::string formatWindowsEvents(const std::vector<WinEvent>& events, std::string_view note) {
    std::string t =
        "Windows' own records, last 14 days: crashes, hangs and error reports that name our programs (Application log: Application Error 1000,\n"
        "Windows Error Reporting 1001, Application Hang 1002, .NET Runtime 1026), and display-driver resets (System log: 4101 and the\n"
        "nvlddmkm, amdwddmg, amdkmdag and igfx drivers). Times are UTC, newest first. Other programs' records are never included.\n";
    if (!note.empty()) t += "\n" + std::string(note) + "\n";
    if (events.empty()) t += "\nno matching records\n";
    for (const WinEvent& e : events) {
        t += "\n" + e.timeUtc + "  " + e.channel + " log  id " + std::to_string(e.id) + "  " + e.provider + "\n";
        if (!e.program.empty()) t += "  program: " + e.program + "  faulting module: " + e.module + "  exception: " + e.exception + "  offset: " + e.offset + "\n";
        std::string d = e.data;
        if (d.size() > 1200) d = d.substr(0, 1200) + " ...";
        if (!d.empty()) t += "  " + d + "\n";
    }
    return t;
}

// --- the summary ---------------------------------------------------------------------------------------------------------------------

EmulatorExit parseEmulatorExitLog(std::string_view text) {
    EmulatorExit r;
    std::size_t pos = 0;
    while (pos < text.size()) {
        std::size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        std::string line(text.substr(pos, end - pos));
        pos = end + 1;
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) line.pop_back();
        const bool isStart = startsWith(line, "started "), isExit = startsWith(line, "exited ");
        if (!isStart && !isExit) continue;
        std::string meaning;
        if (const std::size_t m = line.find(" meaning="); m != std::string::npos) {
            meaning = line.substr(m + 9);
            line.resize(m);
        }
        std::vector<std::string> words;
        for (std::size_t i = 0; i < line.size();) {
            const std::size_t sp = line.find(' ', i);
            words.push_back(line.substr(i, sp == std::string::npos ? std::string::npos : sp - i));
            if (sp == std::string::npos) break;
            i = sp + 1;
        }
        if (words.size() < 2) continue;
        (isStart ? r.startedAt : r.exitedAt) = words[1];
        (isStart ? r.started : r.exited) = true;
        for (std::size_t i = 2; i < words.size(); ++i) {
            const std::string& w = words[i];
            if (startsWith(w, "pid=")) r.pid = std::strtoul(w.c_str() + 4, nullptr, 10);
            else if (startsWith(w, "after=")) r.afterSeconds = std::strtod(w.c_str() + 6, nullptr);
            else if (startsWith(w, "code=") && w.size() > 5 && std::isdigit(static_cast<unsigned char>(w[5]))) {  // "code=?" means unreadable
                r.haveCode = true;
                r.code = std::strtoul(w.c_str() + 5, nullptr, 10);
            } else if (startsWith(w, "window=")) r.window = w.substr(7);
        }
        if (isExit) r.meaning = meaning == "-" ? std::string() : meaning;
    }
    return r;
}

std::string buildSummaryText(std::string_view releaseLabel, const SessionFacts& facts, const EmulatorExit& exitLog) {
    std::string t = "summary:\n";
    t += "  release: " + std::string(releaseLabel) + "\n";
    t += "  mode: " + (facts.mode.empty() ? std::string("unknown (the launcher has not started a session since it opened)") : facts.mode) + "\n";
    t += "  session: " + (facts.session.empty() ? std::string("unknown") : facts.session) + "\n";
    t += "  session started (UTC): " + (facts.startedUtc.empty() ? std::string("unknown") : facts.startedUtc) + "\n";
    t += "  last outcome: " + (facts.lastOutcome.empty() ? std::string("unknown") : facts.lastOutcome) + "\n";
    std::string code;
    if (exitLog.haveCode) {
        code = exitCodeText(exitLog.code) + " (from emulator-exit.log)";
        if (!exitLog.meaning.empty()) code += ", the script says: " + exitLog.meaning;
    } else if (facts.emulatorExitKnown) {
        code = exitCodeText(facts.emulatorExitCode) + " (read by the launcher)";
    } else if (exitLog.exited) {
        code = "not readable (emulator-exit.log records the end without a code)";
        if (!exitLog.meaning.empty()) code += ", the script says: " + exitLog.meaning;
    } else if (exitLog.started) {
        code = "not recorded: emulator-exit.log has a start but no end (the emulator was still running, or the script was stopped)";
    } else {
        code = "not recorded (no emulator-exit.log in the run folder, and the launcher did not see the emulator end)";
    }
    t += "  emulator exit code: " + code + "\n";
    const double secs = exitLog.exited && exitLog.afterSeconds >= 0 ? exitLog.afterSeconds : facts.secondsUntilEnd;
    t += "  seconds until the emulator ended: " + (secs >= 0 ? oneDecimal(secs) : std::string("unknown")) + "\n";
    std::string window = "unknown";
    if (exitLog.window == "yes" || exitLog.window == "no") window = exitLog.window;
    else if (facts.windowSeen == 1) window = "yes";
    else if (facts.windowSeen == 2) window = "no";
    t += "  game window seen: " + window + "\n\n";
    return t;
}

namespace {
struct FatalEntry {
    const char* look;
    const char* say;
    bool specific;
};
// The specific entries first, the generic last. One table for the report's summary and for the player's dialogs.
const FatalEntry kFatal[] = {
    {"networking:sku_manager: failed to validate signature",
     kSkuConfigDamagedText,
     true},
    {"the guest's own fatal-error ud2: it ended itself", "The game stopped itself after an error.", false},
    {"mnemonic: ud2", "The game stopped itself after an error.", false},
};
}  // namespace

std::string fatalExplanation(std::string_view log, bool specificOnly) {
    for (const FatalEntry& e : kFatal) {
        if (specificOnly && !e.specific) continue;
        if (log.find(e.look) != std::string_view::npos) return e.say;
    }
    return {};
}

std::string fatalLinesText(std::string_view log, const Redaction& hide) {
    std::string out;
    for (const FatalEntry& e : kFatal) {
        const std::size_t at = log.find(e.look);
        if (at == std::string_view::npos) continue;
        std::size_t b = log.rfind('\n', at);
        b = b == std::string_view::npos ? 0 : b + 1;
        std::size_t end = log.find('\n', at);
        if (end == std::string_view::npos) end = log.size();
        std::string line(log.substr(b, end - b));
        while (!line.empty() && line.back() == '\r') line.pop_back();
        // Hidden first, shortened after: a key or a path must not be cut in two before the redaction sees it whole.
        line = flatten(redactUserPaths(line, hide));
        if (line.size() > 400) {
            const std::size_t at2 = line.find(e.look);
            std::size_t from = at2 == std::string::npos || at2 < 120 ? 0 : at2 - 120;
            while (from > 0 && from < line.size() && (static_cast<unsigned char>(line[from]) & 0xC0) == 0x80) --from;
            std::size_t len = std::min<std::size_t>(400, line.size() - from);
            while (from + len < line.size() && (static_cast<unsigned char>(line[from + len]) & 0xC0) == 0x80) --len;
            line = (from > 0 ? "... " : "") + line.substr(from, len);
        }
        out += std::string("  known fatal line: ") + e.say + "\n    log line: " + line + "\n";
    }
    return out.empty() ? out : out + "\n";
}

// --- previous runs, siblings ------------------------------------------------------------------------------------------------------------

std::vector<std::string> siblingNames(std::string_view runFolderName) {
    std::vector<std::string> out;
    for (std::size_t at = runFolderName.find('-'); at != std::string_view::npos; at = runFolderName.find('-', at + 1)) {
        if (at + 1 < runFolderName.size()) out.emplace_back(runFolderName.substr(at + 1));
    }
    return out;
}

std::vector<SessionLogPath> sessionLogPaths(const std::filesystem::path& runPath) {
    std::vector<SessionLogPath> out;
    const std::filesystem::path parent = runPath.parent_path();
    const std::u8string name8 = runPath.filename().u8string();
    const std::string runName(name8.begin(), name8.end());
    for (const std::string& cand : siblingNames(runName)) {
        const std::u8string u(cand.begin(), cand.end());
        for (const std::filesystem::path& base : {parent, parent.parent_path()}) {
            if (base.empty() || base == runPath) continue;
            out.push_back({cand, base / std::filesystem::path(u), base / std::filesystem::path(u + u8".console")});
        }
    }
    return out;
}

std::vector<std::string> pickPreviousRuns(const std::vector<DirInfo>& dirs, const std::string& current, std::size_t count) {
    unsigned long long currentCreated = ~0ull;
    for (const DirInfo& d : dirs) {
        if (d.name == current) currentCreated = d.created;
    }
    std::vector<DirInfo> candidates;
    for (const DirInfo& d : dirs) {
        if (d.name == current || d.created >= currentCreated) continue;
        const bool isSibling = std::any_of(dirs.begin(), dirs.end(), [&](const DirInfo& other) {
            return other.name != d.name && other.name.size() > d.name.size() + 1 && endsWith(other.name, "-" + d.name);
        });
        if (!isSibling) candidates.push_back(d);
    }
    std::sort(candidates.begin(), candidates.end(), [](const DirInfo& a, const DirInfo& b) { return a.created != b.created ? a.created > b.created : a.name > b.name; });
    std::vector<std::string> out;
    for (std::size_t i = 0; i < candidates.size() && i < count; ++i) out.push_back(candidates[i].name);
    return out;
}

// --- shortening ---------------------------------------------------------------------------------------------------------------------------

std::string cutMiddle(std::string_view text, std::size_t head, std::size_t tail) {
    if (text.size() <= head + tail) return std::string(text);
    std::string_view h = text.substr(0, head);
    if (const std::size_t nl = h.rfind('\n'); nl != std::string_view::npos) h = h.substr(0, nl + 1);
    std::string_view t = text.substr(text.size() - tail);
    if (const std::size_t nl = t.find('\n'); nl != std::string_view::npos && nl + 1 < t.size()) t.remove_prefix(nl + 1);
    const std::size_t omitted = text.size() - h.size() - t.size();
    std::string out(h);
    if (!out.empty() && out.back() != '\n') out += '\n';
    out += "[... " + std::to_string(omitted) + " bytes left out here (the middle of the log) to keep the report within its size limit ...]\n";
    out += t;
    return out;
}

bool isPlaytraceName(std::string_view entryName) {
    const std::size_t slash = entryName.find_last_of("/\\");
    const std::string_view base = slash == std::string_view::npos ? entryName : entryName.substr(slash + 1);
    return base == "playtrace.txt";
}

// The time (ms) of the last "S <t> ..." or "E <t> ..." line of `text`; 0 when there is none. The marker carries it so the trace stays in time order.
static long long lastPlaytraceTime(std::string_view text) {
    while (!text.empty()) {
        if (text.back() == '\n') text.remove_suffix(1);
        const std::size_t nl = text.rfind('\n');
        const std::string_view line = nl == std::string_view::npos ? text : text.substr(nl + 1);
        if (line.size() > 2 && (line[0] == 'S' || line[0] == 'E') && line[1] == ' ') {
            long long t = 0;
            std::size_t i = 2, digits = 0;
            for (; i < line.size() && line[i] >= '0' && line[i] <= '9' && digits < 18; ++i, ++digits) t = t * 10 + (line[i] - '0');
            if (digits > 0 && (i == line.size() || line[i] == ' ')) return t;
        }
        if (nl == std::string_view::npos) break;
        text = text.substr(0, nl);
    }
    return 0;
}

std::string joinPlaytraceEnds(std::string_view head, std::string_view tail, std::size_t totalBytes, bool tailStartsLine) {
    if (const std::size_t nl = head.rfind('\n'); nl != std::string_view::npos) head = head.substr(0, nl + 1);
    else head = std::string_view();
    if (!tailStartsLine) {  // the cut fell inside a line: that partial line goes
        if (const std::size_t nl = tail.find('\n'); nl != std::string_view::npos) tail.remove_prefix(nl + 1);
        else tail = std::string_view();
    }
    const std::size_t kept = head.size() + tail.size();
    std::string out(head);
    out += "E " + std::to_string(lastPlaytraceTime(head)) + " note trimmed " + std::to_string(totalBytes > kept ? totalBytes - kept : 0) + " bytes\n";
    out += tail;
    return out;
}

std::string cutPlaytrace(std::string_view trace, std::size_t head, std::size_t tail) {
    if (trace.size() <= head + tail) return std::string(trace);
    return joinPlaytraceEnds(trace.substr(0, head), trace.substr(trace.size() - tail), trace.size(), trace[trace.size() - tail - 1] == '\n');
}

namespace {

bool isEmulatorLogName(const std::string& n) { return n == "run/emulator.log" || n == kLiveEmulatorLogName; }

bool isServerLogName(const std::string& n) {
    if (n.rfind("run/", 0) != 0 || isEmulatorLogName(n)) return false;
    const std::size_t slash = n.rfind('/');
    return n.compare(slash + 1, 8, "emulator") != 0;
}

}  // namespace

StagedTrim trimReportFilesStaged(std::vector<ReportFile> files, std::size_t maxZipBytes) {
    StagedTrim r;
    constexpr std::size_t kServerFloor = 64 * 1024, kEmulatorFloor = 256 * 1024;
    std::size_t reportAt = files.size();
    for (std::size_t i = 0; i < files.size(); ++i) {
        if (files[i].name == "report.txt") reportAt = i;
    }
    const bool hasReport = reportAt < files.size();
    const std::string original = hasReport ? files[reportAt].bytes : std::string();
    const auto note = [&] {
        if (!hasReport || (r.dropped.empty() && r.shortened.empty())) return;
        std::string n;
        if (!r.shortened.empty()) {
            n += "\nShortened to keep the report under " + mbText(maxZipBytes + kMetaReserve) + " MB:\n";
            for (const std::string& s : r.shortened) n += "  " + s + "\n";
        }
        if (!r.dropped.empty()) {
            n += "\nLeft out to keep the report under " + mbText(maxZipBytes + kMetaReserve) + " MB:\n";
            for (const std::string& s : r.dropped) n += "  " + s + "\n";
        }
        files[reportAt].bytes = original + n;
    };
    const auto fits = [&] {
        note();  // report.txt counts with the note it will carry
        return zipSize(files) <= maxZipBytes;
    };
    const auto dropAt = [&](std::size_t i) {
        r.dropped.push_back(files[i].name);
        files.erase(files.begin() + static_cast<std::ptrdiff_t>(i));
        if (hasReport && i < reportAt) --reportAt;
    };

    // 0. the play trace's middle, first of all: its start and its end (the last lines say how the run ended) stay.
    for (ReportFile& f : files) {
        if (fits()) break;
        if (!isPlaytraceName(f.name) || f.bytes.size() <= kTraceKeepHead + kTraceKeepTail) continue;
        f.bytes = cutPlaytrace(f.bytes);
        r.shortened.push_back(f.name + " (the middle was left out; the start and the end are both kept)");
    }

    // 1. the previous runs, the older first.
    for (const char* prefix : {"previous-2/", "previous-1/"}) {
        while (!fits()) {
            std::size_t big = files.size();
            for (std::size_t i = 0; i < files.size(); ++i) {
                if (files[i].name.rfind(prefix, 0) == 0 && (big == files.size() || files[i].bytes.size() > files[big].bytes.size())) big = i;
            }
            if (big == files.size()) break;
            dropAt(big);
        }
    }

    // 2. the beginnings of the server logs (a log already near the floor is left alone: its marker line adds a few bytes).
    std::set<std::string> cutServers;
    while (!fits()) {
        std::size_t big = files.size();
        for (std::size_t i = 0; i < files.size(); ++i) {
            if (isServerLogName(files[i].name) && files[i].bytes.size() > kServerFloor + 512 && (big == files.size() || files[i].bytes.size() > files[big].bytes.size())) big = i;
        }
        if (big == files.size()) break;
        files[big].bytes = tailBytes(files[big].bytes, std::max(kServerFloor, files[big].bytes.size() / 2));
        if (cutServers.insert(files[big].name).second) r.shortened.push_back(files[big].name + " (the beginning was left out)");
    }

    // 3. the middle of the emulator log: head and tail both stay.
    for (ReportFile& f : files) {
        if (!isEmulatorLogName(f.name) || fits() || f.bytes.size() <= kEmulatorFloor + 512) continue;
        const std::string whole = f.bytes;
        r.shortened.push_back(f.name + " (the middle was left out; the start and the end are both kept)");
        std::size_t target = whole.size();
        while (!fits() && target > kEmulatorFloor) {
            target = std::max(kEmulatorFloor, target / 2);
            f.bytes = cutMiddle(whole, target / 4, target - target / 4);
        }
    }
    if (fits()) {
        r.files = std::move(files);
        return r;
    }

    // 4. the largest remaining file, whole (the same rule as trimReportFiles).
    TrimResult last = trimReportFiles(std::move(files), maxZipBytes);
    for (std::string& d : last.dropped) r.dropped.push_back(std::move(d));
    r.fits = last.fits;
    r.files = std::move(last.files);
    return r;
}

}  // namespace d1l
