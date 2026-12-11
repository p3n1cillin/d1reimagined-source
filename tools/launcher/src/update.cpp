// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - updating at start, the pure parts (see update.h).
#include "update.h"

#include <algorithm>
#include <cctype>
#include <map>
#include <set>

#include "d1l/json.h"

namespace d1l {
namespace {

bool isDigit(char c) { return c >= '0' && c <= '9'; }

// One to nine digits, then the end or a dot: reads a number and moves `i` past it.
bool readPart(std::string_view s, std::size_t& i, int& out) {
    const std::size_t start = i;
    long long v = 0;
    while (i < s.size() && isDigit(s[i])) {
        v = v * 10 + (s[i] - '0');
        if (i - start >= 9) return false;
        ++i;
    }
    if (i == start) return false;
    out = static_cast<int>(v);
    return true;
}

bool hasPrefixNoCase(std::string_view s, std::string_view prefix) {
    return s.size() >= prefix.size() && lowerAscii(s.substr(0, prefix.size())) == prefix;
}

bool isReservedDeviceName(std::string_view segment) {
    const std::size_t dot = segment.find('.');
    const std::string stem = lowerAscii(segment.substr(0, dot));
    if (stem == "con" || stem == "prn" || stem == "aux" || stem == "nul") return true;
    if (stem.size() == 4 && (stem.rfind("com", 0) == 0 || stem.rfind("lpt", 0) == 0)) {
        return stem[3] >= '1' && stem[3] <= '9';
    }
    return false;
}

}  // namespace

std::string lowerAscii(std::string_view s) {
    std::string out(s);
    for (char& c : out) {
        if (c >= 'A' && c <= 'Z') c = static_cast<char>(c - 'A' + 'a');
    }
    return out;
}

bool parseVersion(std::string_view text, Version& out) {
    std::size_t i = 0;
    Version v;
    if (!readPart(text, i, v.major) || i >= text.size() || text[i] != '.') return false;
    ++i;
    if (!readPart(text, i, v.minor) || i >= text.size() || text[i] != '.') return false;
    ++i;
    if (!readPart(text, i, v.patch) || i != text.size()) return false;
    out = v;
    return true;
}

bool parseReleaseTag(std::string_view tag, Version& out) {
    return tag.size() > 1 && tag[0] == 'v' && parseVersion(tag.substr(1), out);
}

int compareVersions(const Version& a, const Version& b) {
    if (a.major != b.major) return a.major < b.major ? -1 : 1;
    if (a.minor != b.minor) return a.minor < b.minor ? -1 : 1;
    if (a.patch != b.patch) return a.patch < b.patch ? -1 : 1;
    return 0;
}

std::string versionText(const Version& v) { return std::to_string(v.major) + "." + std::to_string(v.minor) + "." + std::to_string(v.patch); }

std::string releaseVersionText(std::string_view text) {
    const std::string_view key = "tester release ";
    const std::size_t at = text.find(key);
    if (at == std::string_view::npos) return {};
    const std::size_t end = text.find_first_of("\r\n", at);
    std::string version(text.substr(at + key.size(), end == std::string_view::npos ? std::string_view::npos : end - at - key.size()));
    while (!version.empty() && version.back() == ' ') version.pop_back();
    return version;
}

bool installedVersion(std::string_view releaseTxt, Version& out) { return parseVersion(releaseVersionText(releaseTxt), out); }

bool isNewer(const Version& latest, const Version& installed) { return compareVersions(latest, installed) > 0; }

bool urlAllowed(std::string_view url) {
    std::string_view rest;
    bool secure = false;
    if (url.size() > 8 && lowerAscii(url.substr(0, 8)) == "https://") {
        rest = url.substr(8);
        secure = true;
    } else if (url.size() > 7 && lowerAscii(url.substr(0, 7)) == "http://") {
        rest = url.substr(7);
    } else {
        return false;
    }
    const std::size_t end = rest.find_first_of("/?#");
    const std::string_view authority = rest.substr(0, end);
    if (authority.empty() || authority.find('@') != std::string_view::npos || authority.find('\\') != std::string_view::npos) return false;
    for (const char c : authority) {
        if (static_cast<unsigned char>(c) <= ' ' || static_cast<unsigned char>(c) >= 0x7f) return false;
    }
    if (secure) return true;
    std::string_view host = authority;
    const std::size_t colon = host.find(':');
    if (colon != std::string_view::npos) {
        const std::string_view port = host.substr(colon + 1);
        if (port.empty() || !std::all_of(port.begin(), port.end(), isDigit)) return false;
        host = host.substr(0, colon);
    }
    const std::string h = lowerAscii(host);
    return h == "127.0.0.1" || h == "localhost";
}

std::string zipNameFor(const Version& v) { return "ProjectTiger-tester-" + versionText(v) + ".zip"; }

// The name launchers 0.1.14 and older look for; a release still publishes the same zip under it. Used here only when the
// ProjectTiger- name is absent.
static std::string legacyZipNameFor(const Version& v) { return "D1Reimagined-tester-" + versionText(v) + ".zip"; }

bool parseLatestRelease(std::string_view json, ReleaseInfo& out, std::string& why) {
    Json root;
    std::string error;
    if (!Json::parse(json, root, error) || !root.isObject()) {
        why = "the release answer is not valid JSON";
        return false;
    }
    if (const Json* draft = root.find("draft"); draft && draft->asBool()) {
        why = "the latest release is a draft";
        return false;
    }
    if (const Json* pre = root.find("prerelease"); pre && pre->asBool()) {
        why = "the latest release is a pre-release";
        return false;
    }
    const Json* tag = root.find("tag_name");
    ReleaseInfo info;
    if (!tag || !tag->isString() || !parseReleaseTag(tag->asString(), info.version)) {
        why = "the latest release's tag is not of the form vX.Y.Z";
        return false;
    }
    info.tag = tag->asString();
    const Json* assets = root.find("assets");
    if (!assets || assets->type() != Json::Type::Array) {
        why = "the latest release lists no files";
        return false;
    }
    bool haveZip = false, haveSums = false;
    for (const std::string& candidate : {zipNameFor(info.version), legacyZipNameFor(info.version)}) {
        info.zipName = candidate;
        haveSums = false;
        info.sumsUrl.clear();
        for (const Json& a : assets->items()) {
            const Json* name = a.find("name");
            const Json* url = a.find("browser_download_url");
            if (!name || !name->isString() || !url || !url->isString()) continue;
            if (name->asString() == info.zipName) {
                if (haveZip) {
                    why = "the latest release lists " + info.zipName + " twice";
                    return false;
                }
                haveZip = true;
                info.zipUrl = url->asString();
                const Json* size = a.find("size");
                const long long n = size ? size->asInt(0) : 0;
                if (n < 0 || static_cast<unsigned long long>(n) > kZipSizeMax) {
                    why = "the size of " + info.zipName + " is not plausible";
                    return false;
                }
                info.zipSize = static_cast<std::uint64_t>(n);
                const Json* digest = a.find("digest");
                if (digest && digest->isString()) {
                    const std::string& raw = digest->asString();
                    if (hasPrefixNoCase(raw, "sha256:")) {
                        const std::string_view hex = std::string_view(raw).substr(7);
                        if (!isHex64(hex)) {
                            why = "the SHA-256 digest of " + info.zipName + " in the release answer is invalid";
                            return false;
                        }
                        info.zipDigest = lowerAscii(hex);
                    }
                }
            } else if (name->asString() == kSumsName) {
                if (haveSums) {
                    why = std::string("the latest release lists ") + kSumsName + " twice";
                    return false;
                }
                haveSums = true;
                info.sumsUrl = url->asString();
            }
        }
        if (haveZip) break;
    }
    if (!haveZip) {
        why = "the latest release has no " + zipNameFor(info.version);
        return false;
    }
    if (!haveSums) {
        why = std::string("the latest release has no ") + kSumsName;
        return false;
    }
    if (!urlAllowed(info.zipUrl) || !urlAllowed(info.sumsUrl)) {
        why = "a download address of the latest release is not allowed (https only)";
        return false;
    }
    out = std::move(info);
    return true;
}

bool isHex64(std::string_view s) {
    return s.size() == 64 && std::all_of(s.begin(), s.end(), [](char c) { return isDigit(c) || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F'); });
}

bool findSha256(std::string_view sums, std::string_view fileName, std::string& hexLower) {
    std::string found;
    std::size_t pos = 0;
    while (pos <= sums.size()) {
        std::size_t eol = sums.find('\n', pos);
        if (eol == std::string_view::npos) eol = sums.size();
        std::string_view line = sums.substr(pos, eol - pos);
        pos = eol + 1;
        if (!line.empty() && line.back() == '\r') line.remove_suffix(1);
        if (line.size() < 64 + 2 + 1 || !isHex64(line.substr(0, 64)) || line[64] != ' ') continue;
        if (line[65] != '*' && line[65] != ' ') continue;
        if (line.substr(66) != fileName) continue;
        const std::string hex = lowerAscii(line.substr(0, 64));
        if (!found.empty() && found != hex) return false;
        found = hex;
    }
    if (found.empty()) return false;
    hexLower = found;
    return true;
}

bool checkRelPath(std::string_view rel, std::string& norm, std::string& why) {
    std::string n(rel);
    std::replace(n.begin(), n.end(), '\\', '/');
    if (n.empty()) {
        why = "an empty path";
        return false;
    }
    if (n[0] == '/') {
        why = "an absolute path: " + std::string(rel);
        return false;
    }
    std::vector<std::string> parts;
    std::size_t start = 0;
    for (;;) {
        const std::size_t slash = n.find('/', start);
        parts.push_back(n.substr(start, slash == std::string::npos ? std::string::npos : slash - start));
        if (slash == std::string::npos) break;
        start = slash + 1;
    }
    for (const std::string& p : parts) {
        if (p.empty() || p == "." || p == "..") {
            why = "a path with an empty, . or .. part: " + std::string(rel);
            return false;
        }
        if (p.find(':') != std::string::npos) {
            why = "a path with a drive letter or stream: " + std::string(rel);
            return false;
        }
        for (const char c : p) {
            if (static_cast<unsigned char>(c) < 0x20 || c == '<' || c == '>' || c == '"' || c == '|' || c == '?' || c == '*') {
                why = "a path with a character Windows does not allow: " + std::string(rel);
                return false;
            }
        }
        if (p.back() == ' ' || p.back() == '.') {
            why = "a path part ending in a blank or a dot: " + std::string(rel);
            return false;
        }
        if (isReservedDeviceName(p)) {
            why = "a Windows device name: " + std::string(rel);
            return false;
        }
    }
    const std::string low = lowerAscii(n);
    if (lowerAscii(parts[0]) == ".update") {
        why = "a path inside the update folder: " + std::string(rel);
        return false;
    }
    if (low.rfind("bin/shadps4/user/", 0) == 0 || low == "bin/shadps4/user") {
        why = "a path in the emulator's user data: " + std::string(rel);
        return false;
    }
    const std::string name = lowerAscii(parts.back());
    if (name == "config.json" || name == "paths.json" || name == "launcher.env" || name == "tester-key.txt") {
        why = "a file that holds the player's own settings: " + std::string(rel);
        return false;
    }
    norm = n;
    return true;
}

bool checkArchiveListing(std::string_view listing, std::string& why) {
    std::set<std::string> seen;
    std::size_t pos = 0;
    while (pos < listing.size()) {
        std::size_t eol = listing.find('\n', pos);
        if (eol == std::string_view::npos) eol = listing.size();
        std::string line(listing.substr(pos, eol - pos));
        pos = eol + 1;
        while (!line.empty() && (line.back() == '\r' || line.back() == '/' || line.back() == '\\')) line.pop_back();
        if (line.rfind("./", 0) == 0) line.erase(0, 2);
        if (line.empty() || line == ".") continue;
        std::string norm;
        if (!checkRelPath(line, norm, why)) return false;
        if (!seen.insert(lowerAscii(norm)).second) {
            why = "two entries with the same name: " + norm;
            return false;
        }
    }
    return true;
}

bool checkArchiveVerboseModes(std::string_view verboseListing, std::string& why) {
    std::size_t pos = 0;
    while (pos < verboseListing.size()) {
        std::size_t eol = verboseListing.find('\n', pos);
        if (eol == std::string_view::npos) eol = verboseListing.size();
        std::string_view line = verboseListing.substr(pos, eol - pos);
        pos = eol + 1;
        if (!line.empty() && line.back() == '\r') line.remove_suffix(1);
        if (line.empty()) continue;
        if (line[0] != '-' && line[0] != 'd') {
            why = "a link or special file in the archive";
            return false;
        }
    }
    return true;
}

SwapPlan planSwap(const std::vector<std::string>& unpackedRels, const std::function<ExistsIn(const std::string&)>& inRoot) {
    SwapPlan plan;
    std::set<std::string> seen;
    std::vector<std::string> rels;
    for (const std::string& raw : unpackedRels) {
        std::string norm, why;
        if (!checkRelPath(raw, norm, why)) {
            plan.problem = "the release holds " + why;
            return plan;
        }
        if (!seen.insert(lowerAscii(norm)).second) {
            plan.problem = "the release holds two files with the same name: " + norm;
            return plan;
        }
        rels.push_back(norm);
    }
    if (rels.empty()) {
        plan.problem = "the release holds no files";
        return plan;
    }
    std::vector<std::string> ordered;
    ordered.reserve(rels.size());
    std::string releaseRel, exeRel;
    for (const std::string& rel : rels) {
        const std::string low = lowerAscii(rel);
        if (low == "release.txt") releaseRel = rel;
        else if (low == "destiny.exe") exeRel = rel;
        else ordered.push_back(rel);
    }
    if (!releaseRel.empty()) ordered.push_back(std::move(releaseRel));
    if (!exeRel.empty()) ordered.push_back(std::move(exeRel));
    for (const std::string& rel : ordered) {
        const ExistsIn there = inRoot(rel);
        if (there == ExistsIn::Folder) {
            plan.problem = "a folder of this install is a file in the release: " + rel;
            plan.moves.clear();
            return plan;
        }
        if (there == ExistsIn::File) plan.moves.push_back({MoveKind::RootToBackup, rel});
        plan.moves.push_back({MoveKind::UnpackedToRoot, rel});
    }
    plan.ok = true;
    return plan;
}

std::vector<Move> rollbackMoves(const SwapPlan& plan, std::size_t done) {
    std::vector<Move> undo;
    done = std::min(done, plan.moves.size());
    for (std::size_t i = done; i-- > 0;) {
        const Move& m = plan.moves[i];
        undo.push_back({m.kind == MoveKind::RootToBackup ? MoveKind::BackupToRoot : MoveKind::RootToUnpacked, m.rel});
    }
    return undo;
}

std::string formatSwapJournal(const SwapJournal& j) {
    std::string out = "from=" + j.fromVersion + "\nto=" + j.toVersion + "\n";
    for (const Move& m : j.moves) {
        if (m.kind == MoveKind::RootToBackup) out += "B " + m.rel + "\n";
        else if (m.kind == MoveKind::UnpackedToRoot) out += "U " + m.rel + "\n";
    }
    return out;
}

bool parseSwapJournal(std::string_view text, SwapJournal& out) {
    SwapJournal j;
    bool haveFrom = false, haveTo = false;
    std::size_t pos = 0;
    while (pos < text.size()) {
        std::size_t eol = text.find('\n', pos);
        if (eol == std::string_view::npos) eol = text.size();
        std::string_view line = text.substr(pos, eol - pos);
        pos = eol + 1;
        if (!line.empty() && line.back() == '\r') line.remove_suffix(1);
        if (line.empty()) continue;
        if (line.rfind("from=", 0) == 0) {
            Version v{};
            if (haveFrom || !parseVersion(line.substr(5), v)) return false;
            j.fromVersion = versionText(v);
            haveFrom = true;
        } else if (line.rfind("to=", 0) == 0) {
            Version v{};
            if (haveTo || !parseVersion(line.substr(3), v)) return false;
            j.toVersion = versionText(v);
            haveTo = true;
        } else if (line.size() > 2 && (line[0] == 'B' || line[0] == 'U') && line[1] == ' ') {
            std::string norm, why;
            if (!checkRelPath(line.substr(2), norm, why)) return false;
            j.moves.push_back({line[0] == 'B' ? MoveKind::RootToBackup : MoveKind::UnpackedToRoot, std::move(norm)});
        } else {
            return false;
        }
    }
    if (!haveFrom || !haveTo || j.moves.empty()) return false;
    out = std::move(j);
    return true;
}

bool isStaleUpdateFolder(std::string_view name, const Version& installed) {
    if (hasPrefixNoCase(name, "backup-")) name.remove_prefix(7);
    Version v;
    if (!parseVersion(name, v)) return false;
    return compareVersions(v, installed) <= 0;
}

std::vector<std::string> restartArgs(const std::vector<std::string>& args, const Version& old) {
    std::vector<std::string> out;
    for (std::size_t i = 0; i < args.size(); ++i) {
        if (lowerAscii(args[i]) == "--updated-from") {
            if (i + 1 < args.size()) ++i;
            continue;
        }
        out.push_back(args[i]);
    }
    out.push_back("--updated-from");
    out.push_back(versionText(old));
    return out;
}

bool updatedFromArg(const std::vector<std::string>& args, Version& old) {
    for (std::size_t i = 0; i + 1 < args.size(); ++i) {
        if (lowerAscii(args[i]) == "--updated-from") return parseVersion(args[i + 1], old);
    }
    return false;
}

}  // namespace d1l
