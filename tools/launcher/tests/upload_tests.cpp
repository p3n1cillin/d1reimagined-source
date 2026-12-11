// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for "Send report" (d1l/upload.h): the multipart body byte for byte, the meta JSON, the 25 MB trimming, the send
// outcomes and the pending queue's retry and drop rules. Synthetic text only. Run: build.ps1 -Test.
#include <cstdint>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <iterator>
#include <string>

#include "d1l/json.h"
#include "d1l/tester_id.h"
#include "d1l/upload.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)
bool has(const std::string& s, const char* part) { return s.find(part) != std::string::npos; }
}  // namespace

int main() {
    using namespace d1l;

    // --- multipart: boundary and part headers, byte for byte.
    {
        std::array<std::uint8_t, 16> rnd{};
        for (std::size_t i = 0; i < rnd.size(); ++i) rnd[i] = static_cast<std::uint8_t>(i * 17);
        EXPECT(boundaryFromBytes(rnd) == "d1report00112233445566778899aabbccddeeff");
        EXPECT(multipartContentType("BND") == "multipart/form-data; boundary=BND");
        const std::string body = buildReportRequest("BND", "{\"a\":1}", "r.zip", std::string("PK\r\n\0z", 6));
        const std::string expected = std::string("--BND\r\n"
                                                 "Content-Disposition: form-data; name=\"meta\"\r\n"
                                                 "Content-Type: application/json\r\n"
                                                 "\r\n"
                                                 "{\"a\":1}\r\n"
                                                 "--BND\r\n"
                                                 "Content-Disposition: form-data; name=\"file\"; filename=\"r.zip\"\r\n"
                                                 "Content-Type: application/zip\r\n"
                                                 "\r\n") +
                                     std::string("PK\r\n\0z", 6) + "\r\n--BND--\r\n";
        EXPECT(body == expected);
        EXPECT(buildMultipart("B", {}) == "--B--\r\n");
        // a quote or a line break in a filename cannot end the header early
        const std::string odd = buildMultipart("B", {{"file", "a\"b\r\nc.zip", "application/zip", ""}});
        EXPECT(has(odd, "filename=\"a%22b%0D%0Ac.zip\"") && !has(odd, "a\"b"));
    }

    // --- meta JSON: key order, escaping, null fields, truncation.
    {
        ReportMeta m;
        m.kind = "bug";
        m.launcherVersion = "0.1.0";
        m.release = "0.1.4";
        m.emulatorRev = "abc123";
        m.os = "Windows 11";
        m.cpu = "CPU";
        m.gpu = "GPU";
        m.ramGb = 16;
        m.occurredAt = "2026-12-07T10:20:30Z";
        m.installId = "00000000-0000-4000-8000-000000000000";
        m.description = "x";
        const std::string j = buildMetaJson(m);
        EXPECT(j == "{\"schema\":1,\"kind\":\"bug\",\"launcher_version\":\"0.1.0\",\"release\":\"0.1.4\",\"emulator_rev\":\"abc123\","
                    "\"os\":\"Windows 11\",\"cpu\":\"CPU\",\"gpu\":\"GPU\",\"ram_gb\":16,\"activity\":null,"
                    "\"occurred_at\":\"2026-12-07T10:20:30Z\",\"install_id\":\"00000000-0000-4000-8000-000000000000\","
                    "\"description\":\"x\",\"contact\":null,\"relay_session\":null}");
        // the GPU is the emulator log's GPU_Model line (synthetic text here)
        EXPECT(gpuFromEmulatorLog("[Render.Vulkan] <Info> (x:Main) vk_instance.cpp:1 f: GPU_Model: Test Card 9000 XT\r\nnext line\n") == "Test Card 9000 XT");
        EXPECT(gpuFromEmulatorLog("a\nGPU_Model:   Spaced Card  \n") == "Spaced Card");
        EXPECT(gpuFromEmulatorLog("GPU_Model: First\nGPU_Model: Second\n") == "First");
        EXPECT(gpuFromEmulatorLog("GPU_Model: Last, no newline") == "Last, no newline");
        EXPECT(gpuFromEmulatorLog("no such line\nGPU_Model:\n").empty() && gpuFromEmulatorLog("").empty());
        // it parses back, with the optional fields set
        m.activity = "orbit";
        m.contact = "me@example.invalid";
        m.relaySession = "s1";
        Json parsed;
        std::string err;
        EXPECT(Json::parse(buildMetaJson(m), parsed, err));
        EXPECT(parsed.find("activity") && parsed.find("activity")->asString() == "orbit");
        EXPECT(parsed.find("contact") && parsed.find("contact")->asString() == "me@example.invalid");
        EXPECT(parsed.find("relay_session") && parsed.find("relay_session")->asString() == "s1");
        // escaping: quote, backslash, newline, tab, a control byte; UTF-8 stays
        m.description = "q\" b\\ n\n t\t c\x01 \xC3\xA9";
        const std::string e = buildMetaJson(m);
        EXPECT(has(e, "\"description\":\"q\\\" b\\\\ n\\n t\\t c\\u0001 \xC3\xA9\""));
        Json back;
        EXPECT(Json::parse(e, back, err) && back.find("description")->asString() == m.description);
        // an unknown kind is sent as "bug"; crash and log are kept
        m.kind = "weird";
        EXPECT(has(buildMetaJson(m), "\"kind\":\"bug\""));
        m.kind = "crash";
        EXPECT(has(buildMetaJson(m), "\"kind\":\"crash\""));
        m.kind = "log";
        EXPECT(has(buildMetaJson(m), "\"kind\":\"log\""));
        // 4000 characters: kept as they are; longer cut at 4000 characters, not bytes, and not inside a character
        m.description = std::string(4000, 'a');
        Json p4000;
        EXPECT(Json::parse(buildMetaJson(m), p4000, err) && p4000.find("description")->asString().size() == 4000);
        m.description = std::string(4001, 'a');
        Json p4001;
        EXPECT(Json::parse(buildMetaJson(m), p4001, err) && p4001.find("description")->asString() == std::string(4000, 'a'));
        std::string twoByte;
        for (int i = 0; i < 4005; ++i) twoByte += "\xC3\xA9";  // 4005 characters, 8010 bytes
        m.description = twoByte;
        Json pu;
        EXPECT(Json::parse(buildMetaJson(m), pu, err) && pu.find("description")->asString().size() == 8000);
        EXPECT(truncateChars("ab\xC3\xA9" "cd", 3) == "ab\xC3\xA9");
        EXPECT(truncateChars("abc", 10) == "abc" && truncateChars("", 3).empty() && truncateChars("abc", 0).empty());
    }

    // --- ids, time, release facts.
    {
        std::array<std::uint8_t, 16> ones{};
        ones.fill(0xFF);
        const std::string id = uuid4FromBytes(ones);
        EXPECT(id == "ffffffff-ffff-4fff-bfff-ffffffffffff" && isUuid4(id));
        std::array<std::uint8_t, 16> zero{};
        EXPECT(uuid4FromBytes(zero) == "00000000-0000-4000-8000-000000000000");
        EXPECT(!isUuid4("") && !isUuid4("00000000-0000-1000-8000-000000000000") && !isUuid4("00000000-0000-4000-c000-000000000000") &&
               !isUuid4("0000000000004000800000000000000000000") && !isUuid4("FFFFFFFF-FFFF-4FFF-BFFF-FFFFFFFFFFFF"));
        EXPECT(formatIsoUtc(2026, 1, 2, 3, 4, 5) == "2026-01-02T03:04:05Z");
        const ReleaseFacts f = parseReleaseText("Project Tiger tester release 0.1.4\r\n\r\nSource commit (x): aaa\r\n"
                                                "Emulator commit (project-tiger-shadps4, branch d1): bbb222\r\nBuild date\n");
        EXPECT(f.version == "0.1.4" && f.emulatorRev == "bbb222");
        const ReleaseFacts none = parseReleaseText("nothing here\n");
        EXPECT(none.version.empty() && none.emulatorRev.empty());
    }

    // --- trimming over the limit.
    {
        // random printable text: deflate cannot shrink it, so sizes stay close to the byte counts below
        const auto file = [](const char* name, std::size_t n) {
            std::string t;
            std::uint32_t x = 88172645u + static_cast<std::uint32_t>(n);
            while (t.size() < n) {
                x ^= x << 13; x ^= x >> 17; x ^= x << 5;
                t.push_back(static_cast<char>(33 + x % 90));
            }
            return ReportFile{name, t};
        };
        std::vector<ReportFile> files = {{"report.txt", "report\n"}, file("run/a.log", 1000), file("run/b.err", 5000), file("launcher/c.log", 3000)};
        EXPECT(zipSize(files) == makeZip(files).size());
        EXPECT(zipSize({}) == 22 && zipSize({{"", "zzz"}}) == 22);  // an empty name is not written
        // under the limit: untouched
        const TrimResult same = trimReportFiles(files, zipSize(files));
        EXPECT(same.fits && same.dropped.empty() && same.files.size() == 4 && same.files[0].bytes == "report\n");
        // a limit that needs the largest file gone: b.err goes first, report.txt keeps its text and gains the note
        const std::size_t limit = zipSize(files) - 4000;
        const TrimResult t = trimReportFiles(files, limit);
        EXPECT(t.fits && t.dropped.size() == 1 && t.dropped[0] == "run/b.err");
        EXPECT(t.files.size() == 3 && t.files[0].name == "report.txt" && zipSize(t.files) <= limit);
        EXPECT(has(t.files[0].bytes, "report\n") && has(t.files[0].bytes, "Left out") && has(t.files[0].bytes, "run/b.err"));
        EXPECT(makeZip(t.files).size() <= limit);
        // a harder limit drops the next largest too, in order
        const TrimResult t2 = trimReportFiles(files, 1000);
        EXPECT(t2.dropped.size() == 3 && t2.dropped[0] == "run/b.err" && t2.dropped[1] == "launcher/c.log" && t2.dropped[2] == "run/a.log");
        EXPECT(t2.files.size() == 1 && t2.files[0].name == "report.txt" && has(t2.files[0].bytes, "launcher/c.log") && has(t2.files[0].bytes, "run/a.log"));
        // report.txt not first: it is still kept
        std::vector<ReportFile> later = {file("run/a.log", 9000), {"report.txt", "r\n"}};
        const TrimResult t3 = trimReportFiles(later, 500);
        EXPECT(t3.dropped.size() == 1 && t3.files.size() == 1 && has(t3.files[0].bytes, "run/a.log"));
        // report.txt alone too large: nothing more to drop
        const TrimResult t4 = trimReportFiles({{"report.txt", std::string(2000, 'r')}}, 100);
        EXPECT(!t4.fits && t4.files.size() == 1 && t4.dropped.empty());
        // the real limit: 26 MB of logs against the 25 MB request
        std::vector<ReportFile> big = {{"report.txt", "r\n"}, file("run/a.log", 13u << 20), file("run/b.log", 13u << 20)};
        const TrimResult tb = trimReportFiles(big, kReportMaxBytes - kMetaReserve);
        EXPECT(tb.fits && tb.dropped.size() == 1 && zipSize(tb.files) <= kReportMaxBytes - kMetaReserve && has(tb.files[0].bytes, "under 25 MB"));
    }

    // --- outcomes of a send.
    {
        EXPECT(outcomeFromStatus(201) == SendOutcome::Created && outcomeFromStatus(400) == SendOutcome::BadRequest);
        EXPECT(outcomeFromStatus(413) == SendOutcome::TooLarge && outcomeFromStatus(429) == SendOutcome::RateLimited);
        EXPECT(outcomeFromStatus(503) == SendOutcome::Unavailable && outcomeFromStatus(502) == SendOutcome::Unavailable);
        EXPECT(outcomeFromStatus(0) == SendOutcome::NetworkError && outcomeFromStatus(200) == SendOutcome::Other && outcomeFromStatus(404) == SendOutcome::Other);
        EXPECT(outcomeRetryable(SendOutcome::NetworkError) && outcomeRetryable(SendOutcome::Unavailable) && outcomeRetryable(SendOutcome::RateLimited));
        EXPECT(!outcomeRetryable(SendOutcome::BadRequest) && !outcomeRetryable(SendOutcome::TooLarge) && !outcomeRetryable(SendOutcome::Other) &&
               !outcomeRetryable(SendOutcome::Created));
        EXPECT(has(outcomeText(SendOutcome::BadRequest, "description missing"), "description missing"));
        EXPECT(has(outcomeText(SendOutcome::RateLimited, ""), "later"));
        EXPECT(parseReportId("{\"id\":\"R-ab12cd34\"}") == "R-ab12cd34");
        // any non-empty id is shown (sanitised); none is "" (the caller says "sent (no id returned)"), never an error
        EXPECT(parseReportId("{\"id\":\"x\"}") == "x" && parseReportId("{\"id\":\"R-a b\"}") == "R-ab");
        EXPECT(parseReportId("not json").empty() && parseReportId("{}").empty() && parseReportId("{\"id\":5}").empty() && parseReportId("").empty());
        EXPECT(parseReportId("{\"id\":\"a\\nb\\u0001c\"}") == "abc");
        EXPECT(parseReportId("{\"id\":\"" + std::string(100, 'z') + "\"}") == std::string(64, 'z'));
        EXPECT(outcomeFromStatus(301) == SendOutcome::Other && outcomeFromStatus(302) == SendOutcome::Other && !outcomeRetryable(SendOutcome::Other));
    }

    // --- the tester id: the check, the line the report shows, and the last "tester" key of the meta (omitted, never null or empty).
    {
        EXPECT(testerIdOk("t0abc1234") && testerIdOk("tzzzzzzzz") && testerIdOk("t00000000"));
        for (const char* bad : {"", "t", "t0abc123", "t0abc12345", "T0abc1234", "t0ABC1234", "x0abc1234", "t0abc 234", "t0abc-234", "t0abc123\n", " t0abc1234",
                                "t0abc1234 ", "d1t_secretkey", "t0abc12\xC3\xA9"})
            EXPECT(!testerIdOk(bad));
        EXPECT(!testerIdOk(std::string("t0abc12\0" "4", 9)));
        EXPECT(testerIdLine("t0abc1234") == "tester id: t0abc1234");
        EXPECT(testerIdLine("").empty() && testerIdLine("T0abc1234").empty());

        ReportMeta m;
        m.release = "0.1.7";
        const std::string without = buildMetaJson(m);
        EXPECT(without.find("tester") == std::string::npos);
        EXPECT(without.size() > 22 && without.substr(without.size() - 22) == ",\"relay_session\":null}");
        m.tester = "t0abc1234";
        const std::string with = buildMetaJson(m);
        EXPECT(with == without.substr(0, without.size() - 1) + ",\"tester\":\"t0abc1234\"}");  // the last key, after relay_session
        Json parsed;
        std::string err;
        EXPECT(Json::parse(with, parsed, err) && parsed.find("tester") && parsed.find("tester")->asString() == "t0abc1234");
        // an invalid value is left out: the site would refuse the whole report
        for (const char* bad : {"", "T0ABC1234", "t0abc12", "d1t_secretkey", "t0abc1234\n"}) {
            m.tester = bad;
            EXPECT(buildMetaJson(m) == without);
        }
        // redaction keeps a valid id as it is
        m.tester = "t0abc1234";
        EXPECT(redactMeta(m, Redaction::forProfile("C:\\Us" "ers\\Jane Doe")).tester == "t0abc1234");
    }

    // --- the meta is redacted: the typed text and every free-text field, like the logs.
    {
        const std::string home = "C:\\Us" "ers\\Jane Doe";
        const Redaction hide = Redaction::forProfile(home);
        ReportMeta m;
        m.launcherVersion = "0.1.0";
        m.release = "r " + home + "\\x";
        m.emulatorRev = "abc";
        m.os = "Windows";
        m.cpu = "CPU";
        m.gpu = "GPU";
        m.description = "crashed in " + home + "\\Desktop\\a.txt";
        m.contact = home + "\\mail";
        m.relaySession = home + "\\s";
        m.activity = "orbit";
        const ReportMeta r = redactMeta(m, hide);
        EXPECT(r.description == "crashed in %USERPROFILE%\\Desktop\\a.txt");
        EXPECT(r.contact && *r.contact == "%USERPROFILE%\\mail");
        EXPECT(r.relaySession && *r.relaySession == "%USERPROFILE%\\s");
        EXPECT(r.release == "r %USERPROFILE%\\x" && r.launcherVersion == "0.1.0");
        const std::string j = buildMetaJson(r);
        EXPECT(!has(j, "Jane") && has(j, "%USERPROFILE%") && has(j, "\"activity\":\"orbit\""));
        const ReportMeta none = redactMeta(ReportMeta{}, hide);
        EXPECT(!none.contact && !none.relaySession && !none.activity);
    }

    // --- the pending queue: at most 3 attempts, 400/413 never retried, a drop is reported once.
    {
        PendingStep s = pendingAfterAttempt(0, SendOutcome::NetworkError);
        EXPECT(s.action == PendingAction::Keep && s.attempts == 1);
        s = pendingAfterAttempt(s.attempts, SendOutcome::Unavailable);
        EXPECT(s.action == PendingAction::Keep && s.attempts == 2);
        s = pendingAfterAttempt(s.attempts, SendOutcome::RateLimited);
        EXPECT(s.action == PendingAction::DropGaveUp && s.attempts == 3);
        // the cap is 3 attempts in all: a report saved after the failed first Send has attempts=1, so two retries remain
        s = pendingAfterAttempt(1, SendOutcome::NetworkError);
        EXPECT(s.action == PendingAction::Keep && s.attempts == 2);
        s = pendingAfterAttempt(s.attempts, SendOutcome::Unavailable);
        EXPECT(s.action == PendingAction::DropGaveUp && s.attempts == 3);
        EXPECT(pendingAfterAttempt(1, SendOutcome::Created).action == PendingAction::Sent);
        EXPECT(pendingAfterAttempt(2, SendOutcome::Created).action == PendingAction::Sent);  // a success on the last try is a success
        EXPECT(pendingAfterAttempt(0, SendOutcome::BadRequest).action == PendingAction::DropRejected);
        EXPECT(pendingAfterAttempt(0, SendOutcome::TooLarge).action == PendingAction::DropRejected);
        EXPECT(pendingAfterAttempt(0, SendOutcome::Other).action == PendingAction::DropRejected);
        EXPECT(pendingAfterAttempt(-5, SendOutcome::NetworkError).attempts == 1);
        // queue first: an entry written with attempts 0 that then fails once is kept at 1, the same count as a report saved after a failed Send
        EXPECT(pendingAfterAttempt(0, SendOutcome::NetworkError).action == PendingAction::Keep && pendingAfterAttempt(0, SendOutcome::NetworkError).attempts == 1);
        EXPECT(pendingAfterAttempt(0, SendOutcome::Created).action == PendingAction::Sent);
        EXPECT(writePendingState(2) == "attempts=2\n" && parsePendingState("attempts=2\n") == 2 && parsePendingState("") == 0 &&
               parsePendingState("attempts=x") == 0 && writePendingState(-1) == "attempts=0\n");
        EXPECT(isPendingStem("0123456789abcdef0123456789abcdef") && !isPendingStem("0123456789ABCDEF0123456789ABCDEF") && !isPendingStem("../x") &&
               !isPendingStem("") && !isPendingStem("0123456789abcdef0123456789abcde"));
        EXPECT(droppedNotice(0, 0).empty());
        EXPECT(has(droppedNotice(0, 1), "1 saved report could not be sent after 3 tries"));
        EXPECT(has(droppedNotice(2, 2), "2 saved reports could not be sent") && has(droppedNotice(2, 2), "were not accepted"));
    }

    // --- automatic crash/run report setting and description.
    {
        EXPECT(std::string(kKnobAutoReports) == "D1_LAUNCHER_AUTO_REPORTS");
        EXPECT(autoReportsEnabled({}));
        EXPECT(autoReportsEnabled({{kKnobAutoReports, ""}}));
        EXPECT(autoReportsEnabled({{kKnobAutoReports, "1"}}));
        EXPECT(!autoReportsEnabled({{kKnobAutoReports, "0"}}));
        EXPECT(!autoReportsEnabled({{kKnobAutoReports, "false"}}));
        EXPECT(!autoReportsEnabled({{kKnobAutoReports, " OFF "}}));
        EXPECT(!autoReportsEnabled({{kKnobAutoReports, "1"}}, "0"));
        EXPECT(autoReportsEnabled({{kKnobAutoReports, "0"}}, "1"));
        EXPECT(autoReportDescription("run ended", "orbit", "the game closed") == "[auto] run ended (orbit): the game closed");
        EXPECT(autoReportDescription("", "", "") == "[auto] session ended");
        // A queued report and the tester terms: not accepted, an automatic report or one holding a play trace may not be sent (and is what Decline deletes).
        {
            ReportMeta am, mm;
            am.description = autoReportDescription("crash", "orbit", "");
            mm.description = "my bug, by hand";
            const std::string autoMeta = buildMetaJson(am), manualMeta = buildMetaJson(mm);
            EXPECT(isAutoReportMeta(autoMeta) && !isAutoReportMeta(manualMeta) && !isAutoReportMeta("") && !isAutoReportMeta("not json"));
            const std::string withTrace = std::string("PK\x03\x04" "..run/playtrace.txt..PK"), without = std::string("PK\x03\x04" "..report.txt..PK");
            EXPECT(zipHoldsPlaytrace(withTrace) && !zipHoldsPlaytrace(without) && !zipHoldsPlaytrace(""));
            EXPECT(pendingMaySend(autoMeta, without, true) && pendingMaySend(autoMeta, withTrace, true) && pendingMaySend(manualMeta, withTrace, true));  // in force: all
            EXPECT(!pendingMaySend(autoMeta, without, false) && !pendingMaySend(autoMeta, withTrace, false));  // automatic: never without the terms
            EXPECT(!pendingMaySend(autoMeta, without, true, false) && !pendingMaySend(autoMeta, withTrace, true, false));  // switch off: automatic stays queued
            EXPECT(pendingMaySend(manualMeta, without, true, false) && pendingMaySend(manualMeta, withTrace, true, false));  // a manual one still goes
            EXPECT(pendingMaySend(autoMeta, without, true, true));
            EXPECT(!pendingMaySend(manualMeta, withTrace, false));                                              // a trace: never without the terms
            EXPECT(pendingMaySend(manualMeta, without, false));                                                 // by hand, no trace: still sent
        }
        EXPECT(autoReportDescription("crash", "mission1", std::string(5000, 'x')).size() == kDescriptionMax);
    }

    // --- upload_uid: optional, a UUIDv4, after "tester", left out when empty or malformed, kept as is by a queued meta.
    {
        ReportMeta m;
        m.release = "0.1.7";
        const std::string without = buildMetaJson(m);
        EXPECT(!has(without, "upload_uid"));
        m.uploadUid = "3f2b8c1e-9a4d-4e6f-8b7a-0123456789ab";
        EXPECT(isUuid4(m.uploadUid));
        const std::string with = buildMetaJson(m);
        EXPECT(with == without.substr(0, without.size() - 1) + ",\"upload_uid\":\"3f2b8c1e-9a4d-4e6f-8b7a-0123456789ab\"}");
        m.tester = "t0abc1234";
        const std::string both = buildMetaJson(m);
        EXPECT(has(both, ",\"tester\":\"t0abc1234\",\"upload_uid\":\"3f2b8c1e-"));
        Json parsed;
        std::string err;
        EXPECT(Json::parse(both, parsed, err) && parsed.find("upload_uid") && parsed.find("upload_uid")->asString() == m.uploadUid);
        for (const char* bad : {"", "3F2B8C1E-9A4D-4E6F-8B7A-0123456789AB", "3f2b8c1e-9a4d-1e6f-8b7a-0123456789ab", "3f2b8c1e-9a4d-4e6f-cb7a-0123456789ab",
                                "3f2b8c1e9a4d4e6f8b7a0123456789ab", "x"}) {
            m.uploadUid = bad;
            EXPECT(!has(buildMetaJson(m), "upload_uid"));
        }
        // a uid made by uuid4FromBytes always passes the Worker's pattern
        std::array<std::uint8_t, 16> rnd{};
        for (int i = 0; i < 64; ++i) {
            for (std::size_t k = 0; k < rnd.size(); ++k) rnd[k] = static_cast<std::uint8_t>(i * 37 + k * 11 + (i >> 2));
            EXPECT(isUuid4(uuid4FromBytes(rnd)));
        }
        EXPECT(kSendUploadUid);
    }

    // --- the pending entry on disk: whole files, .json last, the meta (with its upload_uid) kept byte for byte, removed once stored.
    {
        namespace fs = std::filesystem;
        const fs::path dir = fs::temp_directory_path() / "d1l-pending-entry-test";
        std::error_code ec;
        fs::remove_all(dir, ec);
        const std::string stem(32, 'a');
        ReportMeta m;
        m.uploadUid = "3f2b8c1e-9a4d-4e6f-8b7a-0123456789ab";
        const std::string meta = buildMetaJson(m);
        const auto read = [](const fs::path& p) {
            std::ifstream f(p, std::ios::binary);
            return std::string(std::istreambuf_iterator<char>(f), {});
        };
        // bad inputs write nothing
        EXPECT(savePendingEntry(dir, "not-a-stem", meta, "zip", 0).empty() && savePendingEntry(dir, stem, "", "zip", 0).empty() && savePendingEntry(dir, stem, meta, "", 0).empty());
        EXPECT(!fs::exists(dir / (stem + ".json")));
        const fs::path base = savePendingEntry(dir, stem, meta, std::string("PK\0zip", 6), 0);
        EXPECT(base == dir / stem);
        EXPECT(read(dir / (stem + ".json")) == meta && has(read(dir / (stem + ".json")), "3f2b8c1e-9a4d-4e6f-8b7a-0123456789ab"));
        EXPECT(read(dir / (stem + ".zip")) == std::string("PK\0zip", 6) && parsePendingState(read(dir / (stem + ".state"))) == 0);
        EXPECT(!fs::exists(dir / (stem + ".json.tmp")) && !fs::exists(dir / (stem + ".zip.tmp")) && !fs::exists(dir / (stem + ".state.tmp")));
        // a crash between files: zip and state without the .json is not an entry (the queue lists .json files only)
        const std::string half(32, 'b');
        std::ofstream(dir / (half + ".zip"), std::ios::binary) << "x";
        std::ofstream(dir / (half + ".state"), std::ios::binary) << writePendingState(0);
        EXPECT(!fs::exists(dir / (half + ".json")));
        removePendingEntry(dir / half);
        removePendingEntry(base);  // stored (201): the entry goes
        EXPECT(!fs::exists(dir / (stem + ".json")) && !fs::exists(dir / (stem + ".zip")) && !fs::exists(dir / (stem + ".state")) && !fs::exists(dir / (half + ".zip")));
        fs::remove_all(dir, ec);
    }

    if (failures) {
        std::fprintf(stderr, "%d failure(s)\n", failures);
        return 1;
    }
    std::puts("upload_tests: all passed");
    return 0;
}
