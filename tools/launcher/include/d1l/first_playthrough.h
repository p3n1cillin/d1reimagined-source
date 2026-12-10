// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - what the one Play button starts. Portable (no OS calls), unit tested.
//
// Interim rule, until the servers serve one unified session: a player who has not yet been through the first story (A Guardian Rises,
// which goes on to the Tower) gets that session; after that every Play signs in to Orbit and the player uses the Director, as in the
// original game, where sign-in always lands in Orbit. "Been through" is a marker file, %APPDATA%\d1reimagined\first-playthrough.txt (one line,
// an ISO date), written when a mission1 session's emulator log shows the client reached the Tower.
#pragma once

#include <string>
#include <string_view>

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

// The client's own state line, written to the emulator's log when it enters a world. A mission1 session enters it twice: the mission's own
// world, then (after the reveal) the Tower. The second one is the Tower.
constexpr const char* kInWorldLine = "Entering state 'activity:in_world'";
constexpr int kTowerInWorldCount = 2;

// Counts kInWorldLine in a log read in pieces (any piece size); a line cut between two pieces is still found.
class InWorldCounter {
public:
    void feed(std::string_view piece);
    int count() const { return count_; }
    bool reachedTower() const { return count_ >= kTowerInWorldCount; }

private:
    std::string carry_;
    int count_ = 0;
};

}  // namespace d1l
