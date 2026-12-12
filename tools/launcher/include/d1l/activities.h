// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the story missions, strikes and raids the "Missions & strikes" tile offers (tools/launcher/activities.tsv).
// Portable (no OS calls), unit tested.
#pragma once

#include <string>
#include <string_view>
#include <vector>

#include "d1l/session.h"

namespace d1l {

struct Activity {
    int index = 0;           // the 56578 activity index: Start-D1Session.ps1 -Activity, the relay client's --activity
    std::string kind;        // "story", "strike" or "raid"
    std::string name;        // what the picker shows
    std::string identifier;  // the game's own name for it
    std::string unlock;      // Taken King flags the hosted set must seed ("-" or empty: none); for the operator, never sent
    std::string lab;         // how the lab played it: "whole-assisted", "untested" or "untested-stand-in-start"
};

// activities.tsv: tab-separated, a header line (index kind name identifier unlock lab), '#' comment lines, blank lines ignored. A row
// that has too few columns, a bad index (not 1-65535), an unknown kind or a repeated index is skipped with a warning (when given).
// An unknown lab value is skipped the same way. A BOM is stripped and CR is ignored, so a file edited on Windows reads the same.
std::vector<Activity> parseActivities(std::string_view text, std::vector<std::string>* warnings = nullptr);

// What the picker shows beside an untested row's name: "" (played in the lab), "(untested)" or "(untested, placeholder start)".
const char* labMarker(const Activity& a);

// The entry with this index, or null.
const Activity* findActivity(const std::vector<Activity>& list, int index);

// An activity index as typed on the command line (--activity): digits only, 1-65535. "168abc", "-1", "0", "" and " 5" are refused.
bool parseActivityIndex(std::string_view text, int& out);

// Whether the picker's Play (button, Enter and double-click alike) may start the selected row: it must be in the list. An empty list or an
// index that is not listed starts nothing (a start with no activity would be plain Mission 1).
bool canPlayActivity(const std::vector<Activity>& list, int selected);

// The picker's groups, in the file's order within each: kind is "story", "strike" or "raid".
std::vector<const Activity*> activitiesOfKind(const std::vector<Activity>& list, std::string_view kind);
const char* kindHeading(std::string_view kind);  // "Story", "Strikes", "Raids"

// Why this activity cannot be started ("" = it can): only the mission1 session carries one, only on our servers, and the index must be in
// the list. 0 means no activity and is always fine. The same rule Start-D1Session.ps1 applies.
std::string activityProblem(const std::vector<Activity>& list, Session session, bool hosted, int index);

// The words the launcher keeps with the session in a report: "mission1" or "mission1 activity 168".
std::string sessionWithActivity(Session session, int index);

// The Discord status line of an activity session: the activity's name.
std::string activityStatus(const std::vector<Activity>& list, int index);

// The note under the picker's list.
constexpr const char* kActivityNote =
    "Experimental. In our lab these were played to the end with a helper that does the fights for it; nobody has played them through by hand "
    "yet. Rows marked untested have not been played to the end in the lab at all. Tell us how far you get. A brand-new Guardian plays A Guardian Rises first (that is where you get your first weapon); the "
    "mission you pick here opens after that.";

}  // namespace d1l
