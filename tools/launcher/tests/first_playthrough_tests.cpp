// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for what Play starts: the first-playthrough marker, the session rule and the in_world counter. Run: build.ps1 -Test
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <string>
#include <vector>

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

        // the whole journey in the lab: AGR, in_world, the reveal, in_world, the Tower, in_world. The reveal (165) is accepted as the Tower's start (our servers
        // serve the Tower under it), so it fires at the reveal's in_world, one step before the Tower's own.
        const std::string journey = noise + agr + inWorld + reveal + inWorld + tower + noise + inWorld + noise;
        TowerMatcher whole;
        whole.feed(journey);
        EXPECT(whole.reached());
        for (size_t piece : {1u, 2u, 3u, 7u, 50u, 64u, 199u, 200u, 201u, 1000u}) {  // every cut, including inside a line
            TowerMatcher c;
            for (size_t at = 0; at < journey.size(); at += piece) c.feed(std::string_view(journey).substr(at, piece));
            EXPECT(c.reached());
        }
        // our servers (a tester's 0.1.12 session): 164, in_world, 165 (no activity 1 ever), in_world: it fires at that in_world, not before
        {
            TowerMatcher c;
            c.feed(noise + agr + inWorld + reveal);
            EXPECT(!c.reached() && c.stage() == 2);
            c.feed(noise + inWorld);
            EXPECT(c.reached());
            for (size_t piece : {1u, 5u, 64u, 201u}) {
                TowerMatcher d;
                const std::string ours = agr + inWorld + reveal + inWorld;
                for (size_t at = 0; at < ours.size(); at += piece) d.feed(std::string_view(ours).substr(at, piece));
                EXPECT(d.reached());
            }
        }
        // the lab's Tower path without the reveal line (164, then activity 1, then in_world) still fires at the Tower's in_world
        {
            TowerMatcher c;
            c.feed(noise + agr + inWorld + tower);
            EXPECT(!c.reached() && c.stage() == 2);
            c.feed(inWorld);
            EXPECT(c.reached());
        }
        // 164 and the reveal's request but no in_world after it: no fire
        {
            TowerMatcher c;
            c.feed(agr + inWorld + reveal + noise);
            EXPECT(!c.reached());
        }
        // a reveal request without a 164 earlier: no fire
        {
            TowerMatcher c;
            c.feed(noise + inWorld + reveal + inWorld + noise);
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

    // A run folder with the real layout: the contained boot's own folder holds emulator.log; a start that names the folder above it has boot/emulator.log.
    // (Start-D1ContainedBoot.ps1 copies shad_log.txt to <run>\emulator.log.) The files hold only the Tower lines of the rev11 log.
    {
        namespace fs = std::filesystem;
        const std::string prefix = "[Tty] <Info> (job #0/4) logger.cpp:62 log_flush: [stdout] world_controller:";
        const std::string agr = prefix + "activity_manager: 'PRIVATE CURRENT' activity client requesting activity host startup [activity HASH(0x6e0dae89) (activity_index=164, insertion_point_index=-1)][override activity ][reservation count 1].\n";
        const std::string tower = prefix + "activity_manager: 'PRIVATE CURRENT' activity client requesting activity host startup [activity HASH(0xdf283afb) (activity_index=1, insertion_point_index=-1)][override activity ][reservation count 1].\n";
        const std::string inWorld = prefix + "state_manager: Entering state 'activity:in_world' for reason 'normal_flow'.\n";
        const std::string journey = agr + inWorld + inWorld + tower + inWorld;
        const std::string partial = agr + inWorld + inWorld;

        EXPECT((runLogFiles() == std::vector<std::string>{"emulator.log", "boot/emulator.log"}));
        const fs::path base = fs::temp_directory_path() / "d1l-first-playthrough-test";
        fs::remove_all(base);
        const auto write = [](const fs::path& p, const std::string& text) {
            fs::create_directories(p.parent_path());
            std::ofstream(p, std::ios::binary) << text;
        };
        // the folder the contained boot named: <run>/emulator.log
        write(base / "boot-named" / "emulator.log", journey);
        EXPECT(runFolderReachedTower(base / "boot-named"));
        // the folder above it (the orbit and tower starts): <run>/boot/emulator.log
        write(base / "above" / "boot" / "emulator.log", journey);
        EXPECT(runFolderReachedTower(base / "above"));
        // not the Tower: AGR only, no log at all, an empty folder name
        write(base / "agr-only" / "emulator.log", partial);
        EXPECT(!runFolderReachedTower(base / "agr-only"));
        fs::create_directories(base / "empty");
        EXPECT(!runFolderReachedTower(base / "empty") && !runFolderReachedTower(base / "missing") && !runFolderReachedTower(fs::path()));
        // the first file without the Tower does not hide the second one
        write(base / "both" / "emulator.log", partial);
        write(base / "both" / "boot" / "emulator.log", journey);
        EXPECT(runFolderReachedTower(base / "both"));
        // a large log with the Tower far into it, read in pieces
        write(base / "big" / "emulator.log", agr + std::string(3u << 20, 'x') + "\n" + inWorld + tower + inWorld);
        EXPECT(runFolderReachedTower(base / "big"));
        // the reader's permission hook can refuse a file
        EXPECT(!runFolderReachedTower(base / "boot-named", [](const fs::path&) { return false; }));
        fs::remove_all(base);
    }

    // The marker is not written by a session that was running when "Start over" was confirmed.
    EXPECT(mayWriteFirstStoryMarker(true, false, false));
    EXPECT(!mayWriteFirstStoryMarker(true, false, true));    // Start over chosen during this session
    EXPECT(!mayWriteFirstStoryMarker(true, true, false));    // already written
    EXPECT(!mayWriteFirstStoryMarker(false, false, false));  // the Tower was not seen

    if (failures == 0) std::printf("first_playthrough_tests: all passed\n");
    return failures == 0 ? 0 : 1;
}
