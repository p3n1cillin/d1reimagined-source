// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - "Send report" (see report_upload.h): the facts of this PC, the WinHTTP POST, the pending folder and the dialog.
// The meta JSON, the multipart body, the size trimming, the outcomes and the retry rules are d1l/upload.h (unit tested); what is
// here is the thin Windows side. TLS certificates are always validated (no security flag is ever turned off).
#include "report_upload.h"

#include <winhttp.h>
#include <bcrypt.h>
#include <shellapi.h>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <condition_variable>
#include <filesystem>
#include <map>
#include <memory>
#include <optional>
#include <mutex>
#include <thread>

#include "bug_report.h"
#include "d1l/file_guard.h"
#include "d1l/json.h"
#include "d1l/report.h"
#include "d1l/session.h"
#include "d1l/tester_id.h"
#include "d1l/diag.h"
#include "d1l/upload.h"
#include "event_log.h"
#include "ui_controls.h"
#include "ui_draw.h"
#include "win_util.h"

#ifndef D1L_VERSION
#define D1L_VERSION ""
#endif

namespace d1_upload {
namespace {

namespace fs = std::filesystem;
using d1lw::narrow;
using d1lw::widen;
using namespace d1ui;

// --- random, ids, facts ------------------------------------------------------------------------------------------------------

bool randomBytes(std::array<std::uint8_t, 16>& out) {
    return BCryptGenRandom(nullptr, out.data(), static_cast<ULONG>(out.size()), BCRYPT_USE_SYSTEM_PREFERRED_RNG) == 0;
}

// The first line of a text file, without the BOM and the line end ("" when missing).
std::string firstLine(const std::wstring& file) {
    std::string t = d1lw::readFile(file);
    if (t.compare(0, 3, "\xEF\xBB\xBF") == 0) t.erase(0, 3);
    t = t.substr(0, t.find_first_of("\r\n"));
    while (!t.empty() && (t.back() == ' ' || t.back() == '\t')) t.pop_back();
    return t;
}

// The install id: a random UUIDv4 made once and kept in %LOCALAPPDATA%\d1reimagined\install-id.txt (one line; the hosted-server
// mode reads the same file). Not derived from the hardware or an account. "" when it cannot be made or kept.
std::string installId() {
    const std::wstring dir = d1_report::launcherLogFolder();
    if (dir.empty()) return {};
    const std::wstring file = dir + L"\\install-id.txt";
    if (const std::string have = firstLine(file); d1l::isUuid4(have)) return have;
    std::array<std::uint8_t, 16> rnd{};
    if (!randomBytes(rnd)) return {};
    const std::string id = d1l::uuid4FromBytes(rnd);
    d1lw::makeDirs(dir);
    return d1lw::writeFile(file, id + "\n") ? id : std::string();
}

std::string osText() {
    using Fn = LONG(WINAPI*)(PRTL_OSVERSIONINFOW);
    const auto fn = reinterpret_cast<Fn>(reinterpret_cast<void*>(GetProcAddress(GetModuleHandleW(L"ntdll.dll"), "RtlGetVersion")));
    RTL_OSVERSIONINFOW v{};
    v.dwOSVersionInfoSize = sizeof v;
    if (!fn || fn(&v) != 0) return {};
    return "Windows " + std::to_string(v.dwMajorVersion) + "." + std::to_string(v.dwMinorVersion) + "." + std::to_string(v.dwBuildNumber);
}

std::string cpuText() {
    wchar_t name[128] = L"";
    DWORD size = sizeof name;
    if (RegGetValueW(HKEY_LOCAL_MACHINE, L"HARDWARE\\DESCRIPTION\\System\\CentralProcessor\\0", L"ProcessorNameString", RRF_RT_REG_SZ, nullptr, name, &size) !=
        ERROR_SUCCESS) {
        return {};
    }
    std::wstring cpu = name;
    while (!cpu.empty() && cpu.back() == L' ') cpu.pop_back();
    while (!cpu.empty() && cpu.front() == L' ') cpu.erase(cpu.begin());
    return narrow(cpu);
}

// The primary display adapter's description (the first one when none is marked primary).
std::string gpuText() {
    DISPLAY_DEVICEW dev{};
    dev.cb = sizeof dev;
    std::wstring first;
    for (DWORD i = 0; EnumDisplayDevicesW(nullptr, i, &dev, 0); ++i) {
        if (first.empty()) first = dev.DeviceString;
        if (dev.StateFlags & DISPLAY_DEVICE_PRIMARY_DEVICE) return narrow(dev.DeviceString);
    }
    return narrow(first);
}

long long ramGb() {
    ULONGLONG kb = 0;
    unsigned long long bytes = 0;
    if (GetPhysicallyInstalledSystemMemory(&kb) && kb > 0) {
        bytes = kb * 1024ULL;
    } else {
        MEMORYSTATUSEX m{};
        m.dwLength = sizeof m;
        if (GlobalMemoryStatusEx(&m)) bytes = m.ullTotalPhys;
    }
    constexpr unsigned long long gib = 1024ULL * 1024 * 1024;
    return static_cast<long long>((bytes + gib / 2) / gib);
}

// The last session the launcher started ("orbit", "mission1", "tower"), as kept in launcher-state.txt; none when it never started one.
std::optional<std::string> lastActivity() {
    const std::wstring appdata = d1lw::envVar(L"APPDATA");
    if (appdata.empty()) return std::nullopt;
    d1l::Session s = d1l::Session::Orbit;
    const std::string state = d1lw::readFile(appdata + L"\\d1reimagined\\launcher-state.txt");
    if (!d1l::parseLastSession(state, s)) return std::nullopt;
    return std::string(d1l::sessionId(s));  // the bare session id: the report site may validate it (the activity index is in report.txt's session line)
}

std::string nowIsoUtc() {
    SYSTEMTIME t;
    GetSystemTime(&t);
    return d1l::formatIsoUtc(t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
}

std::string stampLocal() {
    SYSTEMTIME t;
    GetLocalTime(&t);
    char buf[40];
    std::snprintf(buf, sizeof buf, "%04d%02d%02d-%02d%02d%02d", t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond);
    return buf;
}

std::string relaySession;  // set by setRelaySession (the UI thread)
std::string testerId;      // set by setTesterId (the UI thread)

// --- WinHTTP -----------------------------------------------------------------------------------------------------------------

struct Result {
    d1l::SendOutcome outcome = d1l::SendOutcome::NetworkError;
    std::string id, serverError;
};

struct Handle {
    HINTERNET h = nullptr;
    explicit Handle(HINTERNET v = nullptr) : h(v) {}
    ~Handle() {
        if (h) WinHttpCloseHandle(h);
    }
    Handle(const Handle&) = delete;
    Handle& operator=(const Handle&) = delete;
};

// POST `body`; the HTTP status (0 when there was no answer) and the first bytes of the answer.
int httpPost(const std::wstring& url, const std::wstring& contentType, const std::string& body, std::string& response, int timeoutMs = 60000) {
    URL_COMPONENTSW u{};
    u.dwStructSize = sizeof u;
    u.dwSchemeLength = u.dwHostNameLength = u.dwUrlPathLength = u.dwExtraInfoLength = static_cast<DWORD>(-1);
    if (!WinHttpCrackUrl(url.c_str(), 0, 0, &u) || u.nScheme != INTERNET_SCHEME_HTTPS) return 0;  // https only
    const std::wstring host(u.lpszHostName, u.dwHostNameLength);
    const std::wstring path = std::wstring(u.lpszUrlPath, u.dwUrlPathLength) + std::wstring(u.lpszExtraInfo, u.dwExtraInfoLength);
    const std::wstring agent = widen(std::string("D1ReimaginedLauncher/") + D1L_VERSION);
    Handle session(WinHttpOpen(agent.c_str(), WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY, WINHTTP_NO_PROXY_NAME,
                               WINHTTP_NO_PROXY_BYPASS, 0));
    if (!session.h) return 0;
    const int connectMs = std::min(15000, timeoutMs);
    WinHttpSetTimeouts(session.h, 10000, connectMs, timeoutMs, timeoutMs);
    DWORD protocols = 0x00000800 /* TLS 1.2 */ | 0x00002000 /* TLS 1.3 */;
    WinHttpSetOption(session.h, WINHTTP_OPTION_SECURE_PROTOCOLS, &protocols, sizeof protocols);  // best effort: older Windows lacks TLS 1.3
    Handle connect(WinHttpConnect(session.h, host.c_str(), u.nPort, 0));
    if (!connect.h) return 0;
    Handle request(WinHttpOpenRequest(connect.h, L"POST", path.c_str(), nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_SECURE));
    if (!request.h) return 0;
    DWORD noRedirects = WINHTTP_DISABLE_REDIRECTS;  // a 3xx is an answer we do not follow (and do not retry)
    if (!WinHttpSetOption(request.h, WINHTTP_OPTION_DISABLE_FEATURE, &noRedirects, sizeof noRedirects)) return 0;
    const std::wstring header = L"Content-Type: " + contentType;
    if (body.size() > 0xFFFFFFF0u) return 0;
    if (!WinHttpSendRequest(request.h, header.c_str(), static_cast<DWORD>(-1), WINHTTP_NO_REQUEST_DATA, 0, static_cast<DWORD>(body.size()), 0)) return 0;
    for (size_t off = 0; off < body.size();) {
        const DWORD chunk = static_cast<DWORD>(std::min<size_t>(body.size() - off, 64 * 1024));
        DWORD wrote = 0;
        if (!WinHttpWriteData(request.h, body.data() + off, chunk, &wrote) || wrote == 0) return 0;
        off += wrote;
    }
    if (!WinHttpReceiveResponse(request.h, nullptr)) return 0;
    DWORD status = 0, size = sizeof status;
    if (!WinHttpQueryHeaders(request.h, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_HEADER_NAME_BY_INDEX, &status, &size, WINHTTP_NO_HEADER_INDEX)) return 0;
    response.clear();
    for (;;) {
        DWORD avail = 0;
        if (!WinHttpQueryDataAvailable(request.h, &avail) || avail == 0) break;
        char buf[4096];
        DWORD got = 0;
        if (!WinHttpReadData(request.h, buf, std::min<DWORD>(avail, sizeof buf), &got) || got == 0) break;
        if (response.size() < 16 * 1024) response.append(buf, got);
    }
    return static_cast<int>(status);
}

// One attempt: builds the request and sends it.
Result sendOnce(const std::string& metaJson, const std::string& zipName, const std::string& zipBytes, int timeoutMs = 60000) {
    Result r;
    std::string boundary, body;
    bool unique = false;
    for (int i = 0; i < 16 && !unique; ++i) {  // a boundary that occurs nowhere in the body
        std::array<std::uint8_t, 16> rnd{};
        if (!randomBytes(rnd)) return r;
        boundary = d1l::boundaryFromBytes(rnd);
        unique = zipBytes.find(boundary) == std::string::npos && metaJson.find(boundary) == std::string::npos;
    }
    if (!unique) {
        r.outcome = d1l::SendOutcome::Other;
        return r;
    }
    body = d1l::buildReportRequest(boundary, metaJson, zipName, zipBytes);
    if (body.size() > d1l::kReportMaxBytes) {
        r.outcome = d1l::SendOutcome::TooLarge;
        return r;
    }
    std::string response;
    const int status = httpPost(widen(d1l::kReportEndpoint), widen(d1l::multipartContentType(boundary)), body, response, timeoutMs);
    r.outcome = d1l::outcomeFromStatus(status);
    if (r.outcome == d1l::SendOutcome::Created) {
        r.id = d1l::parseReportId(response);  // may be empty: a 201 is still a sent report
    } else if (r.outcome == d1l::SendOutcome::BadRequest) {
        d1l::Json j;
        std::string err;
        if (d1l::Json::parse(response, j, err)) {
            if (const d1l::Json* e = j.find("error"); e && e->isString()) r.serverError = d1l::truncateChars(e->asString(), 200);
        }
    }
    return r;
}

// --- the pending folder ------------------------------------------------------------------------------------------------------

fs::path pendingDir() {
    const std::wstring base = d1_report::launcherLogFolder();
    return base.empty() ? fs::path() : fs::path(base) / L"pending-reports";
}

// Keeps a report for later, with the attempts already made (1: the Send that failed; the cap of 3 counts it). <stem>.zip, <stem>.json (written last: it marks the report as complete) and <stem>.state.
// Returns the entry's base path (<dir>\<stem>), or an empty path when it could not be kept. The writing is d1l::savePendingEntry (whole files, .json last).
fs::path savePending(const std::string& metaJson, const std::string& zipBytes, int attempts) {
    const fs::path dir = pendingDir();
    std::array<std::uint8_t, 16> rnd{};
    if (dir.empty() || !randomBytes(rnd)) return {};
    std::string stem = d1l::uuid4FromBytes(rnd);
    stem.erase(std::remove(stem.begin(), stem.end(), '-'), stem.end());
    return d1l::savePendingEntry(dir, stem, metaJson, zipBytes, attempts);
}

void removePending(const fs::path& base) { d1l::removePendingEntry(base); }

// A fresh upload_uid (UUIDv4, CSPRNG: BCryptGenRandom); "" when the system has no random bytes.
std::string newUploadUid() {
    std::array<std::uint8_t, 16> rnd{};
    return randomBytes(rnd) ? d1l::uuid4FromBytes(rnd) : std::string();
}

std::mutex noticeLock;
std::string noticeText;
std::string autoSentText;
HWND noticeWindow = nullptr;
std::atomic<bool> retryRunning{false};
std::mutex autoLock;
std::condition_variable autoCv;
int autoInFlight = 0;

size_t pendingCount() {
    const fs::path dir = pendingDir();
    std::error_code ec;
    size_t n = 0;
    if (!dir.empty()) {
        for (fs::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec)) {
            if (it->path().extension() == L".json" && d1l::isPendingStem(narrow(it->path().stem().wstring()))) ++n;
        }
    }
    return n;
}

d1l::ReportMeta buildMetaBase(const Inputs& in, const std::string& kind, const d1l::SessionFacts& sessionSnapshot) {
    d1l::ReportMeta m;
    m.kind = kind;
    m.launcherVersion = D1L_VERSION;
    m.os = osText();
    m.cpu = cpuText();
    m.gpu = gpuText();  // the Windows primary adapter (report.txt lists every adapter); replaced below by the emulator log's GPU_Model
    m.ramGb = ramGb();
    m.activity = lastActivity();
    m.occurredAt = nowIsoUtc();
    m.installId = installId();
    // relay_session: the hosted-server session writes relay-session.txt (one line) in its run folder; else what was set; else null.
    std::string relay;
    // (beside the logs, or in boot\: see d1l::relaySessionFiles)
    // Only the current start log's run counts: a previous run's id goes into report.txt's notes instead (bug_report.cpp).
    bool fromPrevious = false;
    const std::wstring run = d1_report::lastRunFolder(in.launcherLog, &fromPrevious, sessionSnapshot.startedFileTime);
    if (!run.empty()) {
        relay = d1l::chooseRelaySession(fromPrevious, d1_report::relaySessionOf(run)).meta;
    }
    // gpu: the card the emulator really rendered on (the GPU_Model line of its log); on a laptop it is not always the Windows primary adapter.
    // An older run on this PC names the same card, so the run folder's log counts even when it is the previous start's.
    if (const std::string model = d1l::gpuFromEmulatorLog(d1_report::emulatorLogForFailure(run, in.root, 24ull * 3600)); !model.empty()) m.gpu = model;
    if (relay.empty()) relay = relaySession;
    if (!relay.empty()) m.relaySession = d1l::truncateChars(relay, 200);
    // tester: the id of the latest hosted start (a This PC start clears it). Not sent for a run folder that is the previous start's.
    if (!fromPrevious && d1l::testerIdOk(testerId)) m.tester = testerId;
    return m;
}

std::atomic<bool> termsInForce{false};
std::atomic<bool> autoReportsSwitch{true};  // Settings > Automatic reports

// Each saved report once; a report that was sent, rejected or given up on is removed.
void retryPending(HWND notify) {
    const fs::path dir = pendingDir();
    std::error_code ec;
    std::vector<fs::path> stems;
    if (!dir.empty()) {
        for (fs::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec)) {
            if (it->path().extension() == L".json" && d1l::isPendingStem(narrow(it->path().stem().wstring()))) stems.push_back(it->path().parent_path() / it->path().stem());
        }
    }
    int rejected = 0, gaveUp = 0;
    for (const fs::path& base : stems) {
        const std::string meta = d1lw::readFile(base.wstring() + L".json");
        const std::string zip = d1lw::readFile(base.wstring() + L".zip");
        const int before = d1l::parsePendingState(d1lw::readFile(base.wstring() + L".state"));
        if (meta.empty() || zip.empty()) {  // incomplete or damaged: nothing to send
            removePending(base);
            ++rejected;
            continue;
        }
        if (!d1l::pendingMaySend(meta, zip, termsInForce, autoReportsSwitch)) continue;  // automatic, or holding a play trace, while the tester terms are not accepted: stays unsent
        // The count goes to disk before the send: a crash or a full disk cannot make a report retry for ever.
        if (before >= d1l::kPendingMaxAttempts || !d1lw::writeFile(base.wstring() + L".state", d1l::writePendingState(before + 1))) {
            removePending(base);
            ++gaveUp;
            continue;
        }
        const std::string stem = narrow(base.filename().wstring());
        const Result r = sendOnce(meta, "ProjectTiger-report-" + stem.substr(0, 8) + ".zip", zip);
        const d1l::PendingStep step = d1l::pendingAfterAttempt(before, r.outcome);
        switch (step.action) {
        case d1l::PendingAction::Sent:
            removePending(base);
            if (d1l::isAutoReportMeta(meta)) {
                {
                    std::lock_guard<std::mutex> g(noticeLock);
                    autoSentText = r.id.empty() ? std::string("Report sent") : "Report sent (" + r.id + ")";
                }
                if (notify) PostMessageW(notify, kMsgAutoSent, 0, 0);
            }
            break;
        case d1l::PendingAction::Keep: break;  // its count (before + 1) is already written
        case d1l::PendingAction::DropRejected: removePending(base); ++rejected; break;
        case d1l::PendingAction::DropGaveUp: removePending(base); ++gaveUp; break;
        }
    }
    const std::string text = d1l::droppedNotice(rejected, gaveUp);
    if (!text.empty()) {
        {
            std::lock_guard<std::mutex> g(noticeLock);
            noticeText = text;
        }
        if (notify) PostMessageW(notify, kMsgNotice, 0, 0);
    }
}

// --- the dialog --------------------------------------------------------------------------------------------------------------

enum class Phase { Form, Sending, Sent, Failed, Queued };

struct Async {
    std::mutex lock;
    bool done = false;
    Result result;
};

// What the worker thread hands back: the files of the report, shortened to the size limit, and the zip.
struct Gather {
    std::mutex lock;
    bool done = false;
    std::string problem;                                // the files could not be gathered, or are too large
    std::vector<std::pair<std::string, size_t>> files;  // what the zip holds
    std::string zipBytes;
    d1l::ReleaseFacts release;  // RELEASE.txt, read by the worker (never an online-only file)
};

struct State {
    bool open = false;
    Phase phase = Phase::Form;
    std::string kind = "bug";
    d1l::ReportMeta meta;  // everything but the description and the contact
    std::string zipName, zipBytes, metaJson;
    std::vector<std::pair<std::string, size_t>> files;  // what the zip holds
    char description[8192] = "";
    char contact[256] = "";
    std::shared_ptr<Async> async;
    std::string reportId, message;
    bool retryable = false, savedForLater = false, copied = false;
    std::string problem;  // the files could not be gathered
    // The files are gathered on a worker thread, so the window keeps drawing; Send waits until they are ready. A dialog closed (or
    // replaced) meanwhile just drops its handle: the worker only ever touches its own Gather.
    bool gathering = false;
    std::shared_ptr<Gather> gather;
    std::string installProblem;  // set by open() on the UI thread; shown once the files are ready
} s;

// Called by the UI thread each frame: takes the worker's result once it is ready.
void pollGather() {
    if (!s.gathering || !s.gather) return;
    std::lock_guard<std::mutex> g(s.gather->lock);
    if (!s.gather->done) return;
    s.gathering = false;
    s.problem = s.gather->problem;
    s.files = std::move(s.gather->files);
    s.zipBytes = std::move(s.gather->zipBytes);
    s.meta.release = s.gather->release.version;
    s.meta.emulatorRev = s.gather->release.emulatorRev;
    if (s.problem.empty() && !s.installProblem.empty()) s.problem = s.installProblem;
    d1_events::write(L"dialog shown: send a report (" + widen(s.kind) + L"), " + std::to_wstring(s.files.size()) + L" files, " +
                     (s.problem.empty() ? L"ready; nothing is sent until Send is pressed" : L"cannot be sent: the files could not be gathered"));
}

std::string trimmed(const char* text) {
    std::string t = text;
    while (!t.empty() && (t.back() == ' ' || t.back() == '\t' || t.back() == '\r' || t.back() == '\n')) t.pop_back();
    size_t i = 0;
    while (i < t.size() && (t[i] == ' ' || t[i] == '\t' || t[i] == '\r' || t[i] == '\n')) ++i;
    return t.substr(i);
}

std::string sizeText(size_t n) {
    if (n >= 1024 * 1024) return std::to_string((n * 10 / (1024 * 1024)) / 10) + "." + std::to_string((n * 10 / (1024 * 1024)) % 10) + " MB";
    if (n >= 1024) return std::to_string((n + 512) / 1024) + " KB";
    return std::to_string(n) + " B";
}

// The meta for what is typed now, every text in it redacted like the logs.
std::string currentMetaJson() {
    d1l::ReportMeta m = s.meta;
    m.description = s.description;
    const std::string c = trimmed(s.contact);
    if (!c.empty()) m.contact = c;
    return d1l::buildMetaJson(d1l::redactMeta(std::move(m), d1_report::thisPcRedaction()));  // typed text too: user folders and the PC name never leave
}

void beginSend() {
    d1_events::write(L"Send pressed in the report dialog");
    s.metaJson = currentMetaJson();
    s.phase = Phase::Sending;
    s.async = std::make_shared<Async>();
    std::thread([a = s.async, meta = s.metaJson, name = s.zipName, zip = s.zipBytes] {
        const Result r = sendOnce(meta, name, zip);
        std::lock_guard<std::mutex> g(a->lock);
        a->result = r;
        a->done = true;
    }).detach();
}

// What a finished send leads to.
const wchar_t* outcomeWord(d1l::SendOutcome o) {
    switch (o) {
    case d1l::SendOutcome::Created: return L"sent";
    case d1l::SendOutcome::BadRequest: return L"refused by the server (400)";
    case d1l::SendOutcome::TooLarge: return L"too large for the server (413)";
    case d1l::SendOutcome::RateLimited: return L"rate limited (429)";
    case d1l::SendOutcome::Unavailable: return L"server unavailable (5xx)";
    case d1l::SendOutcome::NetworkError: return L"no answer (network error)";
    case d1l::SendOutcome::Other: break;
    }
    return L"an answer that is not known";
}

void finishSend(const Result& r) {
    d1_events::write(std::wstring(L"report send finished: ") + outcomeWord(r.outcome));
    s.retryable = d1l::outcomeRetryable(r.outcome);
    s.savedForLater = false;
    s.copied = false;
    if (r.outcome == d1l::SendOutcome::Created) {
        s.reportId = r.id;  // "" when the server returned none
        s.phase = Phase::Sent;
        return;
    }
    s.message = d1l::outcomeText(r.outcome, r.serverError);
    if (r.outcome == d1l::SendOutcome::RateLimited) {  // keep it pending: the next start tries again
        if (!savePending(s.metaJson, s.zipBytes, 1).empty()) {  // the meta keeps its upload_uid: the retry sends the same one
            s.savedForLater = true;
            s.message += " The report was saved, and Destiny tries again the next time it starts.";
        }
    }
    s.phase = Phase::Failed;
}

void showZip() {
    const std::wstring dir = d1_report::launcherLogFolder() + L"\\report-preview";
    d1lw::makeDirs(dir);
    std::error_code ec;
    for (fs::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec)) {  // only the zip being shown is kept
        if (it->path().extension() == L".zip") DeleteFileW(it->path().c_str());
    }
    const std::wstring file = dir + L"\\" + widen(s.zipName);
    if (!d1lw::writeFile(file, s.zipBytes)) {
        modalShow("Send report", "The zip could not be written to look at.", {{"OK", 1, true}}, ModalKind::Problem);
        return;
    }
    const std::wstring args = L"/select,\"" + file + L"\"";
    ShellExecuteW(nullptr, L"open", L"explorer.exe", args.c_str(), nullptr, SW_SHOWNORMAL);
}

const char* const kIncluded =
    "The report holds facts about your PC (Windows version, processor, memory, graphics card and driver, monitors, the folders the game uses), "
    "Windows' own crash records of our programs from the last 14 days, the logs of the last three runs, the play trace of your latest session "
    "(your input, where your Guardian is and which screen you are in; only while the tester terms are accepted), and your install identifier "
    "(a random number made once on this PC, not from your hardware or account).";

const char* const kPrivacy =
    "Logs can contain details about your PC. User folders and the PC name are replaced before sending. Reports are kept for 90 days, then deleted; "
    "quote the report id to have one deleted.";

}  // namespace

void setRelaySession(const std::string& id) { relaySession = id; }
void setTesterId(const std::string& id) { testerId = id; }

void setTermsInForce(bool inForce) { termsInForce = inForce; }
void setAutoReportsSwitch(bool on) { autoReportsSwitch = on; }

int purgePendingForDecline() {
    const fs::path dir = pendingDir();
    std::error_code ec;
    std::vector<fs::path> stems;
    if (!dir.empty()) {
        for (fs::directory_iterator it(dir, ec), end; !ec && it != end; it.increment(ec)) {
            if (it->path().extension() == L".json" && d1l::isPendingStem(narrow(it->path().stem().wstring()))) stems.push_back(it->path().parent_path() / it->path().stem());
        }
    }
    int removed = 0;
    for (const fs::path& base : stems) {
        const std::string meta = d1lw::readFile(base.wstring() + L".json");
        const std::string zip = d1lw::readFile(base.wstring() + L".zip");
        if (d1l::pendingMaySend(meta, zip, false)) continue;  // a report sent by hand without a trace stays queued
        removePending(base);
        ++removed;
    }
    return removed;
}

void startQuietRetry(HWND notify) {
    if (retryRunning.exchange(true)) return;
    std::error_code ec;
    const fs::path dir = pendingDir();
    if (dir.empty() || !fs::is_directory(dir, ec)) {
        retryRunning = false;
        return;
    }
    std::thread([notify] {
        retryPending(notify);
        retryRunning = false;
    }).detach();
}

void setNoticeWindow(HWND notify) {
    std::lock_guard<std::mutex> g(noticeLock);
    noticeWindow = notify;
}

std::string takeAutoSentNote() {
    std::lock_guard<std::mutex> g(noticeLock);
    std::string t;
    t.swap(autoSentText);
    return t;
}

std::string takeNotice() {
    std::lock_guard<std::mutex> g(noticeLock);
    std::string t;
    t.swap(noticeText);
    return t;
}

void open(const Inputs& in, const char* kind) {
    s = State{};
    s.open = true;
    s.kind = kind && std::string(kind) == "crash" ? "crash" : "bug";

    // The files, as the "Save bug report" zip has them, trimmed to the size limit: gathered on a worker thread (the window keeps
    // drawing; Send is disabled until they are ready). The worker gets copies of everything it reads, taken here on the UI thread.
    s.zipName = "ProjectTiger-report-" + stampLocal() + ".zip";
    s.gathering = true;
    s.gather = std::make_shared<Gather>();
    const d1l::SessionFacts sessionSnapshot = d1_report::sessionFacts();
    std::thread([g = s.gather, in, sessionSnapshot] {
        // RELEASE.txt is read here, not on the window's thread, and never when Windows marks it online-only.
        const std::wstring releaseFile = in.root + L"\\RELEASE.txt";
        const d1l::ReleaseFacts release =
            d1l::parseReleaseText(d1l::mayOpenForReport(GetFileAttributesW(releaseFile.c_str())) ? d1lw::readFile(releaseFile) : std::string());
        std::vector<d1l::ReportFile> files;
        std::string problem = narrow(d1_report::collect(in.root, in.releaseLabel, in.checks, in.launcherLog, in.runRoots, files, &sessionSnapshot));
        std::vector<std::pair<std::string, size_t>> shown;
        std::string zip;
        if (problem.empty()) {
            d1l::StagedTrim t = d1l::trimReportFilesStaged(std::move(files), d1l::kReportMaxBytes - d1l::kMetaReserve);  // (collect already did: a safety)
            if (!t.fits) problem = "The report is too large to send.";
            for (const d1l::ReportFile& f : t.files) shown.push_back({f.name, f.bytes.size()});
            zip = d1l::makeZip(t.files);
        }
        std::lock_guard<std::mutex> guard(g->lock);
        g->problem = std::move(problem);
        g->files = std::move(shown);
        g->zipBytes = std::move(zip);
        g->release = release;
        g->done = true;
    }).detach();

    // The facts of this PC; the whole meta is redacted when it is built for sending (currentMetaJson).
    // (release and emulator_rev come from the worker's RELEASE.txt read: pollGather)
    s.meta = buildMetaBase(in, s.kind, sessionSnapshot);
    s.meta.uploadUid = newUploadUid();  // once for this report: every Send press in this dialog, and the queued copy, carry it
    if (s.meta.installId.empty()) s.installProblem = "Destiny could not make or keep its install id, so a report cannot be sent.";
    d1_events::write(L"dialog opened: send a report (" + widen(s.kind) + L"), gathering the files");
}

void submitAuto(const Inputs& in, const char* kind, const std::string& description, bool blocking) {
    const std::string k = (kind && std::string(kind) == "crash") ? "crash" : "log";
    const d1l::SessionFacts sessionSnapshot = d1_report::sessionFacts();
    d1l::ReportMeta meta = buildMetaBase(in, k, sessionSnapshot);
    if (meta.installId.empty()) {
        d1_events::write(L"auto-report skipped: no install id");
        return;
    }
    meta.description = description;
    meta.uploadUid = newUploadUid();  // made once, before the report is first queued; the queued meta keeps it for every retry
    const std::string zipName = "ProjectTiger-report-" + stampLocal() + ".zip";
    const int timeoutMs = 30000;  // a closing launcher gets the same send budget (the entry is queued first, so a cut-off send is only retried)
    {
        std::lock_guard<std::mutex> g(autoLock);
        ++autoInFlight;
    }
    std::thread([in, sessionSnapshot, meta = std::move(meta), zipName, timeoutMs, k]() mutable {
        struct DoneGuard {
            ~DoneGuard() {
                std::lock_guard<std::mutex> g(autoLock);
                if (autoInFlight > 0) --autoInFlight;
                autoCv.notify_all();
            }
        } guard;
        const std::wstring releaseFile = in.root + L"\\RELEASE.txt";
        const d1l::ReleaseFacts release =
            d1l::parseReleaseText(d1l::mayOpenForReport(GetFileAttributesW(releaseFile.c_str())) ? d1lw::readFile(releaseFile) : std::string());
        meta.release = release.version;
        meta.emulatorRev = release.emulatorRev;
        std::vector<d1l::ReportFile> files;
        const std::string problem = narrow(d1_report::collect(in.root, in.releaseLabel, in.checks, in.launcherLog, in.runRoots, files, &sessionSnapshot));
        if (!problem.empty()) {
            d1_events::write(L"auto-report skipped: files could not be gathered");
            return;
        }
        d1l::StagedTrim t = d1l::trimReportFilesStaged(std::move(files), d1l::kReportMaxBytes - d1l::kMetaReserve);
        if (!t.fits) {
            d1_events::write(L"auto-report skipped: report too large");
            return;
        }
        const std::string zipBytes = d1l::makeZip(t.files);
        const std::string metaJson = d1l::buildMetaJson(d1l::redactMeta(std::move(meta), d1_report::thisPcRedaction()));
        // Queue first: the entry is on disk (attempts 0) before the send starts, so a launcher that exits mid-send loses nothing; the
        // next start's retry sends it (same upload_uid). Over the cap, or when it cannot be written: sent once, not kept.
        fs::path queued;
        if (pendingCount() < static_cast<size_t>(d1l::kAutoPendingCap)) {
            queued = savePending(metaJson, zipBytes, 0);
            if (queued.empty()) d1_events::write(L"auto-report (" + widen(k) + L") could not be queued: sent once without a copy kept");
        } else {
            d1_events::write(L"auto-report (" + widen(k) + L") not queued: the pending folder is full; sent once without a copy kept");
        }
        const Result r = sendOnce(metaJson, zipName, zipBytes, timeoutMs);
        const d1l::PendingStep step = d1l::pendingAfterAttempt(0, r.outcome);
        if (r.outcome == d1l::SendOutcome::Created) {
            if (!queued.empty()) removePending(queued);  // stored (201): only now is the copy deleted
            d1_events::write(L"auto-report sent (" + widen(k) + L"): " + (r.id.empty() ? std::wstring(L"ok") : widen(r.id)));
            HWND notify = nullptr;
            {
                std::lock_guard<std::mutex> g(noticeLock);
                autoSentText = r.id.empty() ? std::string("Report sent") : "Report sent (" + r.id + ")";
                notify = noticeWindow;
            }
            if (notify) PostMessageW(notify, kMsgAutoSent, 0, 0);
        } else if (step.action == d1l::PendingAction::Keep && !queued.empty()) {
            // kept for the next start's retry, with the attempt counted
            if (!d1l::writeDurable(fs::path(queued.wstring() + L".state"), d1l::writePendingState(step.attempts))) removePending(queued);
            d1_events::write(L"auto-report queued for retry (" + widen(k) + L"): " + outcomeWord(r.outcome));
        } else {
            if (!queued.empty()) removePending(queued);  // rejected (or out of tries): dropped
            d1_events::write(L"auto-report not sent (" + widen(k) + L"): " + outcomeWord(r.outcome));
        }
    }).detach();
    if (blocking) waitForAutoSubmit(35000);
}

void waitForAutoSubmit(int maxWaitMs) {
    if (maxWaitMs <= 0) return;
    std::unique_lock<std::mutex> g(autoLock);
    autoCv.wait_for(g, std::chrono::milliseconds(maxWaitMs), [] { return autoInFlight == 0; });
}

bool isOpen() { return s.open; }

bool draw(ImVec2 size) {
    ImDrawList* dl = ImGui::GetWindowDrawList();
    ImGuiIO& io = ImGui::GetIO();
    const float x0 = S(ds::margin), top = S(34), right = size.x - x0;
    float y = top;

    drawMark(dl, ImVec2(x0, top), S(30));
    drawSpaced(dl, fonts.inter600, 12, ImVec2(x0 + S(30 + 14), top + S(15) - capMid(fonts.inter600, 12)), colour::gold, s.kind == "crash" ? "CRASH REPORT" : "BUG REPORT", 2.4f);
    y += S(30 + 22);
    y += drawText(dl, fonts.sg700, ds::title, ImVec2(x0, y), colour::text, "Send a report") + S(2);
    drawTextMid(dl, fonts.inter400, ds::body - 1, x0, y + S(12), colour::muted,
                s.kind == "crash" ? "The last start did not work. Nothing is sent until you press Send." : "Nothing is sent until you press Send.");
    y += S(36);

    const float barH = S(ds::large), barY = size.y - top - barH;
    const ImVec2 pmin(x0, y), pmax(right, barY - S(18));
    drawPanel(dl, pmin, pmax, S(ds::rPanel));
    const float pad = S(28);
    pollGather();
    const bool sending = s.phase == Phase::Sending;
    bool closeIt = false;
    const float bw = S(140), gap = S(12);

    if (s.phase == Phase::Sending) {  // the answer arrives from the sending thread
        bool done = false;
        Result r;
        {
            std::lock_guard<std::mutex> g(s.async->lock);
            done = s.async->done;
            r = s.async->result;
        }
        if (done) finishSend(r);
    }

    if (s.phase == Phase::Form) {
        const float colGap = S(32);
        const float leftW = (pmax.x - pmin.x - 2 * pad - colGap) * 0.54f;
        const float rx = pmin.x + pad + leftW + colGap, rw = pmax.x - pad - rx;
        float ly = pmin.y + pad, ry = ly;
        // Left: what happened, and a way to reach the player.
        drawTextMid(dl, fonts.inter600, ds::bodySm, pmin.x + pad, ly + S(10), colour::secondary, "What happened?");
        ly += S(28);
        const float areaH = pmax.y - pmin.y - 2 * pad - S(28) - S(16) - S(22) - S(ds::medium) - S(28);
        textArea("##desc", ImVec2(pmin.x + pad, ly), leftW, std::max(S(90), areaH), s.description, sizeof s.description, s.problem.empty(),
                 "What you were doing and what went wrong. Up to 4000 characters.");
        ly += std::max(S(90), areaH) + S(16);
        drawTextMid(dl, fonts.inter600, ds::bodySm, pmin.x + pad, ly + S(10), colour::secondary, "Contact (optional)");
        ly += S(28);
        textField("##contact", ImVec2(pmin.x + pad, ly), leftW, s.contact, sizeof s.contact, s.problem.empty(), false, "An email or Discord name, if you want a reply");

        // Right: the files, the zip to look at, and the privacy sentence.
        drawTextMid(dl, fonts.inter600, ds::bodySm, rx, ry + S(10), colour::secondary, "Files that will be sent (one zip)");
        ry += S(32);
        // How many file names fit: what is below the list (Open the zip, the two sentences, the tester id, a problem) has its height, the
        // rest of the card is the list's. Never fewer than 2 rows (one name and the "and N more" line), never more than 9.
        const std::string testerLine = d1l::testerIdLine(s.meta.tester);
        float belowH = S(12) + S(ds::compact) + S(16) + paragraphHeight(fonts.inter400, ds::caption, kIncluded, rw, 1.45f) + S(8) +
                       paragraphHeight(fonts.inter400, ds::caption, kPrivacy, rw, 1.45f);
        if (!testerLine.empty()) belowH += S(8) + paragraphHeight(fonts.inter400, ds::caption, testerLine.c_str(), rw, 1.45f);
        if (!s.problem.empty()) belowH += S(10) + paragraphHeight(fonts.inter500, ds::bodySm, s.problem.c_str(), rw, 1.45f);
        const float room = pmax.y - pad - ry - belowH - (s.gathering ? S(20) : 0.0f);
        const size_t kShown = static_cast<size_t>(std::clamp(room / S(20), 2.0f, 9.0f));
        if (s.gathering) {  // the worker is still reading the logs: the window keeps drawing, Send waits
            drawSpinner(dl, ImVec2(rx + S(10), ry + S(9)), S(8), colour::gold, S(1.8f));
            drawTextMid(dl, fonts.inter400, ds::caption, rx + S(28), ry + S(9), colour::muted, "Gathering the files...");
            ry += S(20);
        }
        for (size_t i = 0; i < s.files.size() && i < kShown; ++i) {
            const bool last = i + 1 == kShown && s.files.size() > kShown;
            if (last) {
                drawTextMid(dl, fonts.inter400, ds::caption, rx, ry + S(9), colour::muted, ("and " + std::to_string(s.files.size() - i) + " more files").c_str());
            } else {
                const std::string sz = sizeText(s.files[i].second);
                const float szw = textWidth(fonts.inter400, ds::caption, sz.c_str());
                const std::string name = clipText(fonts.inter400, ds::caption, s.files[i].first.c_str(), rw - szw - S(16));
                drawTextMid(dl, fonts.inter400, ds::caption, rx, ry + S(9), colour::text, name.c_str());
                drawTextMidRight(dl, fonts.inter400, ds::caption, rx + rw, ry + S(9), colour::muted, sz.c_str());
            }
            ry += S(20);
        }
        ry += S(12);
        const float ow = std::max(S(150), buttonWidth("Open the zip", S(ds::compact)));
        if (button("##openzip", ImVec2(rx, ry), ImVec2(ow, S(ds::compact)), "Open the zip", ButtonKind::Outline, s.problem.empty() && !s.gathering).pressed) showZip();
        ry += S(ds::compact) + S(16);
        ry += drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(rx, ry), colour::muted, kIncluded, rw, Align::Left, 1.45f) + S(8);
        ry += drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(rx, ry), colour::muted, kPrivacy, rw, Align::Left, 1.45f);
        if (const std::string line = d1l::testerIdLine(s.meta.tester); !line.empty()) {  // what goes out with the report: shown, not hidden
            ry += S(8);
            ry += drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(rx, ry), colour::muted, line.c_str(), rw, Align::Left, 1.45f);
        }
        if (!s.problem.empty()) {
            drawParagraph(dl, fonts.inter500, ds::bodySm, ImVec2(rx, ry + S(10)), colour::warnText, s.problem.c_str(), rw, Align::Left, 1.45f);
        }
    } else {
        const float cx = (pmin.x + pmax.x) * 0.5f, wrap = std::min(S(640), pmax.x - pmin.x - 2 * pad);
        float cy = pmin.y + (pmax.y - pmin.y) * 0.30f;
        if (s.phase == Phase::Sending) {
            drawSpinner(dl, ImVec2(cx, cy), S(18), colour::gold, S(2.6f));
            drawTextCentre(dl, fonts.sg700, ds::heading, ImVec2(cx, cy + S(56)), colour::text, "Sending the report...");
        } else if (s.phase == Phase::Sent) {
            drawBadge(dl, ImVec2(cx, cy), S(22), Badge::Ok);
            drawTextCentre(dl, fonts.sg700, ds::heading, ImVec2(cx, cy + S(56)), colour::text, "The report was sent.");
            if (s.reportId.empty()) {
                drawTextCentre(dl, fonts.inter400, ds::body, ImVec2(cx, cy + S(100)), colour::secondary, "Sent (no id returned).");
            } else {
                drawTextCentre(dl, fonts.inter400, ds::bodySm, ImVec2(cx, cy + S(92)), colour::muted, "Your report id");
                drawTextCentre(dl, fonts.sg700, 34, ImVec2(cx, cy + S(130)), colour::gold, s.reportId.c_str());
                if (button("##copyid", ImVec2(cx - S(80), cy + S(166)), ImVec2(S(160), S(ds::compact)), s.copied ? "Copied" : "Copy", ButtonKind::Outline, true,
                           s.copied ? Icon::Check : Icon::None).pressed) {
                    ImGui::SetClipboardText(s.reportId.c_str());
                    s.copied = true;
                }
                drawParagraph(dl, fonts.inter400, ds::caption, ImVec2(cx, cy + S(222)), colour::muted,
                              "Keep this id. Reports are kept for 90 days, then deleted; quote the id to have one deleted.", wrap, Align::Centre, 1.45f);
            }
        } else if (s.phase == Phase::Queued) {
            drawBadge(dl, ImVec2(cx, cy), S(22), Badge::Ok);
            drawTextCentre(dl, fonts.sg700, ds::heading, ImVec2(cx, cy + S(56)), colour::text, "The report is saved.");
            drawParagraph(dl, fonts.inter400, ds::body, ImVec2(cx, cy + S(86)), colour::secondary,
                          "Destiny tries to send it again the next time it starts (3 tries in all, counting this one), and then deletes it. Nothing is sent before that.", wrap,
                          Align::Centre, 1.5f);
        } else {  // Failed
            drawBadge(dl, ImVec2(cx, cy), S(22), Badge::Warn);
            drawTextCentre(dl, fonts.sg700, ds::heading, ImVec2(cx, cy + S(56)), colour::text, "The report was not sent.");
            drawParagraph(dl, fonts.inter400, ds::body, ImVec2(cx, cy + S(86)), colour::secondary, s.message.c_str(), wrap, Align::Centre, 1.5f);
        }
    }

    // The bar.
    // Buttons are placed from the right edge, each as wide as its label needs.
    float edge = right;
    const auto place = [&](const char* id, const char* label, ButtonKind kind, bool enabled = true) {
        const float w = std::max(bw, buttonWidth(label, barH));
        edge -= w;
        const bool pressed = button(id, ImVec2(edge, barY), ImVec2(w, barH), label, kind, enabled).pressed;
        edge -= gap;
        return pressed;
    };
    if (s.phase == Phase::Form) {
        if (place("##send", "Send", ButtonKind::Primary, s.problem.empty() && !s.gathering)) beginSend();
        if (place("##cancel", "Cancel", ButtonKind::Outline)) closeIt = true;
    } else if (s.phase == Phase::Sending) {
        place("##sending", "Sending", ButtonKind::Primary, false);
    } else if (s.phase == Phase::Failed) {
        if (s.retryable && !s.savedForLater && place("##again", "Try again", ButtonKind::Primary)) beginSend();
        if (s.retryable && !s.savedForLater && place("##later", "Send later", ButtonKind::Outline)) {
            if (!savePending(s.metaJson, s.zipBytes, 1).empty()) s.phase = Phase::Queued;
            else modalShow("Send report", "The report could not be saved for later.", {{"OK", 1, true}}, ModalKind::Problem);
        }
        if (place("##close", "Close", ButtonKind::Outline)) closeIt = true;
    } else {
        if (place("##done", "Close", ButtonKind::Primary)) closeIt = true;
    }

    if (ImGui::IsKeyPressed(ImGuiKey_Escape, false) && !io.WantTextInput && !sending && !modalOpen()) closeIt = true;
    if (closeIt && !sending) s.open = false;
    return sending || s.gathering || io.WantTextInput;
}

void preview(bool crash, int stage) {
    s = State{};
    s.open = true;
    s.kind = crash ? "crash" : "bug";
    s.phase = stage == 1 ? Phase::Sent : Phase::Form;
    s.reportId = "SAMPLE-0001";
    s.files = {{"report.txt", 3100},      {"setup-checks.txt", 1400},   {"launcher-log.txt", 52000}, {"run-1/boot.log", 210000},
               {"run-1/relay.log", 8100}, {"run-1/relay.err.log", 700}, {"run-1/emulator.log", 480000}, {"run-1/d1_crash.txt", 9000},
               {"run-1/events.txt", 15000}, {"run-1/servers.log", 41000}, {"run-0/boot.log", 120000}};
    if (stage == 2) s.problem = "The files could not be gathered (sample text).";
}

}  // namespace d1_upload
