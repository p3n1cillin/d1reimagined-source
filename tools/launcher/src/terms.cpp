// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the tester terms: the file parser and the acceptance rules (see d1l/terms.h).
#include "d1l/terms.h"

#include "d1l/upload.h"

namespace d1l {
namespace {

std::string_view trim(std::string_view s) {
    while (!s.empty() && (s.front() == ' ' || s.front() == '\t' || s.front() == '\r')) s.remove_prefix(1);
    while (!s.empty() && (s.back() == ' ' || s.back() == '\t' || s.back() == '\r')) s.remove_suffix(1);
    return s;
}

// The lines of `text` (split at LF, CR trimmed later by the callers).
std::vector<std::string_view> splitLines(std::string_view text) {
    std::vector<std::string_view> out;
    while (!text.empty()) {
        const size_t nl = text.find('\n');
        out.push_back(nl == std::string_view::npos ? text : text.substr(0, nl));
        text = nl == std::string_view::npos ? std::string_view() : text.substr(nl + 1);
    }
    return out;
}

bool isAcceptanceLine(std::string_view line) {
    line = trim(line);
    if (line.substr(0, 3) == "\xEF\xBB\xBF") line.remove_prefix(3);
    for (const std::string_view key : {std::string_view(kTermsVersionKey), std::string_view(kTermsUtcKey), std::string_view(kTermsDeclinedVersionKey), std::string_view(kTermsDeclinedUtcKey)}) {
        if (line.size() > key.size() && line.substr(0, key.size()) == key && line[key.size()] == '=') return true;
    }
    return false;
}

}  // namespace

Terms parseTerms(std::string_view text) {
    if (text.size() >= 3 && text.substr(0, 3) == "\xEF\xBB\xBF") text.remove_prefix(3);
    if (text.size() > kTermsMaxFile) text = text.substr(0, kTermsMaxFile);
    Terms out;
    bool inSection = false;
    for (const std::string_view raw : splitLines(text)) {
        const std::string_view line = trim(raw);
        if (line.empty()) continue;
        if (line.substr(0, 2) == "##") {
            const std::string_view heading = trim(line.substr(2));
            out.sections.push_back({std::string(heading), {}});
            inSection = true;
        } else if (line.front() == '#') {
            continue;  // a comment
        } else if (!inSection && line.substr(0, 8) == "version " && out.version.empty()) {
            out.version = std::string(trim(line.substr(8)));
        } else {
            if (!inSection) {  // text before the first heading
                out.sections.push_back({std::string(), {}});
                inSection = true;
            }
            if (line.substr(0, 2) == "- ") out.sections.back().lines.push_back({true, std::string(trim(line.substr(2)))});
            else out.sections.back().lines.push_back({false, std::string(line)});
        }
    }
    std::vector<TermsSection> kept;
    for (TermsSection& s : out.sections) {
        if (!s.lines.empty() || !s.heading.empty()) kept.push_back(std::move(s));
    }
    out.sections = std::move(kept);
    return out;
}

std::string withoutTermsAccepted(std::string_view stateText) {
    std::string out;
    for (const std::string_view line : splitLines(stateText)) {
        if (isAcceptanceLine(line)) continue;
        out += std::string(line);
        out.push_back('\n');
    }
    return out;
}

std::string withTermsAccepted(std::string_view stateText, std::string_view version, std::string_view utcIso) {
    std::string out = withoutTermsAccepted(stateText);
    out += std::string(kTermsVersionKey) + "=" + std::string(version) + "\n";
    out += std::string(kTermsUtcKey) + "=" + std::string(utcIso) + "\n";
    return out;
}

std::string withTermsDeclined(std::string_view stateText, std::string_view version, std::string_view utcIso) {
    std::string out = withoutTermsAccepted(stateText);
    out += std::string(kTermsDeclinedVersionKey) + "=" + std::string(version) + "\n";
    out += std::string(kTermsDeclinedUtcKey) + "=" + std::string(utcIso) + "\n";
    return out;
}

std::string termsAcceptedLines(std::string_view stateText) {
    std::string out;
    for (const std::string_view raw : splitLines(stateText)) {
        if (!isAcceptanceLine(raw)) continue;
        std::string_view line = trim(raw);
        if (line.substr(0, 3) == "\xEF\xBB\xBF") line.remove_prefix(3);
        out += std::string(line);
        out.push_back('\n');
    }
    return out;
}

namespace {

// The last value of `key` ("" when none).
std::string lastValue(std::string_view stateText, const char* keyName) {
    const std::string key = std::string(keyName) + "=";
    std::string found;
    for (const std::string_view raw : splitLines(stateText)) {
        std::string_view line = trim(raw);
        if (line.substr(0, 3) == "\xEF\xBB\xBF") line.remove_prefix(3);
        if (line.substr(0, key.size()) == key) found = std::string(trim(line.substr(key.size())));  // the last one counts
    }
    return found;
}

}  // namespace

std::string storedTermsVersion(std::string_view stateText) { return lastValue(stateText, kTermsVersionKey); }

TermsDecision termsDecision(std::string_view stateText, const Terms& terms) {
    if (!terms.valid()) return TermsDecision::None;
    const bool acc = lastValue(stateText, kTermsVersionKey) == terms.version;
    const bool dec = lastValue(stateText, kTermsDeclinedVersionKey) == terms.version;
    if (acc && dec) {  // both for this version (a hand-edited file): the later one wins, a tie is a decline
        return lastValue(stateText, kTermsUtcKey) > lastValue(stateText, kTermsDeclinedUtcKey) ? TermsDecision::Accepted : TermsDecision::Declined;
    }
    if (acc) return TermsDecision::Accepted;
    if (dec) return TermsDecision::Declined;
    return TermsDecision::None;
}

bool termsAccepted(std::string_view stateText, const Terms& terms) { return termsDecision(stateText, terms) == TermsDecision::Accepted; }

bool termsDeclined(std::string_view stateText, const Terms& terms) { return termsDecision(stateText, terms) == TermsDecision::Declined; }

bool playTraceOn(bool tester, bool accepted) { return tester && accepted; }

bool autoReportsAllowed(bool tester, bool accepted, const std::map<std::string, std::string>& knobs, std::string_view envOverride) {
    return tester && accepted && autoReportsEnabled(knobs, envOverride);
}

bool clearAutoReportsOff(std::map<std::string, std::string>& knobs) {
    const auto it = knobs.find(kKnobAutoReports);
    if (it == knobs.end() || autoReportsEnabled(knobs)) return false;  // none, or not one that turns them off
    knobs.erase(it);
    return true;
}

}  // namespace d1l
