// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - the tester terms shown before Play (tools/launcher/terms.txt). Portable (no OS calls), unit tested.
// The file is plain text: "#" lines are comments, "version <v>" (before the first section) is what an acceptance is stored against,
// "## Heading" starts a section, "- text" is a bullet, any other line is a paragraph.
//
// Accepting turns on everything (play trace recording, and the automatic reports that carry the trace); there are no separate switches.
// Not accepting, or withdrawing later in Settings, is the only opt-out, and then Play is locked. A changed "version" asks again.
// Tester mode only: the lab is never gated and never forced to record.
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
// text) is not valid(): the launcher then keeps Play locked and says the file is missing.
Terms parseTerms(std::string_view text);

// --- the acceptance, stored in the launcher's state file (launcher-state.txt) next to last_session= -----------------------------
constexpr const char* kTermsVersionKey = "terms_accepted_version";
constexpr const char* kTermsUtcKey = "terms_accepted_utc";
// `stateText` with the two acceptance lines set (any earlier ones replaced), other lines kept as they are.
std::string withTermsAccepted(std::string_view stateText, std::string_view version, std::string_view utcIso);
// `stateText` without the acceptance lines (Withdraw).
std::string withoutTermsAccepted(std::string_view stateText);
// Only the acceptance lines of `stateText` (the state file is rewritten by "last session"; these are carried over).
std::string termsAcceptedLines(std::string_view stateText);
// The stored version ("" when none).
std::string storedTermsVersion(std::string_view stateText);
// Accepted: the file is valid and the stored version equals its version exactly.
bool termsAccepted(std::string_view stateText, const Terms& terms);

// --- what the answer turns on or off -----------------------------------------------------------------------------------------
// Play is locked in tester mode until the terms are accepted. The lab (not tester mode) is never locked.
bool playLocked(bool tester, bool accepted);
// The session sets D1_PLAYTRACE exactly when this is true (every session, on our servers and on This PC).
bool playTraceOn(bool tester, bool accepted);
// Automatic reports (at session end and on a crash, with the play trace) are on exactly when the terms are accepted in tester mode.
// The launcher.env knob D1_LAUNCHER_AUTO_REPORTS=0 (or the same environment variable) still forces them off for the lab.
bool autoReportsAllowed(bool tester, bool accepted, const std::map<std::string, std::string>& knobs, std::string_view envOverride = {});

// Accepting in a tester release hands the decision to the terms: a stored D1_LAUNCHER_AUTO_REPORTS that turns reports off (the old Settings
// switch) is removed from the knobs. True when something was removed (the caller then rewrites launcher.env). Other keys are untouched.
bool clearAutoReportsOff(std::map<std::string, std::string>& knobs);

// The line on the locked Home screen.
constexpr const char* kTermsLockedLine = "You need to accept the tester terms to play.";
// The text of the confirm dialog of Withdraw.
constexpr const char* kTermsWithdrawEffect = "Recording and reports stop, and Play is locked until you accept again";

}  // namespace d1l
