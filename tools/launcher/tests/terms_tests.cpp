// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the tester terms (d1l/terms.h): the parser (and the shipped terms.txt), the acceptance stored in the state file and what the
// answer turns on or off. Run: build.ps1 -Test
#include <cstdio>
#include <fstream>
#include <map>
#include <sstream>
#include <string>

#include "d1l/session.h"
#include "d1l/terms.h"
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
}  // namespace

int main() {
    using namespace d1l;

    // The parser: header comments, the version line, sections, bullets, paragraphs, CRLF and a BOM.
    {
        const std::string text =
            "\xEF\xBB\xBF# SPDX-FileCopyrightText: x\r\n# comment\r\nversion 2030-01-02\r\n\r\n## First part\r\nA paragraph.\r\n- one\r\n-   two  \r\n\r\n"
            "version 9 is only text inside a section\r\n## Second part\r\n# a comment inside\r\n- three\r\n";
        const Terms t = parseTerms(text);
        EXPECT(t.valid() && t.version == "2030-01-02");
        EXPECT(t.sections.size() == 2);
        if (t.sections.size() == 2) {
            const TermsSection& a = t.sections[0];
            EXPECT(a.heading == "First part" && a.lines.size() == 4);
            if (a.lines.size() == 4) {
                EXPECT(!a.lines[0].bullet && a.lines[0].text == "A paragraph.");
                EXPECT(a.lines[1].bullet && a.lines[1].text == "one" && a.lines[2].bullet && a.lines[2].text == "two");
                EXPECT(!a.lines[3].bullet && a.lines[3].text == "version 9 is only text inside a section");  // only the header's version counts
            }
            EXPECT(t.sections[1].heading == "Second part" && t.sections[1].lines.size() == 1 && t.sections[1].lines[0].bullet && t.sections[1].lines[0].text == "three");
        }
        // Text before the first heading is a section with no heading; no version or no text is not valid.
        const Terms lead = parseTerms("version 1\nSome words.\n## H\n- b\n");
        EXPECT(lead.valid() && lead.sections.size() == 2 && lead.sections[0].heading.empty() && lead.sections[0].lines.size() == 1);
        EXPECT(!parseTerms("## H\n- b\n").valid());                       // no version
        EXPECT(!parseTerms("version 1\n# only comments\n").valid());      // no text
        EXPECT(!parseTerms("").valid());
        EXPECT(parseTerms("version   x y  \n## H\nt\n").version == "x y");  // trimmed, inner blanks kept
    }

    // The shipped terms.txt (the build passes its path): valid, with a version, headings, bullets, and no comment line leaking into the text.
#ifdef D1L_TERMS_TXT
    {
        std::ifstream in(D1L_TERMS_TXT, std::ios::binary);
        std::stringstream ss;
        ss << in.rdbuf();
        const Terms t = parseTerms(ss.str());
        EXPECT(in.good() || !ss.str().empty());
        EXPECT(t.valid() && !t.version.empty());
        EXPECT(t.sections.size() >= 5);
        size_t bullets = 0, lines = 0;
        bool leaked = false;
        for (const TermsSection& s : t.sections) {
            EXPECT(!s.heading.empty());
            for (const TermsLine& l : s.lines) {
                ++lines;
                bullets += l.bullet ? 1 : 0;
                if (!l.text.empty() && l.text[0] == '#') leaked = true;
                if (l.text.rfind("version ", 0) == 0) leaked = true;
            }
        }
        EXPECT(lines > 10 && bullets >= 5 && !leaked);
        EXPECT(ss.str().find("SPDX-License-Identifier") != std::string::npos);  // reuse lint: the file carries its licence header
    }
#endif

    // The acceptance: stored beside last_session= in the state file, equal version exactly.
    {
        const Terms t = parseTerms("version 2026-12-10\n## H\ntext\n");
        const std::string base = formatLastSession(Session::Orbit, 0, 168);
        EXPECT(!termsAccepted(base, t));                          // nothing stored
        EXPECT(!termsAccepted("", t) && storedTermsVersion("").empty());
        const std::string accepted = withTermsAccepted(base, t.version, "2026-12-10T12:00:00Z");
        EXPECT(termsAccepted(accepted, t) && storedTermsVersion(accepted) == "2026-12-10");
        EXPECT(accepted.find("terms_accepted_version=2026-12-10\n") != std::string::npos && accepted.find("terms_accepted_utc=2026-12-10T12:00:00Z\n") != std::string::npos);
        Session s = Session::Tower;
        EXPECT(parseLastSession(accepted, s) && s == Session::Orbit);  // the other lines are kept
        int pick = 0;
        EXPECT(parseLastPick(accepted, pick) && pick == 168);
        // A changed version asks again; so does any difference at all.
        const Terms changed = parseTerms("version 2026-12-11\n## H\ntext\n");
        EXPECT(!termsAccepted(accepted, changed));
        EXPECT(!termsAccepted(withTermsAccepted(base, "2026-12-1", "u"), t));    // a prefix is not equal
        EXPECT(!termsAccepted(withTermsAccepted(base, "2026-12-10x", "u"), t));  // nor is a longer one
        EXPECT(!termsAccepted(withTermsAccepted(base, "2026-12-10", "u"), parseTerms("version 2026-12-10\n")));  // terms with no text are not valid
        // CRLF and a BOM in the state file; the last version line counts.
        EXPECT(termsAccepted("terms_accepted_version=2026-12-10\r\n", t));
        EXPECT(termsAccepted("\xEF\xBB\xBFterms_accepted_version=2026-12-10\n", t));
        EXPECT(!termsAccepted("terms_accepted_version=2026-12-10\nterms_accepted_version=other\n", t));
        // Accepting again replaces, never repeats.
        const std::string again = withTermsAccepted(accepted, "2027-01-01", "u2");
        EXPECT(storedTermsVersion(again) == "2027-01-01" && again.find("2026-12-10\n") == std::string::npos);
        size_t n = 0;
        for (size_t at = again.find("terms_accepted_version"); at != std::string::npos; at = again.find("terms_accepted_version", at + 1)) ++n;
        EXPECT(n == 1);
        // Withdraw removes both lines and nothing else.
        const std::string withdrawn = withoutTermsAccepted(accepted);
        EXPECT(!termsAccepted(withdrawn, t) && withdrawn.find("terms_accepted") == std::string::npos && withdrawn == base);
        // "last session" rewrites the file from scratch: the acceptance lines are carried over.
        const std::string rewritten = formatLastSession(Session::Mission1, 0, 0) + termsAcceptedLines(accepted);
        EXPECT(termsAccepted(rewritten, t));
        EXPECT(termsAcceptedLines(base).empty());
    }

    // The decline: stored like the acceptance (terms_declined_*), the latest decision for the version wins, a new version asks again.
    {
        const Terms t = parseTerms("version 2026-12-10b\n## H\ntext\n");
        const std::string base = formatLastSession(Session::Orbit, 0, 168);
        EXPECT(termsDecision(base, t) == TermsDecision::None && termsDecision("", t) == TermsDecision::None);  // first launch: nothing stored
        EXPECT(termsDecision(base, parseTerms("")) == TermsDecision::None);                                   // no valid terms: no decision
        const std::string declined = withTermsDeclined(base, t.version, "2026-12-10T12:00:00Z");
        EXPECT(termsDecision(declined, t) == TermsDecision::Declined && termsDeclined(declined, t) && !termsAccepted(declined, t));
        EXPECT(declined.find("terms_declined_version=2026-12-10b\n") != std::string::npos && declined.find("terms_declined_utc=2026-12-10T12:00:00Z\n") != std::string::npos);
        EXPECT(declined.find("terms_accepted") == std::string::npos);
        Session s = Session::Tower;
        int pick = 0;
        EXPECT(parseLastSession(declined, s) && s == Session::Orbit && parseLastPick(declined, pick) && pick == 168);  // the other lines are kept
        // Latest wins: accept after decline, decline after accept (Withdraw): each replaces the other pair.
        const std::string accepted = withTermsAccepted(declined, t.version, "2026-12-10T13:00:00Z");
        EXPECT(termsDecision(accepted, t) == TermsDecision::Accepted && accepted.find("terms_declined") == std::string::npos);
        const std::string withdrawn = withTermsDeclined(accepted, t.version, "2026-12-10T14:00:00Z");
        EXPECT(termsDecision(withdrawn, t) == TermsDecision::Declined && withdrawn.find("terms_accepted") == std::string::npos);
        // A hand-edited file with both pairs for this version: the later UTC wins, a tie is a decline.
        EXPECT(termsDecision("terms_accepted_version=2026-12-10b\nterms_accepted_utc=2026-12-10T13:00:00Z\nterms_declined_version=2026-12-10b\nterms_declined_utc=2026-12-10T12:00:00Z\n", t) == TermsDecision::Accepted);
        EXPECT(termsDecision("terms_accepted_version=2026-12-10b\nterms_accepted_utc=2026-12-10T12:00:00Z\nterms_declined_version=2026-12-10b\nterms_declined_utc=2026-12-10T13:00:00Z\n", t) == TermsDecision::Declined);
        EXPECT(termsDecision("terms_accepted_version=2026-12-10b\nterms_accepted_utc=u\nterms_declined_version=2026-12-10b\nterms_declined_utc=u\n", t) == TermsDecision::Declined);
        // A different version (the terms changed) asks again, whichever way it was answered; a prefix is not equal.
        const Terms changed = parseTerms("version 2026-12-11\n## H\ntext\n");
        EXPECT(termsDecision(declined, changed) == TermsDecision::None && termsDecision(accepted, changed) == TermsDecision::None);
        EXPECT(termsDecision(withTermsDeclined(base, "2026-12-10", "u"), t) == TermsDecision::None);
        // CRLF and a BOM in the state file.
        EXPECT(termsDecision("terms_declined_version=2026-12-10b\r\n", t) == TermsDecision::Declined);
        EXPECT(termsDecision("\xEF\xBB\xBFterms_declined_version=2026-12-10b\n", t) == TermsDecision::Declined);
        // "last session" rewrites the file from scratch: the decline lines are carried over, and both pairs when both are there.
        const std::string rewritten = formatLastSession(Session::Mission1, 0, 0) + termsAcceptedLines(declined);
        EXPECT(termsDecision(rewritten, t) == TermsDecision::Declined);
        EXPECT(withoutTermsAccepted(declined) == base);  // clearing removes the decline lines too
        // A declined or undecided answer turns nothing on (Play is not part of this: nothing here can lock it).
        EXPECT(!playTraceOn(true, termsAccepted(declined, t)) && !playTraceOn(true, termsAccepted(base, t)));
        EXPECT(!autoReportsAllowed(true, termsAccepted(declined, t), {}) && !autoReportsAllowed(true, termsAccepted(base, t), {}));
    }

    // What the answer turns on and off. The lab (not tester mode) is never gated and never forced to record.
    {
        EXPECT(!playTraceOn(false, true) && !playTraceOn(false, false));
        EXPECT(playTraceOn(true, true) && !playTraceOn(true, false));
        const std::map<std::string, std::string> none, off = {{kKnobAutoReports, "0"}}, on = {{kKnobAutoReports, "1"}};
        EXPECT(autoReportsAllowed(true, true, none));          // accepting turns reports on
        EXPECT(autoReportsAllowed(true, true, on));
        EXPECT(!autoReportsAllowed(true, false, none));        // not accepted: nothing is sent automatically, whatever the knob says
        EXPECT(!autoReportsAllowed(true, false, on));
        EXPECT(!autoReportsAllowed(false, true, none));        // the lab sends nothing by itself
        EXPECT(!autoReportsAllowed(true, true, off));          // launcher.env D1_LAUNCHER_AUTO_REPORTS=0 still forces them off
        EXPECT(!autoReportsAllowed(true, true, none, "0"));    // and so does the environment variable
        EXPECT(autoReportsAllowed(true, true, off, "1"));
        // Accepting removes a stored "off" (the old switch); other keys stay; the environment override for the lab is not a stored value.
        std::map<std::string, std::string> stored = {{kKnobAutoReports, "0"}, {"D1_FPS", "120"}};
        EXPECT(clearAutoReportsOff(stored) && stored.size() == 1 && stored.count("D1_FPS") == 1 && autoReportsAllowed(true, true, stored));
        std::map<std::string, std::string> keep = {{kKnobAutoReports, "1"}, {"D1_FPS", "120"}};
        EXPECT(!clearAutoReportsOff(keep) && keep.size() == 2);
        std::map<std::string, std::string> word = {{kKnobAutoReports, " OFF "}};
        EXPECT(clearAutoReportsOff(word) && word.empty());
        std::map<std::string, std::string> empty;
        EXPECT(!clearAutoReportsOff(empty));
        // The terms never lock Play: neither the wording nor the API says so any more.
        EXPECT(std::string(kTermsWithdrawEffect).find("Recording and automatic reports stop from your next Play. You can still play") == 0);
        EXPECT(std::string(kTermsNotAcceptedLine).find("You can still play") != std::string::npos && std::string(kTermsNotAcceptedLine).find("locked") == std::string::npos);
    }

    // The session command carries the answer: -PlayTrace only when asked, before -DryRun, and the lab's command is what it was.
    {
        const Command plain = sessionCommand(Session::Orbit, "pwsh", "s.ps1", "n", "", false);
        EXPECT(plain.line().find("-PlayTrace") == std::string::npos);
        const Command traced = sessionCommand(Session::Mission1, "pwsh", "s.ps1", "n", "set.env", true, 168, true);
        EXPECT(traced.words.size() >= 2 && traced.words.back() == "-DryRun" && traced.words[traced.words.size() - 2] == "-PlayTrace");
        EXPECT(sessionCommand(Session::Tower, "pwsh", "s.ps1", "n", "", false, 0, true).line() ==
               "pwsh -NoProfile -ExecutionPolicy Bypass -File s.ps1 -Session tower -Name n -PlayTrace");
    }

    if (failures == 0) std::printf("terms_tests: all passed\n");
    return failures == 0 ? 0 : 1;
}
