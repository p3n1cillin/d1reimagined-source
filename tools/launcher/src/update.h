// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - updating Destiny.exe to the latest release at start, the pure parts (no Windows calls, unit tested): the
// version of a release tag and of RELEASE.txt, the choice of assets in the GitHub "latest release" JSON, the SHA256SUMS.txt lines, the
// rule for which URLs may be fetched, the rule for which archive paths may be written, the swap plan (what is moved where, and in what
// order it is put back) and the leftovers of an earlier update. The network, the files and the screen are update_win.cpp.
#pragma once

#include <cstdint>
#include <functional>
#include <string>
#include <string_view>
#include <vector>

namespace d1l {

// --- versions ---------------------------------------------------------------------------------------------------------------
struct Version {
    int major = 0, minor = 0, patch = 0;
};
// "X.Y.Z": three numbers of one to nine digits, nothing else. False for anything other.
bool parseVersion(std::string_view text, Version& out);
// A release tag: ^v(\d+)\.(\d+)\.(\d+)$. A tag with a suffix (v0.1.8-TESTPIN) or no "v" is not a release to update to.
bool parseReleaseTag(std::string_view tag, Version& out);
int compareVersions(const Version& a, const Version& b);  // <0, 0, >0
std::string versionText(const Version& v);               // "0.1.8"
// The text after "tester release " on the first line that has it in RELEASE.txt, up to the end of that line, trailing blanks removed
// ("" when there is none). The launcher's own label is built from this; parseVersion decides whether it is a version.
std::string releaseVersionText(std::string_view releaseTxt);
// The installed version from RELEASE.txt ("tester release X.Y.Z"); false when it has none.
bool installedVersion(std::string_view releaseTxt, Version& out);

// --- where to fetch from ----------------------------------------------------------------------------------------------------
// Our own domain, not a code host: the Worker answers in the GitHub "latest release" JSON shape (tag_name,
// assets[name, browser_download_url, size, digest]) for wherever the releases are hosted, so moving hosts never
// strands an installed launcher again (launchers up to 0.1.14 point at api.github.com).
constexpr const char* kLatestReleaseUrl = "https://d1reimagined.com/api/releases/latest";
constexpr const char* kApiOverrideEnv = "D1_UPDATE_API";
// https always; plain http only to 127.0.0.1 or localhost (a fake release server for the tests). No user name in the URL.
bool urlAllowed(std::string_view url);

// --- the release JSON -------------------------------------------------------------------------------------------------------
constexpr std::uint64_t kZipSizeMax = 8ull * 1024 * 1024 * 1024;  // a larger zip is not ours
struct ReleaseInfo {
    Version version;
    std::string tag;       // "v0.1.8"
    std::string zipName;   // ProjectTiger-tester-0.1.8.zip
    std::string zipUrl;
    std::uint64_t zipSize = 0;  // the asset's size in the JSON (0: not stated)
    std::string zipDigest;      // optional lowercase 64-hex SHA-256 from asset digest
    std::string sumsUrl;        // SHA256SUMS.txt
};
// `zipNameFor("0.1.8")`: the one name the zip of a release may have.
std::string zipNameFor(const Version& v);
constexpr const char* kSumsName = "SHA256SUMS.txt";
// The newest-release answer of the API. False with `why` (plain words, for the log) when it is not a release to consider: bad JSON, a
// draft or pre-release, a tag that is not vX.Y.Z, a missing or wrongly named zip, a missing SHA256SUMS.txt, a URL that may not be fetched.
bool parseLatestRelease(std::string_view json, ReleaseInfo& out, std::string& why);
// True when `latest` is strictly newer than `installed`.
bool isNewer(const Version& latest, const Version& installed);

// --- SHA256SUMS.txt ---------------------------------------------------------------------------------------------------------
// The hash of the line "<64 hex> <space or *><name>" whose name is exactly `fileName` (case-sensitive), as lower-case hex. Other lines
// are ignored; LF and CRLF both end a line. False when there is none, or when two lines for the name disagree.
bool findSha256(std::string_view sums, std::string_view fileName, std::string& hexLower);
bool isHex64(std::string_view s);
std::string lowerAscii(std::string_view s);

// --- archive paths and the swap plan ----------------------------------------------------------------------------------------
// One relative path of the unpacked release ('/' or '\' between parts; the plan keeps '/'). Refused: empty, absolute, a drive letter or
// stream (':'), "." or ".." parts, empty parts, control characters, parts ending in a blank or a dot, the .update folder, a path under
// bin/shadPS4/user/ and a file named config.json, paths.json, launcher.env or tester-key.txt (any letter case): the user's data is
// never written by an update. `norm` is the path with '/' only; `why` says what is wrong.
bool checkRelPath(std::string_view rel, std::string& norm, std::string& why);
// The names of an archive listing (one per line, as `tar -tf` prints them): each must pass checkRelPath, a trailing '/' (a folder) and
// a leading "./" are allowed. False with `why` naming the first refused entry.
bool checkArchiveListing(std::string_view listing, std::string& why);
// Verbose archive listing (`tar -tvf`): every non-empty line must start with '-' (regular file) or 'd' (folder).
bool checkArchiveVerboseModes(std::string_view verboseListing, std::string& why);

enum class ExistsIn { No, File, Folder };
enum class MoveKind {
    RootToBackup,    // <root>\rel -> <backup>\rel
    UnpackedToRoot,  // <unpacked>\rel -> <root>\rel
    RootToUnpacked,  // undo of UnpackedToRoot
    BackupToRoot,    // undo of RootToBackup
};
struct Move {
    MoveKind kind;
    std::string rel;  // '/' separated
};
struct SwapPlan {
    bool ok = false;
    std::string problem;      // when !ok
    std::vector<Move> moves;  // in the order they are done
};
// The moves that install the unpacked files: for each path, first its old file to the backup (when the install has one), then the new
// file in. A path that is a folder in the install, two paths that differ only by letter case, or a refused path make the plan not ok.
// `inRoot` tells what <root>\rel is now. Files of the install that the release does not have are not in the plan: they stay.
SwapPlan planSwap(const std::vector<std::string>& unpackedRels, const std::function<ExistsIn(const std::string&)>& inRoot);
// What puts back the first `done` moves of the plan: the inverse of each, last first.
std::vector<Move> rollbackMoves(const SwapPlan& plan, std::size_t done);

struct SwapJournal {
    std::string fromVersion;
    std::string toVersion;
    std::vector<Move> moves;
};
std::string formatSwapJournal(const SwapJournal& j);
bool parseSwapJournal(std::string_view text, SwapJournal& out);

// --- the .update folder -----------------------------------------------------------------------------------------------------
// A folder name inside <root>\.update: "X.Y.Z" (a download) or "backup-X.Y.Z" (the files an update replaced). True when it is a leftover
// to delete at start: its version is not newer than the installed one. A name that is neither is left alone.
bool isStaleUpdateFolder(std::string_view name, const Version& installed);

// The command-line arguments of the restart: the ones this run got without any --updated-from pair, then --updated-from <old>.
std::vector<std::string> restartArgs(const std::vector<std::string>& args, const Version& old);
// The value after --updated-from, when it is a version.
bool updatedFromArg(const std::vector<std::string>& args, Version& old);

}  // namespace d1l
