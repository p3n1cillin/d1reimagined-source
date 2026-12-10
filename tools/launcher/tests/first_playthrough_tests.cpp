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

    // The Tower: (a) AGR asked for (activity_index=164), then (b) the Tower asked for (0xdf283afb, activity_index=1), then (c) the next in_world line.
    // The lines are the real ones from the lab run's log (rev11), alone, with nothing else of that log.
    {
        const std::string prefix = "[Tty] <Info> (job #0/4) logger.cpp:62 log_flush: [stdout] world_controller:";
        const std::string agr = prefix + "activity_manager: 'PRIVATE CURRENT' activity client requesting activity host startup [activity HASH(0x6e0dae89) (activity_index=164, insertion_point_index=-1)][override activity ][reservation count 1].\n";
        const std::string reveal = prefix + "activity_manager: 'PRIVATE CURRENT' activity client requesting activity host startup [activity HASH(0x6eaf0959) (activity_index=165, insertion_point_index=-1)][override activity ][reservation count 1].\n";
        const std::string tower = prefix + "activity_manager: 'PRIVATE CURRENT' activity client requesting activity host startup [activity HASH(0xdf283afb) (activity_index=1, insertion_point_index=-1)][override activity ][reservation count 1].\n";
        const std::string inWorld = prefix + "state_manager: Entering state 'activity:in_world' for reason 'normal_flow'.\n";
        const std::string noise = "[Tty] <Info> something else entirely\n";

        // the whole journey: AGR, in_world, the reveal, in_world, the Tower, in_world: it fires only after the third
        const std::string journey = noise + agr + inWorld + reveal + inWorld + tower + noise + inWorld + noise;
        TowerMatcher whole;
        whole.feed(journey);
        EXPECT(whole.reached());
        for (size_t piece : {1u, 2u, 3u, 7u, 50u, 64u, 199u, 200u, 201u, 1000u}) {  // every cut, including inside a line
            TowerMatcher c;
            for (size_t at = 0; at < journey.size(); at += piece) c.feed(std::string_view(journey).substr(at, piece));
            EXPECT(c.reached());
        }
        // not before the third in_world: up to and including the Tower's own request it has not fired, nor with the in_world of the reveal
        {
            TowerMatcher c;
            c.feed(noise + agr + inWorld + reveal + inWorld + tower);
            EXPECT(!c.reached() && c.stage() == 2);
            c.feed(inWorld);
            EXPECT(c.reached());
        }
        // only 164 and 165, two in_world lines: no fire
        {
            TowerMatcher c;
            c.feed(agr + inWorld + reveal + inWorld + noise);
            EXPECT(!c.reached());
        }
        // a Tower start without a 164 earlier (a Tower session, or a log that starts later): no fire
        {
            TowerMatcher c;
            c.feed(noise + inWorld + tower + inWorld + noise);
            EXPECT(!c.reached());
        }
        // the order matters: the Tower asked for BEFORE 164, then 164 and an in_world: no fire
        {
            TowerMatcher c;
            c.feed(tower + inWorld + agr + inWorld);
            EXPECT(!c.reached());
        }
        // an in_world line straight after 164 (AGR's own) is not the Tower's
        {
            TowerMatcher c;
            c.feed(agr + inWorld + inWorld);
            EXPECT(!c.reached() && c.stage() == 1);
        }
        // a last line without its newline counts once the log has ended; reset starts over
        {
            TowerMatcher c;
            std::string cut = agr + tower + inWorld;
            cut.pop_back();
            c.feed(cut);
            EXPECT(!c.reached());
            c.finish();
            EXPECT(c.reached());
            c.reset();
            EXPECT(!c.reached() && c.stage() == 0);
        }
    }

    if (failures == 0) std::printf("first_playthrough_tests: all passed\n");
    return failures == 0 ? 0 : 1;
}
