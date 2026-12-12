// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the Missions & strikes list: activities.tsv parsing, the picker's session request, the This PC rule and the saved pick.
// Run: build.ps1 -Test
#include <cstdio>
#include <fstream>
#include <sstream>
#include <string>

#include "d1l/activities.h"
#include "d1l/session.h"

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

    // Parsing: header, comments, CRLF, a BOM, and the rows that are skipped.
    {
        std::vector<std::string> warnings;
        const std::string text =
            "\xEF\xBB\xBF# comment\r\nindex\tkind\tname\tidentifier\tunlock\tlab\r\n"
            "168\tstory\tThe Dark Within\tact_cosmo_m1_dome_a\t-\twhole-assisted\r\n"
            "\r\n"
            "79\tstrike\tCosmodrome strike (cosmo_portal_2)\tcosmo_portal_2\t-\twhole-assisted\n"
            "12\traid\tVault of Glass\tvenus_raid_1\t128\twhole-assisted\n"
            "x\tstory\tBad index\tid\t-\twhole-assisted\n"
            "0\tstory\tZero\tid\t-\twhole-assisted\n"
            "70000\tstory\tToo big\tid\t-\twhole-assisted\n"
            "5\tpvp\tBad kind\tid\t-\twhole-assisted\n"
            "6\tstory\tToo few\tid\n"
            "7\tstory\tBad lab\tid\t-\tplayed\n"
            "168\tstory\tRepeat\tid\t-\twhole-assisted\n";
        const std::vector<Activity> list = parseActivities(text, &warnings);
        EXPECT(list.size() == 3);
        EXPECT(warnings.size() == 7);
        EXPECT(list[0].index == 168 && list[0].kind == "story" && list[0].name == "The Dark Within" && list[0].identifier == "act_cosmo_m1_dome_a");
        EXPECT(list[0].unlock == "-" && list[0].lab == "whole-assisted");
        EXPECT(std::string(labMarker(list[0])).empty());
        EXPECT(list[1].index == 79 && list[1].name == "Cosmodrome strike (cosmo_portal_2)");
        EXPECT(list[2].index == 12 && list[2].unlock == "128");
        EXPECT(findActivity(list, 79) && !findActivity(list, 80));
        EXPECT(activitiesOfKind(list, "raid").size() == 1 && activitiesOfKind(list, "strike")[0]->index == 79);
        EXPECT(parseActivities("").empty());
    }

    // The committed list: every row parses (no warnings), each kind has entries, the picker's headings, no repeated index.
    {
        std::ifstream in(D1L_ACTIVITIES_TSV, std::ios::binary);
        EXPECT(in.good());
        std::stringstream ss;
        ss << in.rdbuf();
        std::vector<std::string> warnings;
        const std::vector<Activity> list = parseActivities(ss.str(), &warnings);
        EXPECT(warnings.empty());
        EXPECT(!activitiesOfKind(list, "story").empty() && !activitiesOfKind(list, "strike").empty() && !activitiesOfKind(list, "raid").empty());
        EXPECT(activitiesOfKind(list, "story").size() + activitiesOfKind(list, "strike").size() + activitiesOfKind(list, "raid").size() == list.size());
        for (const Activity& a : list) EXPECT((a.lab == "whole-assisted" || a.lab == "untested" || a.lab == "untested-stand-in-start") && !a.identifier.empty());
        EXPECT(activitiesOfKind(list, "story").size() == 45);
        const Activity* u = findActivity(list, 164);
        const Activity* s = findActivity(list, 387);
        const Activity* w = findActivity(list, 168);
        EXPECT(u && s && w);
        if (u && s && w) {
            EXPECT(std::string(labMarker(*u)) == "(untested)");
            EXPECT(std::string(labMarker(*s)) == "(untested, placeholder start)");
            EXPECT(std::string(labMarker(*w)).empty());
        }
        EXPECT(std::string(kindHeading("story")) == "Story" && std::string(kindHeading("strike")) == "Strikes" && std::string(kindHeading("raid")) == "Raids");
    }

    const std::vector<Activity> list = parseActivities(
        "index\tkind\tname\tidentifier\tunlock\tlab\n168\tstory\tThe Dark Within\tact_cosmo_m1_dome_a\t-\twhole-assisted\n");

    // The picker's session request: the mission1 session with -Activity; no activity leaves the command as it was.
    {
        const Command c = sessionCommand(Session::Mission1, "pwsh", "Start-D1Session.ps1", "play-1", "", false, 168);
        EXPECT(c.line() == "pwsh -NoProfile -ExecutionPolicy Bypass -File Start-D1Session.ps1 -Session mission1 -Name play-1 -Activity 168");
        const Command d = sessionCommand(Session::Mission1, "pwsh", "s.ps1", "n", "set.env", true, 168);
        EXPECT(d.words.size() >= 3 && d.words[d.words.size() - 3] == "-Activity" && d.words.back() == "-DryRun");
        const Command plain = sessionCommand(Session::Mission1, "pwsh", "s.ps1", "n", "", false);
        EXPECT(plain.line().find("-Activity") == std::string::npos);
    }

    // This PC greys it out: an activity is allowed only on our servers, with the mission1 session, from the list.
    EXPECT(activityProblem(list, Session::Mission1, true, 168).empty());
    EXPECT(!activityProblem(list, Session::Mission1, false, 168).empty());
    EXPECT(activityProblem(list, Session::Mission1, false, 168).find("only available on our servers") != std::string::npos);
    EXPECT(!activityProblem(list, Session::Orbit, true, 168).empty());
    EXPECT(!activityProblem(list, Session::Tower, true, 168).empty());
    EXPECT(!activityProblem(list, Session::Mission1, true, 169).empty());
    EXPECT(!activityProblem(list, Session::Mission1, true, -1).empty());
    EXPECT(activityProblem(list, Session::Orbit, false, 0).empty());

    // The picker's Play (button, Enter, double-click) needs a listed row: an empty list or an unlisted index starts nothing.
    EXPECT(canPlayActivity(list, 168));
    EXPECT(!canPlayActivity(list, 0) && !canPlayActivity(list, 169));
    EXPECT(!canPlayActivity({}, 168) && !canPlayActivity({}, 0));

    // --activity: digits only.
    {
        int n = 0;
        EXPECT(parseActivityIndex("168", n) && n == 168);
        EXPECT(parseActivityIndex("65535", n) && n == 65535);
        for (const char* bad : {"", "0", "-1", "168abc", "abc", " 5", "5 ", "65536", "123456", "1.5", "+7"}) {
            n = -9;
            EXPECT(!parseActivityIndex(bad, n) && n == -9);
        }
    }

    // The report words and the Discord status.
    EXPECT(sessionWithActivity(Session::Mission1, 168) == "mission1 activity 168");
    EXPECT(sessionWithActivity(Session::Mission1, 0) == "mission1");
    EXPECT(activityStatus(list, 168) == "The Dark Within" && activityStatus(list, 5).empty());

    // The saved pick: the session line stays readable by the old parser; the activity and the last pick are their own lines.
    {
        Session s = Session::Orbit;
        int n = 0;
        const std::string both = formatLastSession(Session::Mission1, 168, 168);
        EXPECT(both == "last_session=mission1\nlast_activity=168\nlast_pick=168\n");
        EXPECT(parseLastSession(both, s) && s == Session::Mission1);
        EXPECT(parseLastActivity(both, n) && n == 168);
        n = 0;
        EXPECT(parseLastPick(both, n) && n == 168);
        EXPECT(formatLastSession(Session::Orbit) == "last_session=orbit\n");
        EXPECT(!parseLastActivity("last_session=orbit\n", n) && !parseLastPick("last_session=orbit\n", n));
        EXPECT(!parseLastActivity("last_activity=abc\n", n) && !parseLastActivity("last_activity=0\n", n) && !parseLastActivity("last_activity=70000\n", n));
        EXPECT(parseLastPick("\xEF\xBB\xBFlast_pick=12\r\n", n) && n == 12);
        EXPECT(parseLastSession("last_session=mission1\nlast_activity=3\n", s));
    }

    if (failures == 0) std::printf("activities_tests: all passed\n");
    return failures == 0 ? 0 : 1;
}
