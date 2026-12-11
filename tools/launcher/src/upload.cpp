// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - "Send report": meta JSON, multipart body, size trimming, send outcomes and the pending queue
// (d1l/upload.h). Portable and unit tested.
#include "d1l/upload.h"

#include <algorithm>
#include <cctype>
#include <cstdio>

#include "d1l/file_guard.h"
#include "d1l/json.h"
#include "d1l/tester_id.h"

namespace d1l {
namespace {

const char* const kHex = "0123456789abcdef";

std::string hexOf(const std::array<std::uint8_t, 16>& b) {
    std::string s;
    for (const std::uint8_t v : b) {
        s.push_back(kHex[v >> 4]);
        s.push_back(kHex[v & 15]);
    }
    return s;
}

Json maybe(const std::optional<std::string>& v) { return v ? Json::string(*v) : Json(); }

// A header parameter value: no quote, CR or LF can end it early.
std::string headerValue(std::string_view s) {
    std::string out;
    for (const char c : s) {
        if (c == '"') out += "%22";
        else if (c == '\r') out += "%0D";
        else if (c == '\n') out += "%0A";
        else out.push_back(c);
    }
    return out;
}

std::string_view trimView(std::string_view s) {
    while (!s.empty() && (s.front() == ' ' || s.front() == '\t')) s.remove_prefix(1);
    while (!s.empty() && (s.back() == ' ' || s.back() == '\t' || s.back() == '\r')) s.remove_suffix(1);
    return s;
}

std::string mb(std::size_t bytes) { return std::to_string(bytes / (1024 * 1024)); }

bool isDisabledValue(std::string_view v) {
    const std::string_view t = trimView(v);
    std::string lower;
    lower.reserve(t.size());
    for (const char c : t) lower.push_back(static_cast<char>(std::tolower(static_cast<unsigned char>(c))));
    return lower == "0" || lower == "false" || lower == "off";
}

}  // namespace

bool autoReportsEnabled(const std::map<std::string, std::string>& knobs, std::string_view envOverride) {
    if (!trimView(envOverride).empty()) return !isDisabledValue(envOverride);
    const auto it = knobs.find(kKnobAutoReports);
    if (it != knobs.end() && !trimView(it->second).empty()) return !isDisabledValue(it->second);
    return true;
}

bool isAutoReportMeta(std::string_view metaJson) {
    Json j;
    std::string err;
    if (!Json::parse(metaJson, j, err)) return false;
    const Json* d = j.find("description");
    return d && d->asString().rfind("[auto] ", 0) == 0;
}

bool zipHoldsPlaytrace(std::string_view zipBytes) { return zipBytes.find("playtrace.txt") != std::string_view::npos; }  // names are stored plain in a zip's headers

bool pendingMaySend(std::string_view metaJson, std::string_view zipBytes, bool termsInForce, bool autoReportsOn) {
    if (!autoReportsOn && isAutoReportMeta(metaJson)) return false;
    return termsInForce || !(isAutoReportMeta(metaJson) || zipHoldsPlaytrace(zipBytes));
}

std::string autoReportDescription(std::string_view reason, std::string_view session, std::string_view outcome) {
    std::string s = "[auto] ";
    s.append(reason.empty() ? "session ended" : reason);
    if (!session.empty()) {
        s += " (";
        s.append(session);
        s += ")";
    }
    if (!outcome.empty()) {
        s += ": ";
        s.append(outcome);
    }
    return truncateChars(s, kDescriptionMax);
}

std::string truncateChars(std::string_view text, std::size_t maxChars) {
    std::size_t chars = 0, i = 0;
    while (i < text.size()) {
        // A byte that is not a continuation byte starts a character.
        if ((static_cast<unsigned char>(text[i]) & 0xC0) != 0x80) {
            if (chars == maxChars) break;
            ++chars;
        }
        ++i;
    }
    return std::string(text.substr(0, i));
}

std::string gpuFromEmulatorLog(std::string_view log) {
    constexpr std::string_view key = "GPU_Model: ";
    const std::size_t at = log.find(key);
    if (at == std::string_view::npos) return {};
    std::string_view rest = log.substr(at + key.size());
    rest = rest.substr(0, rest.find_first_of("\r\n"));
    while (!rest.empty() && (rest.back() == ' ' || rest.back() == '\t')) rest.remove_suffix(1);
    while (!rest.empty() && (rest.front() == ' ' || rest.front() == '\t')) rest.remove_prefix(1);
    return truncateChars(rest, 200);
}

std::string buildMetaJson(const ReportMeta& m) {
    const bool kindOk = m.kind == "crash" || m.kind == "log" || m.kind == "bug";
    Json j = Json::object();
    j["schema"] = Json::number(1);
    j["kind"] = Json::string(kindOk ? m.kind : "bug");
    j["launcher_version"] = Json::string(m.launcherVersion);
    j["release"] = Json::string(m.release);
    j["emulator_rev"] = Json::string(m.emulatorRev);
    j["os"] = Json::string(m.os);
    j["cpu"] = Json::string(m.cpu);
    j["gpu"] = Json::string(m.gpu);
    j["ram_gb"] = Json::number(m.ramGb);
    j["activity"] = maybe(m.activity);
    j["occurred_at"] = Json::string(m.occurredAt);
    j["install_id"] = Json::string(m.installId);
    j["description"] = Json::string(truncateChars(m.description, kDescriptionMax));
    j["contact"] = maybe(m.contact);
    j["relay_session"] = maybe(m.relaySession);
    if (testerIdOk(m.tester)) j["tester"] = Json::string(m.tester);  // never null or empty: the site rejects the whole report
    if (kSendUploadUid && isUuid4(m.uploadUid)) j["upload_uid"] = Json::string(m.uploadUid);  // optional; left out when empty
    return j.dump(0);
}

std::string formatIsoUtc(int year, int month, int day, int hour, int minute, int second) {
    char buf[40];
    std::snprintf(buf, sizeof buf, "%04d-%02d-%02dT%02d:%02d:%02dZ", year, month, day, hour, minute, second);
    return buf;
}

std::string uuid4FromBytes(const std::array<std::uint8_t, 16>& random) {
    std::array<std::uint8_t, 16> b = random;
    b[6] = static_cast<std::uint8_t>((b[6] & 0x0F) | 0x40);
    b[8] = static_cast<std::uint8_t>((b[8] & 0x3F) | 0x80);
    const std::string h = hexOf(b);
    return h.substr(0, 8) + "-" + h.substr(8, 4) + "-" + h.substr(12, 4) + "-" + h.substr(16, 4) + "-" + h.substr(20, 12);
}

bool isUuid4(std::string_view t) {
    if (t.size() != 36) return false;
    for (std::size_t i = 0; i < t.size(); ++i) {
        const char c = t[i];
        if (i == 8 || i == 13 || i == 18 || i == 23) {
            if (c != '-') return false;
        } else if (!std::isxdigit(static_cast<unsigned char>(c)) || std::isupper(static_cast<unsigned char>(c))) {
            return false;
        }
    }
    return t[14] == '4' && (t[19] == '8' || t[19] == '9' || t[19] == 'a' || t[19] == 'b');
}

ReleaseFacts parseReleaseText(std::string_view text) {
    ReleaseFacts f;
    std::size_t pos = 0;
    while (pos <= text.size()) {
        std::size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        const std::string_view line = trimView(text.substr(pos, end - pos));
        pos = end + 1;
        const std::string_view key = "tester release ";
        if (f.version.empty() && line.rfind("Project Tiger ", 0) == 0) {
            if (const std::size_t at = line.find(key); at != std::string_view::npos) f.version = std::string(trimView(line.substr(at + key.size())));
        }
        if (f.emulatorRev.empty() && line.rfind("Emulator commit", 0) == 0) {
            if (const std::size_t colon = line.find("): "); colon != std::string_view::npos) f.emulatorRev = std::string(trimView(line.substr(colon + 3)));
        }
        if (end == text.size()) break;
    }
    return f;
}

std::string boundaryFromBytes(const std::array<std::uint8_t, 16>& random) { return "d1report" + hexOf(random); }

std::string multipartContentType(std::string_view boundary) { return "multipart/form-data; boundary=" + std::string(boundary); }

std::string buildMultipart(std::string_view boundary, const std::vector<MultipartPart>& parts) {
    std::string out;
    for (const MultipartPart& p : parts) {
        out += "--";
        out += boundary;
        out += "\r\nContent-Disposition: form-data; name=\"" + headerValue(p.name) + "\"";
        if (!p.filename.empty()) out += "; filename=\"" + headerValue(p.filename) + "\"";
        out += "\r\nContent-Type: " + p.contentType + "\r\n\r\n";
        out += p.body;
        out += "\r\n";
    }
    out += "--";
    out += boundary;
    out += "--\r\n";
    return out;
}

std::string buildReportRequest(std::string_view boundary, const std::string& metaJson, const std::string& zipName, const std::string& zipBytes) {
    return buildMultipart(boundary, {{"meta", "", "application/json", metaJson}, {"file", zipName, "application/zip", zipBytes}});
}

std::size_t zipSize(const std::vector<ReportFile>& files) {
    std::size_t n = 22;
    for (const ReportFile& f : files) {
        const std::size_t name = zipEntryName(f.name).size();
        if (name == 0) continue;
        n += 30 + name + zipMemberSize(f.bytes) + 46 + name;
    }
    return n;
}

TrimResult trimReportFiles(std::vector<ReportFile> files, std::size_t maxZipBytes) {
    TrimResult r;
    std::size_t reportAt = files.size();
    for (std::size_t i = 0; i < files.size(); ++i) {
        if (files[i].name == "report.txt") {
            reportAt = i;
            break;
        }
    }
    const bool hasReport = reportAt < files.size();
    const std::string original = hasReport ? files[reportAt].bytes : std::string();
    while (zipSize(files) > maxZipBytes) {
        std::size_t big = files.size();
        for (std::size_t i = 0; i < files.size(); ++i) {
            if (i == reportAt) continue;
            if (big == files.size() || files[i].bytes.size() > files[big].bytes.size()) big = i;
        }
        if (big == files.size()) {
            r.fits = false;
            break;
        }
        r.dropped.push_back(files[big].name);
        files.erase(files.begin() + static_cast<std::ptrdiff_t>(big));
        if (hasReport && big < reportAt) --reportAt;
        if (hasReport) {
            std::string note = "\nLeft out to keep the report under " + mb(maxZipBytes + kMetaReserve) + " MB:\n";
            for (const std::string& n : r.dropped) note += "  " + n + "\n";
            files[reportAt].bytes = original + note;
        }
    }
    r.files = std::move(files);
    return r;
}

SendOutcome outcomeFromStatus(int status) {
    if (status == 0) return SendOutcome::NetworkError;
    if (status == 201) return SendOutcome::Created;
    if (status == 400) return SendOutcome::BadRequest;
    if (status == 413) return SendOutcome::TooLarge;
    if (status == 429) return SendOutcome::RateLimited;
    if (status >= 500 && status <= 599) return SendOutcome::Unavailable;
    return SendOutcome::Other;
}

bool outcomeRetryable(SendOutcome o) { return o == SendOutcome::NetworkError || o == SendOutcome::Unavailable || o == SendOutcome::RateLimited; }

std::string outcomeText(SendOutcome o, std::string_view serverError) {
    switch (o) {
    case SendOutcome::Created: return "The report was sent.";
    case SendOutcome::BadRequest:
        return "The server did not accept the report" + (serverError.empty() ? std::string(".") : ": " + std::string(serverError)) + " It will not be sent again.";
    case SendOutcome::TooLarge: return "The report is too large for the server (the limit is 25 MB). It will not be sent again.";
    case SendOutcome::RateLimited: return "Too many reports were sent just now. Try again later.";
    case SendOutcome::Unavailable: return "The report server is not available right now.";
    case SendOutcome::NetworkError: return "Destiny could not reach the report server. Check the internet connection.";
    case SendOutcome::Other: break;
    }
    return "The report server gave an answer Destiny does not know. The report was not sent.";
}

std::string parseReportId(std::string_view body) {
    Json j;
    std::string err;
    if (!Json::parse(body, j, err) || !j.isObject()) return {};
    const Json* id = j.find("id");
    if (!id || !id->isString()) return {};
    std::string out;
    for (const char ch : id->asString()) {
        const unsigned char c = static_cast<unsigned char>(ch);
        if (c > 0x20 && c < 0x7F && out.size() < 64) out.push_back(ch);  // printable ASCII, no spaces; cut at 64
    }
    return out;
}

ReportMeta redactMeta(ReportMeta m, const Redaction& what) {
    const auto clean = [&](std::string& v) { v = redactUserPaths(v, what); };
    clean(m.launcherVersion);
    clean(m.release);
    clean(m.emulatorRev);
    clean(m.os);
    clean(m.cpu);
    clean(m.gpu);
    clean(m.description);
    for (std::optional<std::string>* o : {&m.activity, &m.contact, &m.relaySession}) {
        if (*o) clean(**o);
    }
    return m;
}

PendingStep pendingAfterAttempt(int before, SendOutcome o) {
    PendingStep s;
    s.attempts = std::max(0, before) + 1;
    if (o == SendOutcome::Created) s.action = PendingAction::Sent;
    else if (!outcomeRetryable(o)) s.action = PendingAction::DropRejected;
    else if (s.attempts >= kPendingMaxAttempts) s.action = PendingAction::DropGaveUp;
    else s.action = PendingAction::Keep;
    return s;
}

std::string writePendingState(int attempts) { return "attempts=" + std::to_string(std::max(0, attempts)) + "\n"; }

int parsePendingState(std::string_view text) {
    const std::size_t at = text.find("attempts=");
    if (at == std::string_view::npos) return 0;
    int n = 0;
    for (std::size_t i = at + 9; i < text.size() && std::isdigit(static_cast<unsigned char>(text[i])) && n < 1000; ++i) n = n * 10 + (text[i] - '0');
    return n;
}

bool isPendingStem(std::string_view stem) {
    if (stem.size() != 32) return false;
    return std::all_of(stem.begin(), stem.end(), [](char c) { return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f'); });
}

std::filesystem::path savePendingEntry(const std::filesystem::path& dir, std::string_view stem, const std::string& metaJson, const std::string& zipBytes, int attempts) {
    if (dir.empty() || !isPendingStem(stem) || metaJson.empty() || zipBytes.empty()) return {};
    std::error_code ec;
    std::filesystem::create_directories(dir, ec);
    const std::filesystem::path base = dir / std::string(stem);
    const auto ext = [&](const char* e) {
        std::filesystem::path p = base;
        p += e;
        return p;
    };
    // The .json is the "complete" marker and goes last; each file is written whole (temp file, flush, rename).
    if (writeDurable(ext(".zip"), zipBytes) && writeDurable(ext(".state"), writePendingState(attempts)) && writeDurable(ext(".json"), metaJson)) return base;
    removePendingEntry(base);
    return {};
}

void removePendingEntry(const std::filesystem::path& base) {
    std::error_code ec;
    for (const char* e : {".json", ".zip", ".state", ".json.tmp", ".zip.tmp", ".state.tmp"}) {
        std::filesystem::path p = base;
        p += e;
        std::filesystem::remove(p, ec);
    }
}

std::string droppedNotice(int rejected, int gaveUp) {
    if (rejected <= 0 && gaveUp <= 0) return {};
    std::string s;
    if (gaveUp > 0) {
        s += std::to_string(gaveUp) + (gaveUp == 1 ? " saved report" : " saved reports") + " could not be sent after " + std::to_string(kPendingMaxAttempts) +
             " tries and " + (gaveUp == 1 ? "was" : "were") + " deleted.";
    }
    if (rejected > 0) {
        if (!s.empty()) s += " ";
        s += std::to_string(rejected) + (rejected == 1 ? " saved report" : " saved reports") + " " + (rejected == 1 ? "was" : "were") +
             " not accepted by the server and " + (rejected == 1 ? "was" : "were") + " deleted.";
    }
    return s;
}

}  // namespace d1l
