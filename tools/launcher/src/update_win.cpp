// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - updating itself to the latest release at start, the Windows side (see update_win.h). TLS certificates are always
// validated (no security flag is turned off); plain http is used only for 127.0.0.1 / localhost (update.h urlAllowed).
#include "update_win.h"

#include <bcrypt.h>
#include <tlhelp32.h>
#include <winhttp.h>

#include <algorithm>
#include <mutex>
#include <thread>
#include <unordered_set>

#include "win_util.h"

#ifndef D1L_VERSION
#define D1L_VERSION ""
#endif

namespace d1_update {
namespace {

using d1lw::narrow;
using d1lw::widen;

// --- paths ------------------------------------------------------------------------------------------------------------------
// The \\?\ form, so that a path over 260 characters (the repository snapshot has deep ones) still works.
std::wstring lp(std::wstring p) {
    std::replace(p.begin(), p.end(), L'/', L'\\');
    if (p.rfind(L"\\\\?\\", 0) == 0) return p;
    if (p.rfind(L"\\\\", 0) == 0) return L"\\\\?\\UNC\\" + p.substr(2);
    if (p.size() >= 3 && p[1] == L':') return L"\\\\?\\" + p;
    return p;
}

std::wstring join(const std::wstring& base, const std::string& rel) {
    std::wstring w = widen(rel);
    std::replace(w.begin(), w.end(), L'/', L'\\');
    return base + L"\\" + w;
}

bool isFolder(const std::wstring& p) {
    const DWORD a = GetFileAttributesW(lp(p).c_str());
    return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY);
}

// A folder and the ones above it; false when it is not there afterwards.
bool ensureDir(const std::wstring& path) {
    std::wstring p = path;
    std::replace(p.begin(), p.end(), L'/', L'\\');
    for (size_t i = 3; i <= p.size(); ++i) {
        if (i == p.size() || p[i] == L'\\') CreateDirectoryW(lp(p.substr(0, i)).c_str(), nullptr);
    }
    return isFolder(p);
}

std::string errorText(DWORD code) { return "Windows error " + std::to_string(code); }

bool moveOne(const std::wstring& from, const std::wstring& to, std::string& why, const std::string& rel) {
    const size_t cut = to.find_last_of(L'\\');
    if (cut != std::wstring::npos) ensureDir(to.substr(0, cut));
    if (MoveFileExW(lp(from).c_str(), lp(to).c_str(), 0)) return true;
    const DWORD e = GetLastError();
    why = (e == ERROR_SHARING_VIOLATION || e == ERROR_ACCESS_DENIED ? "a file is in use or not writable: " : "a file could not be moved: ") + rel + " (" +
          errorText(e) + ")";
    return false;
}

bool doMove(const d1l::Move& m, const std::wstring& root, const std::wstring& unpacked, const std::wstring& backup, std::string& why) {
    switch (m.kind) {
    case d1l::MoveKind::RootToBackup: return moveOne(join(root, m.rel), join(backup, m.rel), why, m.rel);
    case d1l::MoveKind::UnpackedToRoot: return moveOne(join(unpacked, m.rel), join(root, m.rel), why, m.rel);
    case d1l::MoveKind::RootToUnpacked: return moveOne(join(root, m.rel), join(unpacked, m.rel), why, m.rel);
    case d1l::MoveKind::BackupToRoot: return moveOne(join(backup, m.rel), join(root, m.rel), why, m.rel);
    }
    return false;
}

constexpr wchar_t kMarker[] = L"ROLLBACK-FAILED.txt";       // beside the backup: the only copy of some files is in there, so nothing deletes it
constexpr wchar_t kSwapJournal[] = L"SWAP-IN-PROGRESS.txt";  // written before applySwap; deleted after the restarted exe or rollback finishes

void writeMarker(const std::wstring& root, const std::string& why) {
    ensureDir(updateFolder(root));
    d1lw::writeFile(lp(updateFolder(root) + L"\\" + kMarker),
                    "An update could not be put back completely. The old files are in the backup-* folder here.\r\n" + why + "\r\n");
}

bool hasMarker(const std::wstring& root) { return d1lw::exists(lp(updateFolder(root) + L"\\" + kMarker)); }
std::wstring swapJournalPath(const std::wstring& root) { return updateFolder(root) + L"\\" + kSwapJournal; }
bool hasSwapJournal(const std::wstring& root) { return d1lw::exists(lp(swapJournalPath(root))); }

bool writeFileDurable(const std::wstring& path, std::string_view bytes) {
    HANDLE f = CreateFileW(lp(path).c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    DWORD put = 0;
    const BOOL ok = WriteFile(f, bytes.data(), static_cast<DWORD>(bytes.size()), &put, nullptr) && put == bytes.size();
    if (ok) FlushFileBuffers(f);
    CloseHandle(f);
    return ok;
}

std::wstring normWin(std::wstring p) {
    std::replace(p.begin(), p.end(), L'/', L'\\');
    while (p.size() > 3 && p.back() == L'\\') p.pop_back();
    return p;
}

bool isReparseAt(const std::wstring& p) {
    const DWORD a = GetFileAttributesW(lp(p).c_str());
    return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_REPARSE_POINT) != 0;
}

bool checkSwapPathsSafe(const std::wstring& root, const std::wstring& unpacked, const std::wstring& backup, const d1l::SwapPlan& plan,
                        std::string& why) {
    if (hasReparsePointInTree(root, root, why) || hasReparsePointInTree(root, unpacked, why) ||
        hasReparsePointInTree(root, backup, why) || hasReparsePointInTree(unpacked, unpacked, why) ||
        hasReparsePointInTree(backup, backup, why)) {
        return false;
    }
    std::unordered_set<std::wstring> cleanDirs;
    const auto checkOne = [&](const std::wstring& treeRoot, const std::wstring& fullPath) -> bool {
        const std::wstring r = normWin(treeRoot), p = normWin(fullPath);
        const std::wstring prefix = (!r.empty() && r.back() == L'\\') ? r : (r + L"\\");
        const std::wstring lowPrefix = widen(d1l::lowerAscii(narrow(prefix)));
        const std::wstring lowP = widen(d1l::lowerAscii(narrow(p)));
        if (lowP.compare(0, lowPrefix.size(), lowPrefix) != 0) return !hasReparsePointInTree(treeRoot, fullPath, why);
        for (size_t i = prefix.size(); i <= p.size(); ++i) {
            if (i < p.size() && p[i] != L'\\') continue;
            if (i < p.size() && cleanDirs.find(lowP.substr(0, i)) != cleanDirs.end()) continue;
            const std::wstring sub = p.substr(0, i);
            if (isReparseAt(sub)) {
                why = "a link or junction is at " + narrow(sub.substr(prefix.size()));
                return false;
            }
            if (i < p.size()) cleanDirs.insert(lowP.substr(0, i));
        }
        return true;
    };
    for (const d1l::Move& m : plan.moves) {
        if (!checkOne(root, join(root, m.rel)) || !checkOne(backup, join(backup, m.rel)) || !checkOne(unpacked, join(unpacked, m.rel))) {
            return false;
        }
    }
    return true;
}

// --- HTTP -------------------------------------------------------------------------------------------------------------------
struct Handle {
    HINTERNET h = nullptr;
    explicit Handle(HINTERNET v = nullptr) : h(v) {}
    ~Handle() {
        if (h) WinHttpCloseHandle(h);
    }
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;
};

using Sink = std::function<bool(const char*, DWORD)>;  // false: stop (error already set)
using LengthFn = std::function<void(std::uint64_t)>;

std::string statusWords(int status) {
    if (status == 403 || status == 429) return "The update server is limiting requests from this connection (HTTP " + std::to_string(status) + ")";
    if (status == 404) return "the file was not found (HTTP 404)";
    return "the server answered HTTP " + std::to_string(status);
}

// GET with redirects followed (WinHTTP never follows https to http). `budgetMs` > 0: the whole call must end within it.
bool httpGet(const std::string& url, const wchar_t* accept, bool quick, DWORD budgetMs, const Sink& sink, const LengthFn& onLength, std::string& error) {
    const ULONGLONG began = GetTickCount64();
    URL_COMPONENTSW u{};
    u.dwStructSize = sizeof u;
    u.dwSchemeLength = u.dwHostNameLength = u.dwUrlPathLength = u.dwExtraInfoLength = static_cast<DWORD>(-1);
    const std::wstring wurl = widen(url);
    if (!d1l::urlAllowed(url) || !WinHttpCrackUrl(wurl.c_str(), 0, 0, &u)) {
        error = "the address is not allowed";
        return false;
    }
    const bool secure = u.nScheme == INTERNET_SCHEME_HTTPS;
    const std::wstring host(u.lpszHostName, u.dwHostNameLength);
    const std::wstring path = std::wstring(u.lpszUrlPath, u.dwUrlPathLength) + std::wstring(u.lpszExtraInfo, u.dwExtraInfoLength);
    const std::wstring agent = widen(std::string("D1ReimaginedLauncher/") + D1L_VERSION);
    Handle session(WinHttpOpen(agent.c_str(), WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0));
    if (!session.h) {
        error = "no connection could be opened";
        return false;
    }
    if (quick) WinHttpSetTimeouts(session.h, 4000, 4000, 5000, 5000);
    else WinHttpSetTimeouts(session.h, 10000, 10000, 30000, 30000);
    if (secure) {
        DWORD protocols = 0x00000800 /* TLS 1.2 */ | 0x00002000 /* TLS 1.3 */;
        if (!WinHttpSetOption(session.h, WINHTTP_OPTION_SECURE_PROTOCOLS, &protocols, sizeof protocols)) {
            protocols = 0x00000800;
            if (!WinHttpSetOption(session.h, WINHTTP_OPTION_SECURE_PROTOCOLS, &protocols, sizeof protocols)) {
                error = "secure connections are not available";
                return false;
            }
        }
    }
    Handle connect(WinHttpConnect(session.h, host.c_str(), u.nPort, 0));
    if (!connect.h) {
        error = "no connection could be opened";
        return false;
    }
    Handle request(WinHttpOpenRequest(connect.h, L"GET", path.c_str(), nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, secure ? WINHTTP_FLAG_SECURE : 0));
    if (!request.h) {
        error = "no request could be made";
        return false;
    }
    const std::wstring header = std::wstring(L"Accept: ") + accept;
    if (!WinHttpSendRequest(request.h, header.c_str(), static_cast<DWORD>(-1), WINHTTP_NO_REQUEST_DATA, 0, 0, 0) || !WinHttpReceiveResponse(request.h, nullptr)) {
        const DWORD e = GetLastError();
        error = e == ERROR_WINHTTP_TIMEOUT ? "the server did not answer in time" : "the server could not be reached (" + errorText(e) + ")";
        return false;
    }
    DWORD status = 0, size = sizeof status;
    if (!WinHttpQueryHeaders(request.h, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &status, &size, WINHTTP_NO_HEADER_INDEX)) {
        error = "the server's answer could not be read";
        return false;
    }
    if (status != 200) {
        error = statusWords(static_cast<int>(status));
        return false;
    }
    if (onLength) {
        wchar_t len[32] = L"";
        DWORD lenSize = sizeof len;
        if (WinHttpQueryHeaders(request.h, WINHTTP_QUERY_CONTENT_LENGTH, WINHTTP_HEADER_NAME_BY_INDEX, len, &lenSize, WINHTTP_NO_HEADER_INDEX)) {
            onLength(_wcstoui64(len, nullptr, 10));
        }
    }
    for (;;) {
        if (budgetMs && GetTickCount64() - began > budgetMs) {
            error = "the server did not answer in time";
            return false;
        }
        DWORD avail = 0;
        if (!WinHttpQueryDataAvailable(request.h, &avail)) {
            const DWORD e = GetLastError();
            error = e == ERROR_WINHTTP_TIMEOUT ? "the connection stalled" : "the connection broke (" + errorText(e) + ")";
            return false;
        }
        if (avail == 0) return true;
        std::vector<char> buf(std::min<DWORD>(avail, 1 << 17));
        DWORD got = 0;
        if (!WinHttpReadData(request.h, buf.data(), static_cast<DWORD>(buf.size()), &got)) {
            error = "the connection broke (" + errorText(GetLastError()) + ")";
            return false;
        }
        if (got == 0) return true;
        if (!sink(buf.data(), got)) return false;
    }
}

bool fetchText(const std::string& url, size_t cap, bool quick, DWORD budgetMs, std::string& body, std::string& error) {
    body.clear();
    return httpGet(url, L"application/vnd.github+json, text/plain, */*", quick, budgetMs,
                   [&](const char* p, DWORD n) {
                       body.append(p, n);
                       if (body.size() > cap) {
                           error = "the answer is larger than expected";
                           return false;
                       }
                       return true;
                   },
                   nullptr, error);
}

// --- the run ----------------------------------------------------------------------------------------------------------------
struct Shared {
    std::mutex lock;
    State state;
    Config config;
    d1l::ReleaseInfo info;
    bool haveInfo = false;
    bool busy = false;      // a worker is running
    bool swapping = false;  // the swap or the restart is under way
    ULONGLONG lastPost = 0;
};
Shared& shared() {
    static Shared* s = new Shared;  // leaked on purpose: a worker may still run when the launcher quits
    return *s;
}

void post() {
    HWND w;
    {
        std::lock_guard<std::mutex> g(shared().lock);
        w = shared().config.window;
        shared().lastPost = GetTickCount64();
    }
    if (w) PostMessageW(w, kMsgUpdate, 0, 0);
}
void log(const std::wstring& line) {
    LogFn fn;
    {
        std::lock_guard<std::mutex> g(shared().lock);
        fn = shared().config.log;
    }
    if (fn) fn(line);
}
void log(const std::string& line) { log(widen(line)); }

void setPhase(Phase p, const std::string& failure = {}) {
    {
        std::lock_guard<std::mutex> g(shared().lock);
        shared().state.phase = p;
        shared().state.failure = failure;
    }
    post();
}
void setStep(Step s) {
    {
        std::lock_guard<std::mutex> g(shared().lock);
        shared().state.step = s;
        shared().state.done = 0;
        if (s != Step::Download) shared().state.total = 0;
        shared().swapping = s == Step::Install || s == Step::Restart;
    }
    post();
}
void setProgress(std::uint64_t done, std::uint64_t total, bool force) {
    bool send;
    {
        std::lock_guard<std::mutex> g(shared().lock);
        shared().state.done = done;
        if (total) shared().state.total = total;
        send = force || GetTickCount64() - shared().lastPost >= 100;
    }
    if (send) post();
}

std::wstring quoteArg(const std::wstring& a) {
    if (!a.empty() && a.find_first_of(L" \t\"") == std::wstring::npos) return a;
    std::wstring out = L"\"";
    size_t slashes = 0;
    for (const wchar_t c : a) {
        if (c == L'\\') {
            ++slashes;
            continue;
        }
        if (c == L'"') out.append(slashes * 2 + 1, L'\\');
        else out.append(slashes, L'\\');
        slashes = 0;
        out.push_back(c);
    }
    out.append(slashes * 2, L'\\');
    out.push_back(L'"');
    return out;
}

struct Run {
    std::wstring root, dir, unpacked, backup, zipPath;
    std::string target;
};

bool freeSpaceOk(const std::wstring& root, std::uint64_t zipSize, std::string& why) {
    if (zipSize == 0) return true;
    ULARGE_INTEGER avail{};
    if (!GetDiskFreeSpaceExW(root.c_str(), &avail, nullptr, nullptr)) return true;  // cannot tell: the download itself fails if the drive is full
    const std::uint64_t need = zipSize * 3;
    if (avail.QuadPart >= need) return true;
    why = "There is not enough free space for the update: it needs " + std::to_string(need / (1024 * 1024)) + " MB on the drive Destiny is on, and " +
          std::to_string(avail.QuadPart / (1024 * 1024)) + " MB is free.";
    return false;
}

bool download(const std::string& url, const std::wstring& to, std::uint64_t expectSize, std::string& why) {
    const std::wstring part = to + L".part";
    HANDLE f = CreateFileW(lp(part).c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (f == INVALID_HANDLE_VALUE) {
        why = "the update file could not be created (" + errorText(GetLastError()) + ")";
        return false;
    }
    std::uint64_t written = 0, announced = 0;
    std::string error;
    const bool ok = httpGet(
        url, L"application/octet-stream", false, 0,
        [&](const char* p, DWORD n) {
            DWORD put = 0;
            if (!WriteFile(f, p, n, &put, nullptr) || put != n) {
                error = "the update file could not be written (" + errorText(GetLastError()) + ")";
                return false;
            }
            written += n;
            setProgress(written, std::max(announced, expectSize), false);
            return true;
        },
        [&](std::uint64_t n) {
            announced = n;
            setProgress(0, std::max(announced, expectSize), true);
        },
        error);
    CloseHandle(f);
    if (!ok) {
        DeleteFileW(lp(part).c_str());
        why = error;
        return false;
    }
    if ((expectSize && written != expectSize) || (announced && written != announced)) {
        DeleteFileW(lp(part).c_str());
        why = "the download ended early or has the wrong size (" + std::to_string(written) + " bytes of " +
              std::to_string(expectSize ? expectSize : announced) + ")";
        return false;
    }
    setProgress(written, written, true);
    DeleteFileW(lp(to).c_str());
    if (!MoveFileExW(lp(part).c_str(), lp(to).c_str(), 0)) {
        why = "the update file could not be kept (" + errorText(GetLastError()) + ")";
        return false;
    }
    return true;
}

bool runTar(const std::wstring& args, const std::wstring& workDir, DWORD timeoutMs, std::string& out, std::string& why) {
    const std::wstring sys = d1lw::envVar(L"SystemRoot");
    const std::wstring tar = (sys.empty() ? std::wstring(L"C:\\Windows") : sys) + L"\\System32\\tar.exe";
    if (!d1lw::exists(tar)) {
        why = "Windows' own tar.exe was not found, so the update cannot be unpacked";
        return false;
    }
    DWORD code = 1;
    if (!d1lw::runCapture(quoteArg(tar) + L" " + args, workDir, timeoutMs, out, code)) {
        why = "tar.exe did not finish in time";
        return false;
    }
    if (code != 0) {
        why = "tar.exe could not read the update (exit code " + std::to_string(code) + ")";
        return false;
    }
    return true;
}

// The whole update from a known newer release. False with `why` in plain words; the install is then as it was.
bool doUpdate(const d1l::ReleaseInfo& info, std::string& why) {
    Config cfg;
    {
        std::lock_guard<std::mutex> g(shared().lock);
        cfg = shared().config;
    }
    Run r;
    r.root = cfg.root;
    r.target = d1l::versionText(info.version);
    r.dir = updateFolder(r.root) + L"\\" + widen(r.target);
    r.unpacked = r.dir + L"\\unpacked";
    r.backup = updateFolder(r.root) + L"\\backup-" + widen(d1l::versionText(cfg.installed));
    r.zipPath = r.dir + L"\\" + widen(info.zipName);

    if (hasMarker(r.root)) {
        why = "An earlier update could not be put back completely (.update\\ROLLBACK-FAILED.txt). Download the latest release zip fresh.";
        return false;
    }
    if (hasSwapJournal(r.root)) {
        why = "An earlier update did not finish cleanly (.update\\SWAP-IN-PROGRESS.txt). Restart Destiny to recover.";
        return false;
    }
    if (hasReparsePointInTree(r.root, r.dir, why) || hasReparsePointInTree(r.root, r.backup, why)) {
        return false;
    }

    setStep(Step::Download);
    if (!freeSpaceOk(r.root, info.zipSize, why)) return false;
    if (!ensureDir(r.dir)) {
        why = "The update folder could not be made inside the install.";
        return false;
    }
    std::string sums, error;
    if (!fetchText(info.sumsUrl, 64 * 1024, false, 60000, sums, error)) {
        why = "The checksum list could not be downloaded: " + error;
        return false;
    }
    d1lw::writeFile(lp(r.dir + L"\\" + widen(d1l::kSumsName)), sums);
    std::string expected;
    if (!d1l::findSha256(sums, info.zipName, expected)) {
        why = std::string(d1l::kSumsName) + " has no usable line for " + info.zipName + ".";
        return false;
    }
    if (!info.zipDigest.empty() && info.zipDigest != expected) {
        why = "The release metadata's SHA-256 for " + info.zipName + " does not match " + std::string(d1l::kSumsName) + ".";
        return false;
    }
    if (!download(info.zipUrl, r.zipPath, info.zipSize, error)) {
        why = "The update could not be downloaded: " + error;
        return false;
    }
    log("update: downloaded " + info.zipName);

    setStep(Step::Verify);
    std::string actual;
    if (!sha256File(r.zipPath, actual)) {
        why = "The downloaded update could not be read back to check it.";
        return false;
    }
    if (actual != expected) {
        DeleteFileW(lp(r.zipPath).c_str());
        why = "The downloaded update is damaged: its SHA-256 does not match the published one. It was deleted.";
        log("update: SHA-256 mismatch, download deleted");
        return false;
    }
    log("update: SHA-256 matches");

    setStep(Step::Unpack);
    std::string out, vout;
    if (!runTar(L"-tf " + quoteArg(r.zipPath), r.dir, 180000, out, error) ||
        !runTar(L"-tvf " + quoteArg(r.zipPath), r.dir, 180000, vout, error)) {
        why = "The update could not be unpacked: " + error;
        return false;
    }
    std::string refused;
    if (!d1l::checkArchiveListing(out, refused) || !d1l::checkArchiveVerboseModes(vout, refused)) {
        why = "The update was refused because it holds " + refused;
        return false;
    }
    if (!deleteTree(r.unpacked) || !ensureDir(r.unpacked)) {
        why = "The folder for the unpacked update could not be prepared.";
        return false;
    }
    out.clear();
    if (!runTar(L"-xf " + quoteArg(r.zipPath) + L" -C " + quoteArg(r.unpacked), r.dir, 1800000, out, error)) {
        why = "The update could not be unpacked: " + error;
        return false;
    }
    std::vector<std::string> rels;
    if (!listFiles(r.unpacked, rels, error)) {
        why = "The unpacked update was refused: " + error;
        return false;
    }
    d1l::Version inZip;
    if (!d1l::installedVersion(d1lw::readFile(lp(r.unpacked + L"\\RELEASE.txt")), inZip) || d1l::compareVersions(inZip, info.version) != 0) {
        why = "The unpacked update does not say it is tester release " + r.target + " (RELEASE.txt).";
        return false;
    }
    if (!d1lw::exists(lp(r.unpacked + L"\\Destiny.exe"))) {
        why = "The unpacked update has no Destiny.exe.";
        return false;
    }
    const d1l::SwapPlan plan = d1l::planSwap(rels, [&](const std::string& rel) { return existsIn(r.root, rel); });
    if (!plan.ok) {
        why = "The update was refused: " + plan.problem + ".";
        return false;
    }
    log("update: unpacked " + std::to_string(rels.size()) + " files");

    if (anotherInstanceRunning()) {
        why = "Another copy of Destiny is running from this folder. Close it and try again.";
        return false;
    }
    if (!checkSwapPathsSafe(r.root, r.unpacked, r.backup, plan, why)) {
        why = "The update was refused: " + why + ".";
        return false;
    }

    setStep(Step::Install);
    if (!hasMarker(r.root)) deleteTree(r.backup);
    if (!ensureDir(updateFolder(r.root)) ||
        !writeFileDurable(swapJournalPath(r.root),
                          d1l::formatSwapJournal({d1l::versionText(cfg.installed), r.target, plan.moves}))) {
        why = "The update swap journal could not be written.";
        return false;
    }
    bool rolledBack = true;
    if (!applySwap(r.root, r.unpacked, r.backup, plan, error, rolledBack)) {
        if (rolledBack) DeleteFileW(lp(swapJournalPath(r.root)).c_str());
        else writeMarker(r.root, error);
        why = "The update could not be installed: " + error + (rolledBack ? " Nothing was changed." : "");
        return false;
    }
    log("update: installed (" + std::to_string(plan.moves.size()) + " moves, the old files are in the backup folder)");

    setStep(Step::Restart);
    std::wstring cmd = quoteArg(r.root + L"\\Destiny.exe");
    const std::vector<std::string> args = d1l::restartArgs(cfg.args, cfg.installed);
    for (const std::string& a : args) cmd += L" " + quoteArg(widen(a));
    STARTUPINFOW si{};
    si.cb = sizeof si;
    PROCESS_INFORMATION pi{};
    if (!CreateProcessW((r.root + L"\\Destiny.exe").c_str(), cmd.data(), nullptr, nullptr, FALSE, 0, nullptr, r.root.c_str(), &si, &pi)) {
        const DWORD e = GetLastError();
        std::string undoWhy;
        const bool back = undoSwap(r.root, r.unpacked, r.backup, plan, undoWhy);
        if (back) DeleteFileW(lp(swapJournalPath(r.root)).c_str());
        else writeMarker(r.root, undoWhy);
        why = "The new Destiny could not be started (" + errorText(e) + ")." + (back ? " The old version was put back." : " " + undoWhy);
        return false;
    }
    DeleteFileW(lp(swapJournalPath(r.root)).c_str());
    CloseHandle(pi.hThread);
    CloseHandle(pi.hProcess);
    log("update: restarted into " + r.target);
    return true;
}

void runUpdateWorker() {
    d1l::ReleaseInfo info;
    {
        std::lock_guard<std::mutex> g(shared().lock);
        info = shared().info;
    }
    setPhase(Phase::Updating);
    std::string why;
    const bool ok = doUpdate(info, why);
    {
        std::lock_guard<std::mutex> g(shared().lock);
        shared().swapping = false;
        shared().busy = false;
    }
    if (ok) {
        setPhase(Phase::Restarting);
    } else {
        log("update failed: " + why);
        setPhase(Phase::Failed, why);
    }
}

void runCheckWorker() {
    setPhase(Phase::Checking);
    Config cfg;
    {
        std::lock_guard<std::mutex> g(shared().lock);
        cfg = shared().config;
    }
    const auto finish = [&](const std::string& line) {
        log(line);
        {
            std::lock_guard<std::mutex> g(shared().lock);
            shared().busy = false;
        }
        setPhase(Phase::Done);
    };
    if (!recoverInterruptedSwap(cfg.root, cfg.log)) {
        return finish("update: previous swap could not be recovered; continuing without an update");
    }
    removeStaleFolders(cfg.root, cfg.installed, cfg.log);
    std::string url = d1l::kLatestReleaseUrl;
    if (const std::wstring over = d1lw::envVar(widen(d1l::kApiOverrideEnv).c_str()); !over.empty()) url = narrow(over);
    if (!d1l::urlAllowed(url)) return finish("update check: the release address is not allowed (https only); continuing without an update");
    std::string body, error;
    if (!fetchText(url, 1024 * 1024, true, 10000, body, error)) {
        return finish("update check: could not ask for the latest release: " + error + "; continuing without an update");
    }
    d1l::ReleaseInfo info;
    if (!d1l::parseLatestRelease(body, info, error)) return finish("update check: " + error + "; continuing without an update");
    if (!d1l::isNewer(info.version, cfg.installed)) {
        return finish("update check: installed " + d1l::versionText(cfg.installed) + ", latest " + d1l::versionText(info.version) + ", nothing to do");
    }
    log("update check: " + d1l::versionText(cfg.installed) + " to " + d1l::versionText(info.version) + " is available");
    {
        std::lock_guard<std::mutex> g(shared().lock);
        shared().info = info;
        shared().haveInfo = true;
        shared().state.target = d1l::versionText(info.version);
    }
    runUpdateWorker();
}

bool listInto(const std::wstring& base, const std::wstring& sub, std::vector<std::string>& rels, std::string& why) {
    const std::wstring dir = sub.empty() ? base : base + L"\\" + sub;
    WIN32_FIND_DATAW fd;
    HANDLE h = FindFirstFileW(lp(dir + L"\\*").c_str(), &fd);
    if (h == INVALID_HANDLE_VALUE) {
        why = "a folder could not be read: " + narrow(sub);
        return false;
    }
    bool ok = true;
    do {
        const std::wstring name = fd.cFileName;
        if (name == L"." || name == L"..") continue;
        const std::wstring rel = sub.empty() ? name : sub + L"\\" + name;
        if (fd.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) {
            why = "the archive holds a link: " + narrow(rel);
            ok = false;
        } else if (fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) {
            ok = listInto(base, rel, rels, why);
        } else {
            std::string n = narrow(rel);
            std::replace(n.begin(), n.end(), '\\', '/');
            rels.push_back(std::move(n));
        }
    } while (ok && FindNextFileW(h, &fd));
    FindClose(h);
    return ok;
}

}  // namespace

// --- files ------------------------------------------------------------------------------------------------------------------
bool sha256File(const std::wstring& path, std::string& hexLower) {
    HANDLE f = CreateFileW(lp(path).c_str(), GENERIC_READ, FILE_SHARE_READ, nullptr, OPEN_EXISTING, FILE_FLAG_SEQUENTIAL_SCAN, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    BCRYPT_ALG_HANDLE alg = nullptr;
    BCRYPT_HASH_HANDLE hash = nullptr;
    bool ok = BCryptOpenAlgorithmProvider(&alg, BCRYPT_SHA256_ALGORITHM, nullptr, 0) >= 0 && BCryptCreateHash(alg, &hash, nullptr, 0, nullptr, 0, 0) >= 0;
    std::vector<unsigned char> buf(1 << 20);
    while (ok) {
        DWORD got = 0;
        if (!ReadFile(f, buf.data(), static_cast<DWORD>(buf.size()), &got, nullptr)) {
            ok = false;
            break;
        }
        if (got == 0) break;
        ok = BCryptHashData(hash, buf.data(), got, 0) >= 0;
    }
    unsigned char digest[32] = {};
    if (ok) ok = BCryptFinishHash(hash, digest, sizeof digest, 0) >= 0;
    if (hash) BCryptDestroyHash(hash);
    if (alg) BCryptCloseAlgorithmProvider(alg, 0);
    CloseHandle(f);
    if (!ok) return false;
    static const char* hex = "0123456789abcdef";
    hexLower.clear();
    for (const unsigned char b : digest) {
        hexLower.push_back(hex[b >> 4]);
        hexLower.push_back(hex[b & 15]);
    }
    return true;
}

bool listFiles(const std::wstring& dir, std::vector<std::string>& rels, std::string& why) {
    rels.clear();
    if (!listInto(dir, L"", rels, why)) return false;
    std::sort(rels.begin(), rels.end());
    return true;
}

d1l::ExistsIn existsIn(const std::wstring& root, const std::string& rel) {
    const DWORD a = GetFileAttributesW(lp(join(root, rel)).c_str());
    if (a == INVALID_FILE_ATTRIBUTES) return d1l::ExistsIn::No;
    return (a & FILE_ATTRIBUTE_DIRECTORY) ? d1l::ExistsIn::Folder : d1l::ExistsIn::File;
}

bool applySwap(const std::wstring& root, const std::wstring& unpacked, const std::wstring& backup, const d1l::SwapPlan& plan, std::string& why,
               bool& rolledBack) {
    rolledBack = true;
    if (!plan.ok) {
        why = plan.problem;
        return false;
    }
    if (!checkSwapPathsSafe(root, unpacked, backup, plan, why)) return false;
    for (size_t i = 0; i < plan.moves.size(); ++i) {
        if (doMove(plan.moves[i], root, unpacked, backup, why)) continue;
        for (const d1l::Move& undo : d1l::rollbackMoves(plan, i)) {
            std::string undoWhy;
            if (!doMove(undo, root, unpacked, backup, undoWhy)) {
                rolledBack = false;
                why += "; and putting it back failed: " + undoWhy;
            }
        }
        return false;
    }
    return true;
}

bool undoSwap(const std::wstring& root, const std::wstring& unpacked, const std::wstring& backup, const d1l::SwapPlan& plan, std::string& why) {
    bool ok = true;
    for (const d1l::Move& undo : d1l::rollbackMoves(plan, plan.moves.size())) {
        std::string one;
        if (!doMove(undo, root, unpacked, backup, one)) {
            ok = false;
            why += (why.empty() ? "" : "; ") + one;
        }
    }
    return ok;
}

bool deleteTree(const std::wstring& dir) {
    const DWORD a = GetFileAttributesW(lp(dir).c_str());
    if (a == INVALID_FILE_ATTRIBUTES) return true;
    if (!(a & FILE_ATTRIBUTE_DIRECTORY) || (a & FILE_ATTRIBUTE_REPARSE_POINT)) {
        SetFileAttributesW(lp(dir).c_str(), FILE_ATTRIBUTE_NORMAL);
        return (a & FILE_ATTRIBUTE_DIRECTORY) ? RemoveDirectoryW(lp(dir).c_str()) != 0 : DeleteFileW(lp(dir).c_str()) != 0;
    }
    WIN32_FIND_DATAW fd;
    HANDLE h = FindFirstFileW(lp(dir + L"\\*").c_str(), &fd);
    if (h != INVALID_HANDLE_VALUE) {
        do {
            const std::wstring name = fd.cFileName;
            if (name != L"." && name != L"..") deleteTree(dir + L"\\" + name);
        } while (FindNextFileW(h, &fd));
        FindClose(h);
    }
    SetFileAttributesW(lp(dir).c_str(), FILE_ATTRIBUTE_NORMAL);
    return RemoveDirectoryW(lp(dir).c_str()) != 0;
}

std::wstring updateFolder(const std::wstring& root) { return root + L"\\.update"; }

bool hasReparsePointInTree(const std::wstring& root, const std::wstring& path, std::string& why) {
    const std::wstring r = normWin(root), p = normWin(path);
    if (isReparseAt(r)) {
        why = "a link or junction is in the install path";
        return true;
    }
    const std::wstring prefix = (!r.empty() && r.back() == L'\\') ? r : (r + L"\\");
    const std::wstring lowR = widen(d1l::lowerAscii(narrow(r)));
    const std::wstring lowPrefix = widen(d1l::lowerAscii(narrow(prefix)));
    const std::wstring lowP = widen(d1l::lowerAscii(narrow(p)));
    if (lowP == lowR) return false;
    if (lowP.compare(0, lowPrefix.size(), lowPrefix) == 0) {
        for (size_t i = prefix.size(); i <= p.size(); ++i) {
            if (i == p.size() || p[i] == L'\\') {
                const std::wstring sub = p.substr(0, i);
                if (isReparseAt(sub)) {
                    why = "a link or junction is at " + narrow(sub.substr(prefix.size()));
                    return true;
                }
            }
        }
        return false;
    }
    if (isReparseAt(p)) {
        why = "a link or junction is in the update path";
        return true;
    }
    return false;
}

bool recoverInterruptedSwap(const std::wstring& root, const LogFn& logFn) {
    if (!hasSwapJournal(root)) return true;
    if (hasMarker(root)) return false;
    const std::string text = d1lw::readFile(lp(swapJournalPath(root)));
    d1l::SwapJournal j;
    if (!d1l::parseSwapJournal(text, j)) {
        writeMarker(root, "The interrupted swap journal is unreadable or damaged.");
        if (logFn) logFn(L"update: interrupted swap journal could not be read");
        return false;
    }
    const std::wstring unpacked = updateFolder(root) + L"\\" + widen(j.toVersion) + L"\\unpacked";
    const std::wstring backup = updateFolder(root) + L"\\backup-" + widen(j.fromVersion);
    std::string why;
    if (hasReparsePointInTree(root, updateFolder(root), why) ||
        hasReparsePointInTree(root, unpacked, why) ||
        hasReparsePointInTree(root, backup, why)) {
        writeMarker(root, why);
        if (logFn) logFn(L"update: interrupted swap refused because of a link: " + widen(why));
        return false;
    }
    bool ok = true;
    for (size_t i = j.moves.size(); i-- > 0;) {
        const d1l::Move& m = j.moves[i];
        const std::wstring rootFile = join(root, m.rel);
        const std::wstring unpackedFile = join(unpacked, m.rel);
        const std::wstring backupFile = join(backup, m.rel);
        if (hasReparsePointInTree(root, rootFile, why) ||
            hasReparsePointInTree(root, unpackedFile, why) ||
            hasReparsePointInTree(root, backupFile, why)) {
            ok = false;
            break;
        }
        if (m.kind == d1l::MoveKind::UnpackedToRoot) {
            if (existsIn(root, m.rel) == d1l::ExistsIn::File && existsIn(unpacked, m.rel) == d1l::ExistsIn::No) {
                std::string one;
                if (!moveOne(rootFile, unpackedFile, one, m.rel)) {
                    ok = false;
                    why += (why.empty() ? "" : "; ") + one;
                }
            }
        } else if (m.kind == d1l::MoveKind::RootToBackup) {
            if (existsIn(backup, m.rel) == d1l::ExistsIn::File && existsIn(root, m.rel) == d1l::ExistsIn::No) {
                std::string one;
                if (!moveOne(backupFile, rootFile, one, m.rel)) {
                    ok = false;
                    why += (why.empty() ? "" : "; ") + one;
                }
            }
        }
    }
    if (!ok) {
        writeMarker(root, why);
        if (logFn) logFn(L"update: could not finish rolling back an interrupted swap: " + widen(why));
        return false;
    }
    DeleteFileW(lp(swapJournalPath(root)).c_str());
    if (logFn) logFn(L"update: rolled back an interrupted update swap (" + widen(j.fromVersion) + L" -> " + widen(j.toVersion) + L")");
    return true;
}

void removeStaleFolders(const std::wstring& root, const d1l::Version& installed, const LogFn& logFn) {
    const std::wstring base = updateFolder(root);
    if (!isFolder(base) || isReparseAt(root) || isReparseAt(base) || hasMarker(root) || hasSwapJournal(root)) return;
    WIN32_FIND_DATAW fd;
    HANDLE h = FindFirstFileW(lp(base + L"\\*").c_str(), &fd);
    if (h == INVALID_HANDLE_VALUE) return;
    std::vector<std::wstring> names;
    do {
        if ((fd.dwFileAttributes & FILE_ATTRIBUTE_DIRECTORY) && wcscmp(fd.cFileName, L".") != 0 && wcscmp(fd.cFileName, L"..") != 0) {
            names.push_back(fd.cFileName);
        }
    } while (FindNextFileW(h, &fd));
    FindClose(h);
    for (const std::wstring& n : names) {
        if (!d1l::isStaleUpdateFolder(narrow(n), installed)) continue;
        const bool gone = deleteTree(base + L"\\" + n);
        if (logFn) logFn(std::wstring(L"update: removed the leftover folder ") + n + (gone ? L"" : L" (not completely)"));
    }
    RemoveDirectoryW(lp(base).c_str());  // only when empty
}

void removeAfterUpdate(const std::wstring& root, const LogFn& logFn) {
    if (hasMarker(root) || hasSwapJournal(root) || isReparseAt(root) || isReparseAt(updateFolder(root))) {
        if (logFn) logFn(L"update: the .update folder is kept (an earlier update needs attention)");
        return;
    }
    bool gone = false;
    for (int i = 0; i < 30; ++i) {
        gone = deleteTree(updateFolder(root));
        if (gone) break;
        Sleep(150);
    }
    if (logFn) logFn(gone ? L"update: removed the .update folder (download and backup)" : L"update: the .update folder could not be removed completely");
}

bool anotherInstanceRunning() {
    wchar_t self[MAX_PATH * 2];
    const DWORD n = GetModuleFileNameW(nullptr, self, static_cast<DWORD>(std::size(self)));
    if (n == 0 || n >= std::size(self)) return false;
    const std::wstring mine(self, n);
    HANDLE snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
    if (snap == INVALID_HANDLE_VALUE) return false;
    PROCESSENTRY32W pe{};
    pe.dwSize = sizeof pe;
    bool found = false;
    for (BOOL ok = Process32FirstW(snap, &pe); ok && !found; ok = Process32NextW(snap, &pe)) {
        if (pe.th32ProcessID == GetCurrentProcessId() || _wcsicmp(pe.szExeFile, L"Destiny.exe") != 0) continue;
        HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pe.th32ProcessID);
        if (!p) continue;
        wchar_t path[MAX_PATH * 2];
        DWORD len = static_cast<DWORD>(std::size(path));
        if (QueryFullProcessImageNameW(p, 0, path, &len)) found = _wcsicmp(std::wstring(path, len).c_str(), mine.c_str()) == 0;
        CloseHandle(p);
    }
    CloseHandle(snap);
    return found;
}

// --- the update -------------------------------------------------------------------------------------------------------------
void start(const Config& config) {
    {
        std::lock_guard<std::mutex> g(shared().lock);
        shared().config = config;
        shared().state = State{};
        shared().state.phase = Phase::Checking;
        shared().busy = true;
    }
    std::thread(runCheckWorker).detach();
}

State state() {
    std::lock_guard<std::mutex> g(shared().lock);
    return shared().state;
}

void retry() {
    {
        std::lock_guard<std::mutex> g(shared().lock);
        if (shared().busy || !shared().haveInfo || shared().state.phase != Phase::Failed) return;
        shared().busy = true;
        shared().state.done = shared().state.total = 0;
        shared().state.step = Step::Download;
    }
    std::thread(runUpdateWorker).detach();
}

bool closeAllowed() {
    std::lock_guard<std::mutex> g(shared().lock);
    return !shared().swapping;
}

}  // namespace d1_update
