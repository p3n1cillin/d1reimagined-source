// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the "What works now" file parser (what-works.txt). Run: build.ps1 -Test
#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>

#include "d1l/what_works.h"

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

    // Sections, bullets, comments, CRLF, a BOM; text outside a section is ignored.
    {
        const std::string text =
            "\xEF\xBB\xBF# comment\r\n- a bullet before any heading\r\n## Works\r\n# another comment\r\n- One\r\n-   Two  \r\n\r\nstray text\r\n"
            "## experimental\r\n- Three\r\n## Not yet\r\n- Four\r\n## Empty\r\n## \r\n- under an empty heading\r\n";
        const std::vector<WorkSection> s = parseWhatWorks(text);
        EXPECT(s.size() == 3);
        if (s.size() == 3) {
            EXPECT(s[0].heading == "Works" && s[0].kind == WorkKind::Works && s[0].bullets.size() == 2);
            EXPECT(s[0].bullets[0] == "One" && s[0].bullets[1] == "Two");
            EXPECT(s[1].kind == WorkKind::Experimental && s[1].bullets.size() == 1 && s[1].bullets[0] == "Three");
            EXPECT(s[2].heading == "Not yet" && s[2].kind == WorkKind::NotYet && s[2].bullets[0] == "Four");
        }
        EXPECT(workKindOf("Something else") == WorkKind::Other);
    }
    // Empty and comment-only files give no panel.
    EXPECT(parseWhatWorks("").empty());
    EXPECT(parseWhatWorks("# only a comment\n# SPDX\n").empty());
    EXPECT(parseWhatWorks("## Works\n").empty());

    // Caps: sections, bullets per section, bullet length (cut on a UTF-8 boundary), file length.
    {
        std::string text;
        for (int i = 0; i < 7; ++i) {
            text += "## S" + std::to_string(i) + "\n";
            for (int j = 0; j < 12; ++j) text += "- b" + std::to_string(j) + "\n";
        }
        const std::vector<WorkSection> s = parseWhatWorks(text);
        EXPECT(s.size() == kWhatWorksMaxSections);
        for (const WorkSection& one : s) EXPECT(one.bullets.size() == kWhatWorksMaxBullets);
    }
    {
        std::string longBullet = "## Works\n- ";
        for (size_t i = 0; i < kWhatWorksMaxBullet; ++i) longBullet += "\xC3\xA9";  // two bytes each: the cut must not split one
        longBullet += "\n";
        const std::vector<WorkSection> s = parseWhatWorks(longBullet);
        EXPECT(s.size() == 1 && s[0].bullets.size() == 1);
        if (s.size() == 1 && s[0].bullets.size() == 1) {
            const std::string& b = s[0].bullets[0];
            EXPECT(b.size() <= kWhatWorksMaxBullet);
            EXPECT(b.size() > 3 && b.compare(b.size() - 3, 3, "...") == 0);
            bool boundaryOk = true;  // every byte before the dots is a whole two-byte pair
            const size_t body = b.size() - 3;
            for (size_t i = 0; i + 1 < body; i += 2) boundaryOk = boundaryOk && static_cast<unsigned char>(b[i]) == 0xC3 && static_cast<unsigned char>(b[i + 1]) == 0xA9;
            EXPECT(boundaryOk && body % 2 == 0);
        }
        const std::string longHeading = "## " + std::string(200, 'H') + "\n- x\n";
        const std::vector<WorkSection> h = parseWhatWorks(longHeading);
        EXPECT(h.size() == 1 && h[0].heading.size() <= kWhatWorksMaxHeading);
        // Text past the file cap is not read: a section that starts after it does not exist.
        std::string big = "## Works\n- first\n" + std::string(kWhatWorksMaxFile, '\n') + "## Late\n- late\n";
        EXPECT(parseWhatWorks(big).size() == 1);
    }

    // The shipped file: three sections, in the order the panel styles them.
#ifdef D1L_WHAT_WORKS_TXT
    {
        std::ifstream in(D1L_WHAT_WORKS_TXT, std::ios::binary);
        EXPECT(in.good());
        std::stringstream ss;
        ss << in.rdbuf();
        const std::vector<WorkSection> s = parseWhatWorks(ss.str());
        EXPECT(s.size() == 3);
        if (s.size() == 3) {
            // The structure, not the bullet counts: a docs update that adds or drops a bullet must not break this.
            EXPECT(s[0].kind == WorkKind::Works && !s[0].bullets.empty());
            EXPECT(s[1].kind == WorkKind::Experimental && !s[1].bullets.empty());
            EXPECT(s[2].kind == WorkKind::NotYet && !s[2].bullets.empty());
            for (const WorkSection& one : s) {
                for (const std::string& b : one.bullets) {
                    EXPECT(!b.empty());
                    EXPECT(b.find("...") == std::string::npos);  // nothing in the file is cut by a cap
                }
            }
        }
    }
#endif

    if (failures == 0) std::printf("what_works_tests: all passed\n");
    return failures == 0 ? 0 : 1;
}
