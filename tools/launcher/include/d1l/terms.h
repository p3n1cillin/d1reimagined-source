// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the tester terms shown before Play (tools/launcher/terms.txt). Portable (no OS calls), unit tested.
// The file is plain text: "#" lines are comments, "version <v>" (before the first section) is what an acceptance is stored against,
// "## Heading" starts a section, "- text" is a bullet, any other line is a paragraph.
//
// Accepting turns on the play trace recording and the automatic reports that carry the trace; the automatic reports also have their own
// switch in Settings (D1_LAUNCHER_AUTO_REPORTS=0 = off), which Accept leaves as it is.
// Not accepting (Decline, or Withdraw later in Settings) is the opt-out: nothing is recorded and nothing is sent automatically, and the
// game stays playable. Play is never locked by the terms. A changed "version" asks again.
// Tester mode only: the lab is never asked and never forced to record.
#pragma once

#include <map>
#include <string>
#include <string_view>
#include <vector>

namespace d1l {

struct TermsLine {
    bool bullet = false;
    std::string text;
};
struct TermsSection {
    std::string heading;  // "" for text before the first heading
    std::vector<TermsLine> lines;
};
struct Terms {
    std::string version;
    std::vector<TermsSection> sections;
    bool valid() const { return !version.empty() && !sections.empty(); }
};

constexpr size_t kTermsMaxFile = 64 * 1024;  // bytes read from the file; the rest is ignored

// The terms of a file's text. A BOM is stripped and CR is ignored; blank lines and "#" lines are skipped. An empty result (no version or no
// text) is not valid(): the launcher then treats it as not accepted and says the file is missing.
Terms parseTerms(std::string_view text);

// --- the decision, stored in the launcher's state file (launcher-state.txt) next to last_session= ---------------------------------
// Two pairs of lines: terms_accepted_* and terms_declined_*. Writing one pair removes the other, so the latest decision for a version wins;
// if a hand-edited file holds both for the current version, the later UTC wins and a tie counts as declined.
constexpr const char* kTermsVersionKey = "terms_accepted_version";
constexpr const char* kTermsUtcKey = "terms_accepted_utc";
constexpr const char* kTermsDeclinedVersionKey = "terms_declined_version";
constexpr const char* kTermsDeclinedUtcKey = "terms_declined_utc";
enum class TermsDecision { None, Accepted, Declined };  // None: nothing stored for the current version (first launch, or the terms changed)
// `stateText` with the accepted pair set (any earlier accept or decline lines replaced), other lines kept as they are.
std::string withTermsAccepted(std::string_view stateText, std::string_view version, std::string_view utcIso);
// The same with the declined pair set (Decline, and Withdraw in Settings).
std::string withTermsDeclined(std::string_view stateText, std::string_view version, std::string_view utcIso);
// `stateText` without any decision lines.
std::string withoutTermsAccepted(std::string_view stateText);
// Only the decision lines of `stateText` (the state file is rewritten by "last session"; these are carried over).
std::string termsAcceptedLines(std::string_view stateText);
// The stored accepted version ("" when none).
std::string storedTermsVersion(std::string_view stateText);
// The decision for `terms`' version (None when the file is not valid or nothing is stored for exactly this version).
TermsDecision termsDecision(std::string_view stateText, const Terms& terms);
bool termsAccepted(std::string_view stateText, const Terms& terms);  // termsDecision == Accepted
bool termsDeclined(std::string_view stateText, const Terms& terms);  // termsDecision == Declined

// --- what the decision turns on or off ---------------------------------------------------------------------------------------
// The session sets D1_PLAYTRACE exactly when this is true (every session, on our servers and on This PC). Undecided counts as not accepted.
bool playTraceOn(bool tester, bool accepted);
// Automatic reports (at session end and on a crash, with the play trace) are on exactly when the terms are accepted in tester mode.
// The launcher.env knob D1_LAUNCHER_AUTO_REPORTS=0 (or the same environment variable) still forces them off for the lab.
bool autoReportsAllowed(bool tester, bool accepted, const std::map<std::string, std::string>& knobs, std::string_view envOverride = {});

// Accepting in a tester release hands the decision to the terms: a stored D1_LAUNCHER_AUTO_REPORTS that turns reports off (the old Settings
// switch) is removed from the knobs. True when something was removed (the caller then rewrites launcher.env). Other keys are untouched.
bool clearAutoReportsOff(std::map<std::string, std::string>& knobs);

// The line in Settings and on Home when the terms are not accepted.
constexpr const char* kTermsNotAcceptedLine = "Not accepted: nothing is recorded or sent automatically. You can still play.";
// The text of the confirm dialog of Withdraw.
constexpr const char* kTermsWithdrawEffect = "Recording and automatic reports stop from your next Play. You can still play";

}  // namespace d1l
