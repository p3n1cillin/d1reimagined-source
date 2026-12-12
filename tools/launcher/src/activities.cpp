// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
#include "d1l/activities.h"

#include <cstdlib>

namespace d1l {
namespace {

bool knownKind(std::string_view k) { return k == "story" || k == "strike" || k == "raid"; }

bool knownLab(std::string_view l) { return l == "whole-assisted" || l == "untested" || l == "untested-stand-in-start"; }

std::string_view stripped(std::string_view s) {
    while (!s.empty() && (s.front() == ' ' || s.front() == '\r')) s.remove_prefix(1);
    while (!s.empty() && (s.back() == ' ' || s.back() == '\r')) s.remove_suffix(1);
    return s;
}

}  // namespace

std::vector<Activity> parseActivities(std::string_view text, std::vector<std::string>* warnings) {
    std::vector<Activity> out;
    const auto warn = [&](int lineNo, const std::string& what) {
        if (warnings) warnings->push_back("activities.tsv line " + std::to_string(lineNo) + ": " + what);
    };
    if (text.size() >= 3 && text.substr(0, 3) == "\xEF\xBB\xBF") text.remove_prefix(3);
    std::size_t pos = 0;
    int lineNo = 0;
    while (pos <= text.size()) {
        std::size_t end = text.find('\n', pos);
        if (end == std::string_view::npos) end = text.size();
        const std::string_view line = text.substr(pos, end - pos);
        pos = end + 1;
        ++lineNo;
        const std::string_view trimmed = stripped(line);
        if (!trimmed.empty() && trimmed.front() != '#') {
            std::vector<std::string> col;
            std::size_t from = 0;
            const std::string_view row = line.size() && line.back() == '\r' ? line.substr(0, line.size() - 1) : line;
            while (true) {
                const std::size_t tab = row.find('\t', from);
                col.emplace_back(stripped(row.substr(from, tab == std::string_view::npos ? tab : tab - from)));
                if (tab == std::string_view::npos) break;
                from = tab + 1;
            }
            if (col[0] == "index") {
                // the header line
            } else if (col.size() < 6) {
                warn(lineNo, "ignored (needs 6 tab-separated columns)");
            } else {
                char* stop = nullptr;
                const long n = std::strtol(col[0].c_str(), &stop, 10);
                if (col[0].empty() || *stop != '\0' || n < 1 || n > 65535) {
                    warn(lineNo, "ignored (the index must be 1-65535)");
                } else if (!knownKind(col[1])) {
                    warn(lineNo, "ignored (kind must be story, strike or raid)");
                } else if (!knownLab(col[5])) {
                    warn(lineNo, "ignored (lab must be whole-assisted, untested or untested-stand-in-start)");
                } else if (col[2].empty()) {
                    warn(lineNo, "ignored (no name)");
                } else if (findActivity(out, static_cast<int>(n))) {
                    warn(lineNo, "ignored (the index is listed already)");
                } else {
                    out.push_back({static_cast<int>(n), col[1], col[2], col[3], col[4], col[5]});
                }
            }
        }
        if (end == text.size()) break;
    }
    return out;
}

const char* labMarker(const Activity& a) {
    if (a.lab == "untested") return "(untested)";
    if (a.lab == "untested-stand-in-start") return "(untested, placeholder start)";
    return "";
}

const Activity* findActivity(const std::vector<Activity>& list, int index) {
    for (const Activity& a : list) {
        if (a.index == index) return &a;
    }
    return nullptr;
}

bool parseActivityIndex(std::string_view text, int& out) {
    if (text.empty() || text.size() > 5) return false;
    int n = 0;
    for (const char c : text) {
        if (c < '0' || c > '9') return false;
        n = n * 10 + (c - '0');
    }
    if (n < 1 || n > 65535) return false;
    out = n;
    return true;
}

bool canPlayActivity(const std::vector<Activity>& list, int selected) { return findActivity(list, selected) != nullptr; }

std::vector<const Activity*> activitiesOfKind(const std::vector<Activity>& list, std::string_view kind) {
    std::vector<const Activity*> out;
    for (const Activity& a : list) {
        if (a.kind == kind) out.push_back(&a);
    }
    return out;
}

const char* kindHeading(std::string_view kind) {
    if (kind == "story") return "Story";
    if (kind == "strike") return "Strikes";
    if (kind == "raid") return "Raids";
    return "Other";
}

std::string activityProblem(const std::vector<Activity>& list, Session session, bool hosted, int index) {
    if (index == 0) return "";
    if (index < 0) return "the activity index must be a positive number";
    if (session != Session::Mission1) return "an activity can only be started with the Mission 1 session";
    if (!hosted) return "activities are only available on our servers (This PC cannot start them)";
    if (!findActivity(list, index)) return "activity " + std::to_string(index) + " is not in activities.tsv";
    return "";
}

std::string sessionWithActivity(Session session, int index) {
    std::string s = sessionId(session);
    if (index > 0) s += " activity " + std::to_string(index);
    return s;
}

std::string activityStatus(const std::vector<Activity>& list, int index) {
    const Activity* a = findActivity(list, index);
    return a ? a->name : std::string();
}

}  // namespace d1l
