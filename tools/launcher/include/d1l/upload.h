// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - "Send report": the pure parts of sending a bug or crash report to the project's own endpoint
// (POST https://d1reimagined.com/api/reports, multipart/form-data): the meta JSON, the multipart body, the size trimming of the
// zip, the outcome of a send and the rules of the pending queue (reports kept for "Send later"). Portable (std only, no Windows
// calls), unit tested. The WinHTTP call, the Windows facts and the dialog are src/report_upload.cpp.
#pragma once

#include <array>
#include <cstdint>
#include <filesystem>
#include <map>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

#include "d1l/report.h"

namespace d1l {

constexpr const char* kReportEndpoint = "https://d1reimagined.com/api/reports";
constexpr std::size_t kReportMaxBytes = 25u * 1024u * 1024u;  // the whole request
constexpr std::size_t kMetaReserve = 64u * 1024u;             // room kept in kReportMaxBytes for the meta part and the part headers
constexpr std::size_t kDescriptionMax = 4000;                 // characters (code points)
constexpr int kPendingMaxAttempts = 3;
constexpr const char* kKnobAutoReports = "D1_LAUNCHER_AUTO_REPORTS";
constexpr int kAutoPendingCap = 5;
// Whether the meta carries "upload_uid" (the Worker's de-duplication key; website PR #7). Set false to omit it everywhere until the Worker
// accepts it. The uid is also left out of the meta when ReportMeta::uploadUid is empty or not a UUIDv4.
constexpr bool kSendUploadUid = true;

// Whether automatic crash and run reporting is turned on (default true in tester mode; "0", "false", or "off" turns it off).
bool autoReportsEnabled(const std::map<std::string, std::string>& knobs, std::string_view envOverride = {});
std::string autoReportDescription(std::string_view reason, std::string_view session, std::string_view outcome);
// The tester terms (d1l/terms.h) decide what a queued report may do. An automatic report is one whose meta description starts "[auto] "
// (autoReportDescription); a report holds a play trace when its zip has an entry named playtrace.txt.
bool isAutoReportMeta(std::string_view metaJson);
bool zipHoldsPlaytrace(std::string_view zipBytes);
// May a queued report be sent now? Always while the terms are in force; otherwise only one that is neither automatic nor holds a play trace.
// The same test says what Decline / Withdraw deletes from the queue: every entry for which this is false.
// `autoReportsOn` is the Settings "Automatic reports" switch: off, a queued automatic report stays queued (sent when it is turned on again).
bool pendingMaySend(std::string_view metaJson, std::string_view zipBytes, bool termsInForce, bool autoReportsOn = true);

// --- the meta part -----------------------------------------------------------------------------------------------------------
struct ReportMeta {
    std::string kind = "bug";  // "crash" | "log" | "bug"
    std::string launcherVersion, release, emulatorRev, os, cpu, gpu;  // "" when unknown
    long long ramGb = 0;
    std::optional<std::string> activity;  // null when unknown
    std::string occurredAt;               // ISO-8601 UTC
    std::string installId;                // a random UUIDv4
    std::string description;              // truncated to kDescriptionMax characters when built
    std::optional<std::string> contact;   // null when the player gave none
    std::optional<std::string> relaySession;  // null (a hosted-server mode comes later)
    std::string tester;                       // the tester id (d1l/tester_id.h); sent as a key only when valid, else left out
    std::string uploadUid;                    // a UUIDv4 made once per report (when first queued) and kept for every retry; "" = left out
};
// `text` cut to `maxChars` code points, never inside a UTF-8 sequence.
std::string truncateChars(std::string_view text, std::size_t maxChars);
// The GPU the emulator rendered on: the text after "GPU_Model: " on the first such line of its log (shadPS4 logs it as "CollectDeviceParameters: GPU_Model: <name>"), trimmed. "" when the log has none.
std::string gpuFromEmulatorLog(std::string_view log);
// The meta JSON, compact, keys in the contract's order, "schema":1; "tester" (only when it is a valid id) and then "upload_uid" (only when kSendUploadUid and it is a UUIDv4) come last. An unknown kind is sent as "bug".
std::string buildMetaJson(const ReportMeta& meta);
// `meta` with every free-text field (version, release, emulator rev, os, cpu, gpu, activity, description, contact, relay session) passed
// through redactUserPaths, so what is sent hides user folders and the PC name as the dialog says.
ReportMeta redactMeta(ReportMeta meta, const Redaction& what);
// "YYYY-MM-DDTHH:MM:SSZ".
std::string formatIsoUtc(int year, int month, int day, int hour, int minute, int second);
// A UUIDv4 text (lowercase, 8-4-4-4-12) from 16 random bytes: sets the version and variant bits.
std::string uuid4FromBytes(const std::array<std::uint8_t, 16>& random);
bool isUuid4(std::string_view text);
// What RELEASE.txt says: "Project Tiger tester release 0.1.4" and "Emulator commit (...): <rev>". "" for what it does not say.
struct ReleaseFacts {
    std::string version, emulatorRev;
};
ReleaseFacts parseReleaseText(std::string_view releaseTxt);

// --- the multipart body ------------------------------------------------------------------------------------------------------
struct MultipartPart {
    std::string name;
    std::string filename;  // "" = no filename in the header
    std::string contentType;
    std::string body;
};
// A boundary from 16 random bytes ("d1report" + 32 hex digits).
std::string boundaryFromBytes(const std::array<std::uint8_t, 16>& random);
// "multipart/form-data; boundary=<boundary>".
std::string multipartContentType(std::string_view boundary);
// --B CRLF Content-Disposition: form-data; name="n"[; filename="f"] CRLF Content-Type: t CRLF CRLF body CRLF ... --B-- CRLF
std::string buildMultipart(std::string_view boundary, const std::vector<MultipartPart>& parts);
// The request for a report: the "meta" part (application/json) and the zip as one "file" part (application/zip).
std::string buildReportRequest(std::string_view boundary, const std::string& metaJson, const std::string& zipName, const std::string& zipBytes);

// --- the size limit ----------------------------------------------------------------------------------------------------------
// The size makeZip() gives for `files` (deflated members, stored when deflate does not make one smaller; see zipMemberSize).
std::size_t zipSize(const std::vector<ReportFile>& files);
struct TrimResult {
    std::vector<ReportFile> files;
    std::vector<std::string> dropped;  // names, in the order they were dropped
    bool fits = true;                  // false when report.txt alone is still too large
};
// Drops the largest files (never report.txt) until the zip is at most `maxZipBytes`; report.txt then says which were left out.
TrimResult trimReportFiles(std::vector<ReportFile> files, std::size_t maxZipBytes);

// --- what a send came to, and the pending queue ------------------------------------------------------------------------------
enum class SendOutcome { Created, BadRequest, TooLarge, RateLimited, Unavailable, NetworkError, Other };
// 0 = no response (a network failure). 201 created, 400, 413, 429, 503 and any other 5xx unavailable, else Other.
SendOutcome outcomeFromStatus(int httpStatus);
// A network failure, 503 and 429 are worth another try; 400, 413 and an unexpected answer are not.
bool outcomeRetryable(SendOutcome o);
// The line shown to the player. `serverError` is the "error" text of a 400 response ("" when none).
std::string outcomeText(SendOutcome o, std::string_view serverError);
// {"id":"..."} -> the id as shown to the player: printable ASCII only, at most 64 characters; "" when the answer has none. A 201 is
// a success whatever the body says (the server's format is "R-" + 8 characters, but nothing depends on it).
std::string parseReportId(std::string_view responseBody);

// What to do with a pending report after one more attempt (the attempt count is of attempts already made).
enum class PendingAction { Sent, Keep, DropRejected, DropGaveUp };
struct PendingStep {
    PendingAction action = PendingAction::Keep;
    int attempts = 0;  // after this attempt (to store when Keep)
};
PendingStep pendingAfterAttempt(int attemptsBefore, SendOutcome o);
// The small state file next to a pending report ("attempts=N").
std::string writePendingState(int attempts);
int parsePendingState(std::string_view text);  // 0 when it says nothing usable
// A pending report is <stem>.zip + <stem>.json (+ <stem>.state); a stem is 32 lowercase hex digits. True for such a stem.
bool isPendingStem(std::string_view stem);
// Writes a pending report <dir>/<stem>.{zip,state,json} (stem: 32 lowercase hex digits). The zip and the state go first and the .json last,
// through a temp file and a rename, so a .json is only ever whole: a crash between files leaves no entry that could be sent. Returns the
// entry's base path (dir/stem), or an empty path on any failure (nothing is left behind then).
std::filesystem::path savePendingEntry(const std::filesystem::path& dir, std::string_view stem, const std::string& metaJson, const std::string& zipBytes, int attempts);
// Deletes the three files of the entry at `base`.
void removePendingEntry(const std::filesystem::path& base);
// The one-time notice at the next start for reports that were dropped ("" when none).
std::string droppedNotice(int rejected, int gaveUp);

}  // namespace d1l
