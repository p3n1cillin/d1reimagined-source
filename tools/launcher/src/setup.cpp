// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - first-run setup logic (see d1l/setup.h).
#include "d1l/setup.h"

#include <algorithm>
#include <cctype>
#include <cstring>
#include <fstream>
#include <iterator>
#include <system_error>

#include "d1l/json.h"

namespace d1l {

namespace fs = std::filesystem;

namespace {

// UTF-8, whatever the ANSI code page: paths.json and the rest of the launcher's strings are UTF-8.
std::string forward(const fs::path& p) {
    const std::u8string u = p.generic_u8string();
    return std::string(u.begin(), u.end());
}

bool equalsNoCase(const std::string& a, std::string_view b) {
    return a.size() == b.size() && std::equal(a.begin(), a.end(), b.begin(), [](char x, char y) {
               return std::tolower(static_cast<unsigned char>(x)) == std::tolower(static_cast<unsigned char>(y));
           });
}

bool hasDumpFiles(const fs::path& dir, std::string& missing) {
    std::error_code ec;
    if (!fs::is_regular_file(dir / "eboot.bin", ec)) {
        missing = "eboot.bin";
        return false;
    }
    if (!fs::is_regular_file(dir / "sce_sys" / "param.sfo", ec)) {
        missing = "sce_sys\\param.sfo";
        return false;
    }
    return true;
}

struct KnownTitle {
    const char* id;
    const char* region;
};
// Extend here; keep in step with $D1KnownTitles in tools/ps4_setup/D1Sfo.ps1.
constexpr KnownTitle kKnownTitles[] = {{"CUSA00219", "US"}, {"CUSA00568", "EU"}, {"CUSA01000", "JP"}};

// The known title whose id is `name` (case-insensitive), or nullptr.
const KnownTitle* knownTitle(const std::string& name) {
    for (const KnownTitle& t : kKnownTitles) {
        if (equalsNoCase(name, t.id)) return &t;
    }
    return nullptr;
}

// A text value of sce_sys/param.sfo ("" when the file or key is missing or malformed): the public SFO layout, as in
// tools/ps4_setup/D1Sfo.ps1 (header 20 bytes: "\0PSF", version, key table, data table, count; entries of 16 bytes
// { key offset u16, format u16, length u32, max length u32, data offset u32 }). Only text formats 0x0004 and 0x0204.
std::string sfoText(const fs::path& dir, std::string_view key) {
    std::ifstream in(dir / "sce_sys" / "param.sfo", std::ios::binary);
    if (!in) return {};
    const std::string b((std::istreambuf_iterator<char>(in)), std::istreambuf_iterator<char>());
    const auto u16 = [&](size_t o) { return o + 2 <= b.size() ? static_cast<unsigned>(static_cast<unsigned char>(b[o]) | static_cast<unsigned char>(b[o + 1]) << 8) : 0u; };
    const auto u32 = [&](size_t o) { return o + 4 <= b.size() ? static_cast<size_t>(u16(o)) | static_cast<size_t>(u16(o + 2)) << 16 : size_t{0}; };
    if (b.size() < 20 || b.compare(0, 4, std::string("\0PSF", 4)) != 0) return {};
    const size_t keyStart = u32(8), dataStart = u32(12), count = u32(16);
    if (count > 512 || 20 + 16 * count > b.size()) return {};
    for (size_t i = 0; i < count; ++i) {
        const size_t e = 20 + 16 * i;
        const size_t k0 = keyStart + u16(e);
        const unsigned fmt = u16(e + 2);
        if (k0 >= b.size()) return {};
        const size_t k1 = b.find('\0', k0);
        if (k1 == std::string::npos || b.compare(k0, k1 - k0, key) != 0 || k1 - k0 != key.size()) continue;
        if (fmt != 0x0004 && fmt != 0x0204) return {};
        const size_t d0 = dataStart + u32(e + 12), len = u32(e + 4);
        if (d0 + len > b.size()) return {};
        std::string v = b.substr(d0, len);
        while (!v.empty() && v.back() == '\0') v.pop_back();
        return v;
    }
    return {};
}

// The folder the emulator overlays an update from: <base folder name>-UPDATE or -patch (fork src/core/file_sys/fs.cpp).
bool isUpdateNameFor(const std::string& updateName, const std::string& baseName) {
    return equalsNoCase(updateName, baseName + "-UPDATE") || equalsNoCase(updateName, baseName + "-patch");
}

bool isDumpDir(const fs::path& dir) {
    std::error_code ec;
    return fs::is_regular_file(dir / "eboot.bin", ec) && fs::is_regular_file(dir / "sce_sys" / "param.sfo", ec);
}

// The dump folders next to `dir` (same parent, not `dir` itself).
std::vector<fs::path> siblingDumps(const fs::path& dir) {
    std::vector<fs::path> out;
    std::error_code ec;
    for (fs::directory_iterator it(dir.parent_path(), ec), end; !ec && it != end; it.increment(ec)) {
        std::error_code e2;
        if (it->is_directory(e2) && it->path().filename() != dir.filename() && isDumpDir(it->path())) out.push_back(it->path());
    }
    return out;
}

// The base for an update folder (category gp): a sibling named for it, else the one sibling of the same TITLE_ID and category gd.
bool findBaseOf(const fs::path& update, fs::path& base) {
    const std::string un = forward(update.filename());
    const std::string title = sfoText(update, "TITLE_ID");
    std::vector<fs::path> same;
    for (const fs::path& s : siblingDumps(update)) {
        if (sfoText(s, "CATEGORY") == "gp") continue;
        if (isUpdateNameFor(un, forward(s.filename()))) { base = s; return true; }
        if (!title.empty() && sfoText(s, "TITLE_ID") == title && sfoText(s, "CATEGORY") == "gd") same.push_back(s);
    }
    if (same.size() != 1) return false;
    base = same.front();
    return true;
}

// The update for a base folder: a sibling named for it, else the one sibling of the same TITLE_ID and category gp.
bool findUpdateOf(const fs::path& base, fs::path& update) {
    const std::string bn = forward(base.filename());
    const std::string title = sfoText(base, "TITLE_ID");
    std::vector<fs::path> same;
    for (const fs::path& s : siblingDumps(base)) {
        if (sfoText(s, "CATEGORY") != "gp") continue;
        if (isUpdateNameFor(forward(s.filename()), bn)) { update = s; return true; }
        if (!title.empty() && sfoText(s, "TITLE_ID") == title) same.push_back(s);
    }
    if (same.size() != 1) return false;
    update = same.front();
    return true;
}

}  // namespace

const char* knownTitleRegion(std::string_view titleId) {
    const KnownTitle* t = knownTitle(std::string(titleId));
    return t ? t->region : nullptr;
}

std::string titleIdFromParamSfoDetail(std::string_view detail) {
    // The "(CUSAxxxxx, update" group; a later note may hold other parentheses (the rename fix "(next to '<base>')").
    size_t at = 0;
    while ((at = detail.find(", update", at)) != std::string_view::npos) {
        const size_t open = detail.rfind('(', at);
        if (open != std::string_view::npos) {
            const std::string id(detail.substr(open + 1, at - open - 1));
            if (knownTitle(id)) return id;
        }
        at += 8;
    }
    return std::string();
}

bool testerModeAt(const fs::path& exeDir) {
    std::error_code ec;
    return !exeDir.empty() && fs::is_regular_file(exeDir / "bin" / "shadPS4" / "shadPS4.exe", ec);
}

ReleasePaths releasePaths(const fs::path& exeDir) {
    return {forward(exeDir / "bin" / "shadPS4"), forward(exeDir / "bin" / "servers")};
}

std::string defaultDataRoot(std::string_view localAppData) {
    if (localAppData.empty()) return {};
    return forward(pathFromUtf8(localAppData) / "D1Reimagined");
}

std::string cleanPathInput(std::string_view text) {
    const auto blank = [](char c) { return c == ' ' || c == '\t' || c == '\r' || c == '\n'; };
    for (;;) {
        while (!text.empty() && blank(text.front())) text.remove_prefix(1);
        while (!text.empty() && blank(text.back())) text.remove_suffix(1);
        if (text.size() >= 2 && text.front() == '"' && text.back() == '"') {
            text.remove_prefix(1);
            text.remove_suffix(1);
            continue;
        }
        break;
    }
    return std::string(text);
}

fs::path pathFromUtf8(std::string_view utf8) { return fs::path(std::u8string(utf8.begin(), utf8.end())); }

bool isValidUtf8(std::string_view s) {
    size_t i = 0;
    while (i < s.size()) {
        const unsigned char c = static_cast<unsigned char>(s[i]);
        size_t extra = 0;
        unsigned min = 0, cp = 0;
        if (c < 0x80) { ++i; continue; }
        if (c >= 0xC2 && c <= 0xDF) { extra = 1; min = 0x80; cp = c & 0x1F; }
        else if (c >= 0xE0 && c <= 0xEF) { extra = 2; min = 0x800; cp = c & 0x0F; }
        else if (c >= 0xF0 && c <= 0xF4) { extra = 3; min = 0x10000; cp = c & 0x07; }
        else return false;
        if (i + extra >= s.size()) return false;
        for (size_t k = 1; k <= extra; ++k) {
            const unsigned char cc = static_cast<unsigned char>(s[i + k]);
            if ((cc & 0xC0) != 0x80) return false;
            cp = (cp << 6) | (cc & 0x3F);
        }
        if (cp < min || cp > 0x10FFFF || (cp >= 0xD800 && cp <= 0xDFFF)) return false;
        i += extra + 1;
    }
    return true;
}

DumpPick pickDumpFolderText(std::string_view text) {
    const std::string cleaned = cleanPathInput(text);
    if (cleaned.empty()) {
        DumpPick r;
        r.error = "Choose your game dump folder.";
        return r;
    }
    return pickDumpFolder(pathFromUtf8(cleaned));
}

DumpPick pickDumpFolder(const fs::path& chosen) {
    DumpPick r;
    std::error_code ec;
    if (chosen.empty() || !chosen.is_absolute()) {
        r.error = "Give the full path of the folder (for example D:/dumps/CUSA00219), not a relative one.";
        return r;
    }
    if (!fs::is_directory(chosen, ec)) {
        r.error = "That folder does not exist.";
        return r;
    }
    // Descend through single known-title children (the folder itself, its parent, or D:\CUSA00219\CUSA00219) until eboot.bin shows.
    fs::path dump = chosen.has_filename() ? chosen : chosen.parent_path();  // "...\CUSA00219\" -> "...\CUSA00219"
    for (int depth = 0; depth < 3 && !fs::exists(dump / "eboot.bin", ec); ++depth) {
        std::vector<fs::path> hits;
        for (fs::directory_iterator it(dump, ec), end; !ec && it != end; it.increment(ec)) {
            std::error_code e2;
            if (it->is_directory(e2) && knownTitle(forward(it->path().filename()))) hits.push_back(it->path());
        }
        if (hits.size() > 1) {
            r.error = "More than one Destiny title folder (such as CUSA00219) is in there. Pick the one you want directly.";
            return r;
        }
        if (hits.empty()) break;
        dump = hits.front();
    }
    // A parent holding exactly one base (category gd) and one update (gp) of one known title, whatever the folders are called.
    fs::path pairUpdate;
    if (!fs::exists(dump / "eboot.bin", ec)) {
        std::vector<fs::path> gd, gp;
        for (fs::directory_iterator it(dump, ec), end; !ec && it != end; it.increment(ec)) {
            std::error_code e2;
            if (!it->is_directory(e2) || !isDumpDir(it->path()) || !knownTitle(sfoText(it->path(), "TITLE_ID"))) continue;
            (sfoText(it->path(), "CATEGORY") == "gp" ? gp : gd).push_back(it->path());
        }
        if (gd.size() == 1 && gp.size() == 1 && sfoText(gd[0], "TITLE_ID") == sfoText(gp[0], "TITLE_ID")) {
            dump = gd[0];
            pairUpdate = gp[0];
        }
    }
    if (!fs::exists(dump / "eboot.bin", ec) && !knownTitle(forward(dump.filename()))) {
        r.error = "No Destiny title folder (such as CUSA00219) was found there. Pick the title folder (the one holding eboot.bin) or the folder that contains it.";
        return r;
    }
    std::string missing;
    if (!hasDumpFiles(dump, missing)) {
        r.error = "The " + forward(dump.filename()) + " folder is incomplete: " + missing + " was not found in " + forward(dump) + ".";
        return r;
    }
    // The update folder itself: the emulator is pointed at its base, which overlays the update.
    if (pairUpdate.empty() && sfoText(dump, "CATEGORY") == "gp") {
        fs::path base;
        if (!findBaseOf(dump, base)) {
            r.error = "The " + forward(dump.filename()) + " folder is a game update (category gp) and its base folder was not found next to it. Keep the base and the update dump folders side by side and pick the base.";
            return r;
        }
        pairUpdate = dump;
        dump = base;
    } else if (pairUpdate.empty() && sfoText(dump, "CATEGORY") == "gd") {
        findUpdateOf(dump, pairUpdate);  // the base with its update beside it
    }
    r.ok = true;
    r.folder = forward(dump);
    if (!pairUpdate.empty()) {
        r.update = forward(pairUpdate);
        const std::string bn = forward(dump.filename()), un = forward(pairUpdate.filename());
        if (!isUpdateNameFor(un, bn)) {
            r.note = "The update folder '" + un + "' is not named for the emulator to overlay it. Rename it to '" + bn + "-UPDATE' (next to '" + bn + "'); nothing was renamed for you.";
        }
    }
    return r;
}

bool mergePathsJson(std::string_view existing, std::string_view root, std::string_view game, std::string_view shadps4,
                    std::string_view serverBin, std::string& out, std::string& error) {
    Json doc = Json::object();
    const bool blank = std::all_of(existing.begin(), existing.end(), [](char c) { return std::isspace(static_cast<unsigned char>(c)) != 0; });
    if (!blank) {
        std::string_view text = existing;
        if (text.substr(0, 3) == "\xEF\xBB\xBF") text.remove_prefix(3);
        if (!Json::parse(text, doc, error)) {
            error = "the existing paths.json is not valid JSON (" + error + ")";
            return false;
        }
        if (!doc.isObject()) {
            error = "the existing paths.json is not a JSON object";
            return false;
        }
    }
    doc["root"] = Json::string(std::string(root));
    doc["game"] = Json::string(std::string(game));
    doc["shadps4"] = Json::string(std::string(shadps4));
    doc["server_bin"] = Json::string(std::string(serverBin));
    out = doc.dump() + "\n";
    return true;
}

bool refreshReleasePathsJson(std::string_view existing, std::string_view shadps4, std::string_view serverBin, std::string& out) {
    if (std::all_of(existing.begin(), existing.end(), [](char c) { return std::isspace(static_cast<unsigned char>(c)) != 0; })) return false;
    if (existing.substr(0, 3) == "\xEF\xBB\xBF") existing.remove_prefix(3);
    Json doc;
    std::string error;
    if (!Json::parse(existing, doc, error) || !doc.isObject()) return false;
    bool changed = false;
    const auto point = [&](const char* key, std::string_view value) {
        const Json* now = doc.find(key);
        if (!now || !now->isString() || value.empty() || now->asString() == value) return;
        doc[key] = Json::string(std::string(value));
        changed = true;
    };
    point("shadps4", shadps4);
    point("server_bin", serverBin);
    if (!changed) return false;
    out = doc.dump() + "\n";
    return true;
}

bool parseCheckLine(std::string_view line, CheckResult& out) {
    while (!line.empty() && (line.back() == '\r' || line.back() == ' ' || line.back() == '\t')) line.remove_suffix(1);
    if (line.substr(0, 3) == "\xEF\xBB\xBF") line.remove_prefix(3);
    while (!line.empty() && (line.front() == ' ' || line.front() == '\t')) line.remove_prefix(1);
    if (line.empty() || line.front() != '{') return false;
    Json j;
    std::string err;
    if (!Json::parse(line, j, err) || !j.isObject()) return false;
    const Json* id = j.find("check");
    const Json* ok = j.find("ok");
    if (!id || !id->isString() || id->asString().empty() || !ok || ok->type() != Json::Type::Bool) return false;
    CheckResult c;
    c.id = id->asString();
    c.ok = ok->asBool();
    if (const Json* d = j.find("detail"); d && d->isString()) c.detail = d->asString();
    if (const Json* f = j.find("fix"); f && f->isString()) c.fix = f->asString();
    out = std::move(c);
    return true;
}

std::string serversFromCheckOutput(std::string_view text) {
    size_t pos = 0;
    while (pos <= text.size()) {
        size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        std::string_view line = text.substr(pos, end - pos);
        pos = end + 1;
        if (line.substr(0, 3) == "\xEF\xBB\xBF") line.remove_prefix(3);
        while (!line.empty() && (line.front() == ' ' || line.front() == '\t')) line.remove_prefix(1);
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ' || line.back() == '\t')) line.remove_suffix(1);
        if (line.empty() || line.front() != '{') continue;
        Json j;
        std::string err;
        if (!Json::parse(line, j, err) || !j.isObject() || j.find("check")) continue;
        const Json* s = j.find("servers");
        if (!s || !s->isString()) continue;
        if (s->asString() == "hosted" || s->asString() == "local") return s->asString();
        return {};
    }
    return {};
}

std::vector<CheckResult> parseCheckOutput(std::string_view text) {
    std::vector<CheckResult> all;
    size_t pos = 0;
    while (pos <= text.size()) {
        size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        CheckResult c;
        if (parseCheckLine(text.substr(pos, end - pos), c)) all.push_back(std::move(c));
        pos = end + 1;
    }
    return all;
}

bool allChecksPassed(const std::vector<CheckResult>& checks, unsigned long exitCode) {
    // sku_config is a warning: it is shown as a failed row but never keeps the setup from being ready.
    return exitCode == 0 && !checks.empty() && std::all_of(checks.begin(), checks.end(), [](const CheckResult& c) { return c.ok || isWarningCheckId(c.id); });
}

bool checkFailed(const std::vector<CheckResult>& checks, std::string_view id) {
    return std::any_of(checks.begin(), checks.end(), [&](const CheckResult& c) { return !c.ok && c.id == id; });
}

std::string toCrlf(std::string_view text) {
    std::string out;
    out.reserve(text.size() + text.size() / 16);
    for (std::size_t i = 0; i < text.size(); ++i) {
        const char c = text[i];
        if (c == '\r') {
            if (i + 1 < text.size() && text[i + 1] == '\n') ++i;
            out += "\r\n";
        } else if (c == '\n') {
            out += "\r\n";
        } else {
            out.push_back(c);
        }
    }
    return out;
}

std::string describeCheck(const CheckResult& c) {
    std::string s = std::string(c.ok ? "\xE2\x9C\x93 " : "\xE2\x9C\x97 ") + c.id;
    if (!c.detail.empty()) s += ": " + c.detail;
    if (!c.ok && !c.fix.empty()) s += "\r\n      Fix: " + c.fix;
    return s;
}

bool isWarningCheckId(std::string_view id) { return id == "sku_config" || id == kSkuSizeCheckId; }

bool skuConfigHeaderGood(std::string_view firstBytes) {
    static const char kHead[8] = {1, 0, 0, 0, 0, 0, 0, 0};
    return firstBytes.size() >= 8 && std::memcmp(firstBytes.data(), kHead, 8) == 0;
}

bool skuConfigGood(bool exists, unsigned long long size, std::string_view firstBytes) {
    return exists && size == kSkuConfigSize && skuConfigHeaderGood(firstBytes);
}

CheckResult skuConfigCheck(bool exists, bool readable, unsigned long long size, std::string_view firstBytes) {
    CheckResult c;
    c.id = kSkuFileCheckId;
    if (!exists || (readable && !skuConfigHeaderGood(firstBytes))) {  // missing, or the game's own two header words are wrong: it ends itself, so the start is refused
        c.detail = kSkuConfigDamagedText;
        return c;
    }
    if (!readable) {  // there, but this check could not read it: a note, not a refusal
        c.id = kSkuSizeCheckId;
        c.detail = kSkuConfigUnreadableText;
        return c;
    }
    if (size != kSkuConfigSize) {  // the header is right; the size is only what one tested copy had: a note, not a refusal
        c.id = kSkuSizeCheckId;
        c.detail = kSkuConfigSizeText;
        return c;
    }
    c.ok = true;
    c.detail = "sku_config.txt is 440 bytes with the expected start";
    return c;
}

std::string plainCheckLabel(std::string_view id) {
    static const struct {
        std::string_view id, label;
    } kLabels[] = {{"pwsh", "PowerShell 7"},
                   {"game", "Game dump"},
                   {"eboot_pin", "Game executable"},
                   {"param_sfo", "Game info (param.sfo)"},
                   {"packages", "Game packages"},
                   {"sku_config", "Game file sku_config.txt"},
                   {kSkuFileCheckId, "Game file sku_config.txt (present, header)"},
                   {kSkuSizeCheckId, "Game file sku_config.txt (size)"},
                   {"manifest", "Served manifest"},
                   {"eboot_elf", "Server executable image"},
                   {"emulator", "Emulator"},
                   {"emulator_config", "Emulator settings"},
                   {"servers", "Servers"},
                   {"network", "Network"},
                   {"relay", "Server connection program"},
                   {kKeyCheckId, "Your tester key"}};
    for (const auto& l : kLabels) {
        if (l.id == id) return std::string(l.label);
    }
    return std::string(id);
}

std::size_t passedCount(const std::vector<CheckResult>& checks) {
    std::size_t n = 0;
    for (const CheckResult& c : checks) n += c.ok ? 1 : 0;
    return n;
}

std::string blockingChecksText(const std::vector<CheckResult>& checks) {
    std::string out;
    for (const CheckResult& c : checks) {
        if (c.ok || c.id == "emulator_config" || isWarningCheckId(c.id)) continue;
        if (!out.empty()) out += "\n";
        out += describeCheck(c);
    }
    return out;
}

bool hasWarning(const std::vector<CheckResult>& checks) {
    return std::any_of(checks.begin(), checks.end(), [](const CheckResult& c) { return !c.ok && isWarningCheckId(c.id); });
}

Offers offersFor(const std::vector<CheckResult>& checks, bool pwshFound) {
    Offers o;
    o.installPwsh = !pwshFound || checkFailed(checks, "pwsh");
    if (pwshFound) {
        o.prepareData = checkFailed(checks, "manifest") || checkFailed(checks, "eboot_elf");
        o.network = checkFailed(checks, "network");
    }
    return o;
}

Command setupCheckCommand(std::string_view pwsh, std::string_view script) {
    Command c;
    c.words = {std::string(pwsh), "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", std::string(script), "-Json"};
    return c;
}

Command setupMakeManifestCommand(std::string_view pwsh, std::string_view script) {
    Command c;
    c.words = {std::string(pwsh), "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", std::string(script), "-MakeManifest"};
    return c;
}

Command setupRenameUpdateCommand(std::string_view pwsh, std::string_view script) {
    Command c;
    c.words = {std::string(pwsh), "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", std::string(script), "-RenameUpdate"};
    return c;
}

bool parseFindGame(std::string_view text, FindResult& out) {
    bool found = false;
    size_t pos = 0;
    while (pos <= text.size()) {
        size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        std::string_view line = text.substr(pos, end - pos);
        pos = end + 1;
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ' || line.back() == '\t')) line.remove_suffix(1);
        if (line.substr(0, 3) == "\xEF\xBB\xBF") line.remove_prefix(3);
        while (!line.empty() && (line.front() == ' ' || line.front() == '\t')) line.remove_prefix(1);
        if (line.empty() || line.front() != '{') continue;
        Json j;
        std::string err;
        if (!Json::parse(line, j, err) || !j.isObject()) continue;
        const Json* cands = j.find("candidates");
        if (!cands || cands->type() != Json::Type::Array) continue;
        FindResult r;
        for (const Json& c : cands->items()) {
            if (!c.isObject()) continue;
            GameCandidate g;
            const auto str = [&](const char* key, std::string& dst) {
                if (const Json* v = c.find(key); v && v->isString()) dst = v->asString();
            };
            str("path", g.path);
            str("title_id", g.titleId);
            str("version", g.version);
            str("region", g.region);
            str("reason", g.reason);
            if (const Json* v = c.find("supported"); v && v->type() == Json::Type::Bool) g.supported = v->asBool();
            else if (v && v->type() == Json::Type::Null && c.find("path")) g.unverified = true;  // "supported": null
            if (g.path.empty()) continue;
            r.candidates.push_back(std::move(g));
        }
        if (const Json* s = j.find("searched"); s && s->type() == Json::Type::Array) {
            for (const Json& v : s->items()) {
                if (v.isString()) r.searched.push_back(v.asString());
            }
        }
        if (const Json* t = j.find("timed_out"); t && t->type() == Json::Type::Bool) r.timedOut = t->asBool();
        out = std::move(r);
        found = true;
    }
    return found;
}

Command setupFindGameCommand(std::string_view pwsh, std::string_view script) {
    Command c;
    c.words = {std::string(pwsh), "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", std::string(script), "-FindGame", "-Json"};
    return c;
}

std::vector<GameCandidate> supportedCandidates(const FindResult& r) {
    std::vector<GameCandidate> v;
    for (const GameCandidate& c : r.candidates) {
        if (c.usable()) v.push_back(c);
    }
    return v;
}

NextStep nextStepFor(const std::vector<CheckResult>& checks, bool pwshFound) {
    if (!pwshFound || checkFailed(checks, "pwsh")) return NextStep::InstallPowerShell;
    if (checks.empty()) return NextStep::Unknown;
    for (const char* id : {"game", "eboot_pin", "param_sfo", "packages", kSkuFileCheckId}) {
        if (checkFailed(checks, id)) return NextStep::FindGame;
    }
    if (checkFailed(checks, "manifest") || checkFailed(checks, "eboot_elf")) return NextStep::PrepareData;
    if (checkFailed(checks, "network")) return NextStep::SetupNetwork;
    // emulator_config is written by a session start, so it never blocks; the emulator and servers come with the release.
    if (checkFailed(checks, "emulator") || checkFailed(checks, "servers")) return NextStep::FixRelease;
    for (const CheckResult& c : checks) {
        // sku_config is a warning (a text-mode copy of the file looks the same as a valid one by chance): it shows, it never blocks.
        if (!c.ok && c.id != "emulator_config" && !isWarningCheckId(c.id)) return NextStep::FixRelease;
    }
    return NextStep::Play;
}

NextStep nextStepFor(const std::vector<CheckResult>& checks, bool pwshFound, bool keyMissing) {
    const NextStep base = nextStepFor(checks, pwshFound);
    if (!keyMissing) return base;
    switch (base) {
    case NextStep::Unknown:
    case NextStep::InstallPowerShell:
    case NextStep::FindGame:
    case NextStep::None:
    case NextStep::EnterKey: return base;
    case NextStep::PrepareData:
    case NextStep::SetupNetwork:
    case NextStep::FixRelease:
    case NextStep::Play: break;
    }
    return NextStep::EnterKey;
}

std::string nextStepLabel(NextStep s) {
    switch (s) {
    case NextStep::EnterKey: return "Add your tester key";
    case NextStep::InstallPowerShell: return "Install PowerShell 7";
    case NextStep::FindGame: return "Find your game";
    case NextStep::PrepareData: return "Prepare game data";
    case NextStep::SetupNetwork: return "Set up the network (needs admin once)";
    case NextStep::FixRelease: return "Open Setup";
    case NextStep::Play: return "Play";
    case NextStep::Unknown:
    case NextStep::None: break;
    }
    return "Open Setup";
}

std::string nextStepHint(NextStep s) {
    switch (s) {
    case NextStep::EnterKey: return "Paste the key from our Discord once. Destiny keeps it for next time.";
    case NextStep::InstallPowerShell: return "Destiny needs PowerShell 7 to run its checks. A message shows how to install it.";
    case NextStep::FindGame: return "The launcher looks for your own dump of Destiny (update 01.33; US or a region whose executable matches) on this PC.";
    case NextStep::PrepareData: return "Makes the files the local servers read from your dump. It runs once, on this PC.";
    case NextStep::SetupNetwork: return "Windows asks you to approve one administrator step, once, to set up the local network.";
    case NextStep::FixRelease: return "Something in this copy of the release is missing. Setup shows what.";
    case NextStep::Play: return "Everything is ready.";
    case NextStep::Unknown:
    case NextStep::None: break;
    }
    return "Setup has not been checked yet.";
}

FixAction fixActionFor(std::string_view id) {
    if (id == "pwsh") return FixAction::InstallPowerShell;
    if (id == "game") return FixAction::FindGame;
    if (id == "eboot_pin" || id == "param_sfo" || id == "packages" || id == kSkuFileCheckId) return FixAction::ChooseFolder;
    if (id == "manifest" || id == "eboot_elf") return FixAction::PrepareData;
    if (id == "network") return FixAction::SetupNetwork;
    return FixAction::None;
}

std::string fixActionLabel(FixAction a) {
    switch (a) {
    case FixAction::InstallPowerShell: return "Install PowerShell 7";
    case FixAction::FindGame: return "Find my game";
    case FixAction::ChooseFolder: return "Choose folder";
    case FixAction::PrepareData: return "Prepare";
    case FixAction::SetupNetwork: return "Set up";
    case FixAction::RenameUpdate: return "Rename update folder";
    case FixAction::None: break;
    }
    return {};
}

std::string plainProblem(std::string_view id) {
    static const struct {
        std::string_view id, sentence;
    } kSentences[] = {
        {"pwsh", "PowerShell 7 is missing, and Destiny needs it to run its checks."},
        {"game", "Destiny cannot see your game dump yet."},
        {"eboot_pin", "This copy of the game is not the supported version (update 01.33)."},
        {"param_sfo", "The folder you chose does not look like a Destiny dump."},
        {"packages", "The dump has no packages folder with the game files."},
        {kSkuFileCheckId, kSkuConfigDamagedText},
        {kSkuSizeCheckId, kSkuConfigSizeText},
        {"sku_config", "sku_config.txt looks changed by a text-mode copy (FTP programs do this to .txt files). If the game closes right after it starts, copy sku_config.txt again with the transfer type set to Binary."},
        {"manifest", "The game data has not been prepared yet."},
        {"eboot_elf", "The game's executable has not been prepared yet."},
        {"emulator", "The emulator that comes with this release is missing."},
        {"emulator_config", "The emulator's settings file is not ready."},
        {"servers", "The local game servers that come with this release are missing."},
        {"network", "The private game network is not set up yet."},
        {"relay", "The program that connects Destiny to our servers is missing from this release."},
        {kKeyCheckId, "Destiny needs your tester key to connect to our servers."}};
    for (const auto& s : kSentences) {
        if (s.id == id) return std::string(s.sentence);
    }
    return {};
}

bool needsUpdateRename(const CheckResult& c) {
    return c.id == "param_sfo" && !c.ok && c.detail.find(kRenameUpdateMarker) != std::string::npos;
}

FixAction fixActionFor(const CheckResult& c) { return needsUpdateRename(c) ? FixAction::RenameUpdate : fixActionFor(c.id); }

std::string plainProblem(const CheckResult& c) {
    if (needsUpdateRename(c)) return "Your game update folder needs a new name before the emulator will use it.";
    return plainProblem(c.id);
}

bool guidedStepDone(const std::vector<CheckResult>& checks, GuidedStep step) {
    if (checks.empty()) return false;
    const auto anyFailed = [&](std::initializer_list<const char*> ids) {
        for (const char* id : ids) {
            if (checkFailed(checks, id)) return true;
        }
        return false;
    };
    const auto has = [&](const char* id) {
        for (const CheckResult& c : checks) {
            if (c.id == id) return true;
        }
        return false;
    };
    // A step is done only when its own checks are in the results and none of them failed.
    switch (step) {
    case GuidedStep::FindGame: return has("game") && !anyFailed({"game", "eboot_pin", "param_sfo", "packages"});
    case GuidedStep::PrepareData:
        return has("manifest") && has("eboot_elf") && !anyFailed({"game", "eboot_pin", "param_sfo", "packages", "manifest", "eboot_elf"});
    case GuidedStep::Network: return has("network") && !anyFailed({"network"});
    case GuidedStep::Verify: return nextStepFor(checks, true) == NextStep::Play;
    }
    return false;
}

GuidedDo guidedNext(const std::vector<CheckResult>& checks, bool pwshFound, bool dumpUsable, const GuidedProgress& tried, bool keyMissing) {
    if (!pwshFound) return GuidedDo::NeedsPowerShell;
    if (!dumpUsable) return tried.findTried ? GuidedDo::NeedsGame : GuidedDo::Find;
    if (tried.failed) return GuidedDo::StepFailed;                   // a step ended with a failure note: stop, never retry (or re-ask for UAC)
    if (!tried.checked) return GuidedDo::Check;
    if (checks.empty()) return GuidedDo::StepFailed;                 // a check was tried and gave nothing (timeout, crash): stop, do not loop
    for (const CheckResult& c : checks) {
        // The update folder's name: rename it once; a still-failing row after that stops the run (never a second rename or a loop).
        if (needsUpdateRename(c)) return tried.renameTried ? GuidedDo::StepFailed : GuidedDo::RenameUpdate;
    }
    switch (nextStepFor(checks, true, keyMissing)) {
    case NextStep::EnterKey: return GuidedDo::NeedsKey;
    case NextStep::InstallPowerShell: return GuidedDo::NeedsPowerShell;
    case NextStep::FindGame: return GuidedDo::NeedsGame;
    case NextStep::PrepareData: return tried.prepareTried ? GuidedDo::NeedsData : GuidedDo::Prepare;
    case NextStep::SetupNetwork: return tried.networkTried ? GuidedDo::NeedsNetwork : GuidedDo::Network;
    case NextStep::FixRelease: return GuidedDo::NeedsRelease;
    case NextStep::Play: return GuidedDo::Done;
    case NextStep::Unknown:
    case NextStep::None: break;
    }
    return GuidedDo::StepFailed;  // nothing known to do: stop rather than re-check forever
}

bool hasCheck(const std::vector<CheckResult>& checks, std::string_view id) {
    return std::any_of(checks.begin(), checks.end(), [&](const CheckResult& c) { return c.id == id; });
}

std::vector<StepMark> hostedSteps(const std::vector<CheckResult>& checks, bool keyOk) {
    std::vector<StepMark> steps;
    steps.push_back({"Find your game", guidedStepDone(checks, GuidedStep::FindGame)});
    steps.push_back({"Your tester key", keyOk});
    steps.push_back({"Check everything", keyOk && nextStepFor(checks, true) == NextStep::Play});
    return steps;
}

ExtraButtons extraButtonsFor(const std::vector<CheckResult>& checks) {
    ExtraButtons b;
    b.prepareData = hasCheck(checks, "manifest") || hasCheck(checks, "eboot_elf");
    b.network = hasCheck(checks, "network");
    return b;
}

CheckCount countChecks(const std::vector<CheckResult>& checks, bool hosted, bool keyOk) {
    CheckCount n;
    if (checks.empty()) return n;
    n.passed = static_cast<int>(passedCount(checks));
    n.total = static_cast<int>(checks.size());
    if (hosted) {
        n.total += 1;
        n.passed += keyOk ? 1 : 0;
    }
    return n;
}

std::string lowDiskWarning(unsigned long long freeBytes, std::string_view drive) {
    if (freeBytes >= kLowDiskBytes) return {};
    const unsigned long long mb = freeBytes / (1024ull * 1024ull);
    std::string d = drive.empty() ? std::string("the data folder's drive") : std::string(drive);
    return "Only " + std::to_string(mb) + " MB is free on " + d +
           ". Preparing the game data needs about 30 MB, and each run folder more. Free some space or choose another data folder.";
}

// --- after the network setup ended ----------------------------------------------------------------------------------

namespace {

// A line of the setup's log without the time stamp ("2026-12-07T09:05:03 ") the script puts in front of it.
std::string_view withoutStamp(std::string_view line) {
    if (line.size() > 20 && line[4] == '-' && line[7] == '-' && line[10] == 'T' && line[13] == ':' && line[16] == ':' && line[19] == ' ') return line.substr(20);
    return line;
}

bool beginsWith(std::string_view s, std::string_view p) { return s.size() >= p.size() && s.compare(0, p.size(), p) == 0; }

// One line of text for a window: no control characters, at most `max` bytes (not cut inside a UTF-8 character).
std::string oneLine(std::string_view s, size_t max) {
    std::string out;
    for (const char c : s) out.push_back(static_cast<unsigned char>(c) < 0x20 ? ' ' : c);
    while (!out.empty() && out.back() == ' ') out.pop_back();
    if (out.size() > max) {
        size_t cut = max;
        while (cut > 0 && (static_cast<unsigned char>(out[cut]) & 0xC0) == 0x80) --cut;
        out.resize(cut);
    }
    return out;
}

}  // namespace

NetworkFailure parseNetworkSetupLog(std::string_view log) {
    constexpr std::string_view kStep = "The network setup failed in this step: ", kReason = "Reason: ";
    if (beginsWith(log, "\xEF\xBB\xBF")) log.remove_prefix(3);
    NetworkFailure found;
    size_t pos = 0;
    while (pos < log.size()) {
        size_t end = log.find('\n', pos);
        if (end == std::string_view::npos) end = log.size();
        std::string_view line = log.substr(pos, end - pos);
        pos = end + 1;
        while (!line.empty() && (line.back() == '\r' || line.back() == ' ')) line.remove_suffix(1);
        line = withoutStamp(line);
        if (beginsWith(line, kStep)) {
            found.step = oneLine(line.substr(kStep.size()), 120);
            found.reason.clear();  // a reason belongs to the step line before it
        } else if (beginsWith(line, kReason) && !found.step.empty()) {
            found.reason = oneLine(line.substr(kReason.size()), 300);
        }
    }
    return found;
}

std::string networkSetupNote(unsigned long exitCode, std::string_view log, bool logIsFromThisSetup) {
    const std::string code = " [exit code " + std::to_string(exitCode) + "]";
    const std::string again = "Press \"Set up network\" to try again. If it fails again, press \"Save bug report\" and send us the file.";
    switch (exitCode) {
    case 1:
        return "The network setup could not start, or it was not run as administrator. Press \"Set up network\" again and say yes to the Windows prompt." + code;
    case 2: {
        if (logIsFromThisSetup && log.find("Could not add the adapter automatically") != std::string_view::npos) {
            return "The network setup could not add the virtual network adapter by itself. Follow the numbered steps in its window to add it by hand, "
                   "then press \"Set up network\" again." + code;
        }
        return "The network setup needs the PC to restart, or the virtual network adapter has to be added by hand. Restart the PC and press "
               "\"Set up network\" again. If its window shows numbered steps, follow them first." + code;
    }
    case 4:
        return "The network setup made the address, but some firewall rules could not be made. Press \"Set up network\" again. If it fails the same way "
               "again, press \"Save bug report\" and send us the file." + code;
    case 3: {
        const NetworkFailure failure = logIsFromThisSetup ? parseNetworkSetupLog(log) : NetworkFailure{};
        if (failure.step.empty()) return "A step of the network setup did not work. " + again + code;
        std::string text = "The network setup stopped at: " + failure.step + ".";
        if (!failure.reason.empty()) text += "\nReason: " + failure.reason;
        if (failure.step == "write the hosts redirects") text += "\nAn antivirus may be protecting the Windows hosts file.";
        return text + "\n" + again + code;
    }
    default: return "The network setup ended with exit code " + std::to_string(exitCode) + ".";
    }
}

std::vector<std::string> networkSetupLogFolders(const StagingInputs& in) {
    std::vector<std::string> out;
    const auto add = [&out](std::string folder) {
        while (folder.size() > 3 && (folder.back() == '\\' || folder.back() == '/')) folder.pop_back();
        if (!folder.empty() && std::find(out.begin(), out.end(), folder) == out.end()) out.push_back(folder);
    };
    const auto below = [&add](std::string base, const char* tail) {
        while (base.size() > 3 && (base.back() == '\\' || base.back() == '/')) base.pop_back();
        add(base + tail);
    };
    // Every place the script could have resolved Staging to, whichever of the settings are really in force (the order only decides
    // ties; the caller takes the newest file of each name over all of them).
    add(in.envStaging);
    add(in.cfgStaging);
    for (const std::string* w : {&in.envWorkspace, &in.cfgWorkspace}) {
        if (!w->empty()) below(*w, "\\cfw-staging");
    }
    for (const std::string* r : {&in.envRoot, &in.cfgRoot, &in.defaultRoot}) {
        if (!r->empty()) below(*r, "\\d1preservation-main\\cfw-staging");
    }
    if (!in.pathsJsonFolder.empty()) below(in.pathsJsonFolder, "\\staging");  // tester mode (a game folder and no workspace)
    add(in.tempFolder);
    return out;
}

}  // namespace d1l
