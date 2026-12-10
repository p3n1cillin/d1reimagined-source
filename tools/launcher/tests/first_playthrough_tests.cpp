// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for what Play starts: the first-playthrough marker, the session rule and the in_world counter. Run: build.ps1 -Test
#include <cstdio>
#include <string>

#include "d1l/first_playthrough.h"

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

    // The marker: one ISO date line. Anything else is "not done", so the first story is offered again.
    EXPECT(firstPlaythroughText(2026, 12, 10) == "2026-12-10\n");
    EXPECT(firstPlaythroughText(2026, 1, 2) == "2026-01-02\n");
    EXPECT(firstPlaythroughDone(firstPlaythroughText(2026, 12, 10)));
    EXPECT(firstPlaythroughDone("2026-12-10"));
    EXPECT(firstPlaythroughDone("\xEF\xBB\xBF\r\n  2026-12-10 \r\nsecond line ignored\n"));
    EXPECT(!firstPlaythroughDone(""));
    EXPECT(!firstPlaythroughDone("\n\n"));
    EXPECT(!firstPlaythroughDone("yesterday"));
    EXPECT(!firstPlaythroughDone("2026-13-10") && !firstPlaythroughDone("2026-12-00") && !firstPlaythroughDone("1999-12-10"));
    EXPECT(!firstPlaythroughDone("2026/12/10") && !firstPlaythroughDone("2026-12-1") && !firstPlaythroughDone("2026-1x-10"));

    // The rule: the first story until the marker is there, Orbit after.
    EXPECT(sessionForPlay(false) == Session::Mission1);
    EXPECT(sessionForPlay(true) == Session::Orbit);
    EXPECT(std::string(playCardText(false)) == "Your first time: A Guardian Rises, then the Tower.");
    EXPECT(std::string(playCardText(true)) == "Sign in to Orbit and choose where to go from the Director.");

    // The Tower is the second in_world of a mission1 session, wherever the log is cut into pieces.
    {
        const std::string line = std::string(kInWorldLine) + "\n";
        const std::string log = "boot\n" + line + "mission runs\n" + line + "tower\n";
        InWorldCounter whole;
        whole.feed(log);
        EXPECT(whole.count() == 2 && whole.reachedTower());
        InWorldCounter one;
        one.feed("boot\n" + line + "mission runs\n");
        EXPECT(one.count() == 1 && !one.reachedTower());
        for (size_t piece : {1u, 3u, 7u, 33u, 34u, 35u, 64u}) {  // every cut, including inside the line
            InWorldCounter c;
            for (size_t at = 0; at < log.size(); at += piece) c.feed(std::string_view(log).substr(at, piece));
            EXPECT(c.count() == 2);
        }
        InWorldCounter other;
        other.feed("Entering state 'activity:initial_slice_set_loading'\nEntering state 'activity:in_world_x'\n");
        EXPECT(other.count() == 0);  // only the exact state line counts (the closing quote is part of it)
    }

    if (failures == 0) std::printf("first_playthrough_tests: all passed\n");
    return failures == 0 ? 0 : 1;
}
