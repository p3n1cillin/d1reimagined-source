// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - what the one Play button starts (see d1l/first_playthrough.h).
#include "d1l/first_playthrough.h"

#include <cstdio>
#include <cstring>

namespace d1l {

std::string firstPlaythroughText(int year, int month, int day) {
    char buf[32];
    std::snprintf(buf, sizeof buf, "%04d-%02d-%02d\n", year, month, day);
    return buf;
}

bool firstPlaythroughDone(std::string_view text) {
    if (text.size() >= 3 && text.substr(0, 3) == "\xEF\xBB\xBF") text.remove_prefix(3);
    while (!text.empty() && (text.front() == ' ' || text.front() == '\t' || text.front() == '\r' || text.front() == '\n')) text.remove_prefix(1);
    const size_t end = text.find_first_of("\r\n");
    std::string_view line = text.substr(0, end);
    while (!line.empty() && (line.back() == ' ' || line.back() == '\t')) line.remove_suffix(1);
    if (line.size() != 10 || line[4] != '-' || line[7] != '-') return false;
    const auto num = [&](size_t from, size_t n, int& out) {
        out = 0;
        for (size_t i = from; i < from + n; ++i) {
            if (line[i] < '0' || line[i] > '9') return false;
            out = out * 10 + (line[i] - '0');
        }
        return true;
    };
    int y = 0, m = 0, d = 0;
    return num(0, 4, y) && num(5, 2, m) && num(8, 2, d) && y >= 2000 && y <= 2999 && m >= 1 && m <= 12 && d >= 1 && d <= 31;
}

Session sessionForPlay(bool done) { return done ? Session::Orbit : Session::Mission1; }

const char* playCardText(bool done) {
    return done ? "Sign in to Orbit and choose where to go from the Director." : "Your first time: A Guardian Rises, then the Tower.";
}

void InWorldCounter::feed(std::string_view piece) {
    const size_t needle = std::strlen(kInWorldLine);
    std::string joined = carry_;
    joined.append(piece);
    // Occurrences in carry+piece. The carry is at most needle-1 bytes, so none of them was counted before.
    size_t at = 0;
    while ((at = joined.find(kInWorldLine, at)) != std::string::npos) {
        ++count_;
        at += needle;
    }
    carry_ = joined.size() >= needle ? joined.substr(joined.size() - (needle - 1)) : joined;
}

}  // namespace d1l
