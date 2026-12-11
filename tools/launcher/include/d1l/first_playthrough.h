// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - what the one Play button starts. Portable (no OS calls), unit tested.
//
// Interim rule, until the servers serve one unified session: a player who has not yet been through the first story (A Guardian Rises,
// which goes on to the Tower) gets that session; after that every Play signs in to Orbit and the player uses the Director, as in the
// original game, where sign-in always lands in Orbit. "Been through" is a marker file, %APPDATA%\d1reimagined\first-playthrough.txt (one line,
// an ISO date), written when a mission1 session's emulator log shows the client reached the Tower.
#pragma once

#include <filesystem>
#include <functional>
#include <string>
#include <string_view>
#include <vector>

#include "d1l/session.h"

namespace d1l {

// The marker's text for a date: "2026-12-10\n".
std::string firstPlaythroughText(int year, int month, int day);
// True when the file's text is a marker: its first non-blank line is a plausible ISO date (year 2000-2999, month 1-12, day 1-31). A missing
// file, an empty one or a damaged one is not: the player is then offered the first story again, which is harmless.
bool firstPlaythroughDone(std::string_view markerText);

// What Play starts: the first story (mission1) until the marker is there, Orbit after.
Session sessionForPlay(bool firstPlaythroughDone);
// The line on the Play card that says which of the two it will do.
const char* playCardText(bool firstPlaythroughDone);

// The Tower, as the emulator's own log shows it. A first story (A Guardian Rises -> the reveal -> the Tower) writes, in ONE log and in this order:
//   (a) the activity client asking for A Guardian Rises:  "... requesting activity host startup [activity HASH(0x6e0dae89) (activity_index=164, ...";
//   (b) later, for the Tower:  "... requesting activity host startup [activity HASH(0xdf283afb) (activity_index=1, ...";
//   (c) the first "Entering state 'activity:in_world'" after (b): the client is in the Tower.
// (The log has three in_world lines on the way, AGR, the reveal cinematic and the Tower; counting them is not the rule.) The substrings are copied from
// lab run 20261108-011722-rev11 (shad_log-at-tower) and checked against ec1.
// On our servers the client never asks for activity 1: after A Guardian Rises it asks for the reveal (activity_index=165) and our servers serve the Tower
// under it, so (b) is accepted as EITHER line, and (c) is then the in_world of the player in the Tower. In the lab flow (reveal 165, then Tower 1) the
// marker therefore fires at the reveal's in_world, one step earlier than at the Tower's: acceptable, A Guardian Rises is finished by then.
constexpr const char* kAgrStartMark = "activity_index=164";
constexpr const char* kTowerStartMark = "requesting activity host startup [activity HASH(0xdf283afb) (activity_index=1,";
// Seen in a tester's 0.1.12 session on our servers, 11 Dec (line order: 164 at 8383, this at 55671, in_world at 56280).
constexpr const char* kRevealStartMark = "requesting activity host startup [activity HASH(0x6eaf0959) (activity_index=165,";
constexpr const char* kInWorldMark = "Entering state 'activity:in_world'";

// Streaming matcher for (a) then (b, the Tower or the reveal line) then (c) over a log read in pieces of any size (a line cut between two pieces is still seen).
// One matcher per log; reset() when the log starts again (it was truncated). A tower start without a 164 line earlier does not fire.
class TowerMatcher {
public:
    void feed(std::string_view piece);
    void finish();  // the log ended: an unterminated last line counts as a line
    bool reached() const { return stage_ >= 3; }
    int stage() const { return stage_; }  // 0 waiting for (a), 1 for (b), 2 for (c), 3 reached
    void reset() { *this = TowerMatcher(); }

private:
    void line(std::string_view text);
    std::string carry_;
    int stage_ = 0;
};

// Where a run's copy of the emulator log is, relative to the run folder the start log names: the contained boot copies shad_log.txt to
// `emulator.log` in its own folder (Start-D1ContainedBoot.ps1); the orbit and tower starts name the folder above it, so it is in `boot/`.
const std::vector<std::string>& runLogFiles();
// True when one of those files (that `mayRead` allows, when given) shows the Tower (TowerMatcher over the whole file, read in pieces).
bool runFolderReachedTower(const std::filesystem::path& runFolder, const std::function<bool(const std::filesystem::path&)>& mayRead = {});

// May a session write the marker now? Only when the Tower was seen, the marker is not written yet, and the player has not chosen "Start over" during this
// session (a session that was running when Start over was confirmed must not bring the marker back).
bool mayWriteFirstStoryMarker(bool towerSeen, bool alreadyWritten, bool startOverChosen);

}  // namespace d1l
