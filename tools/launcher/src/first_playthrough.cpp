// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - what the one Play button starts (see d1l/first_playthrough.h).
#include "d1l/first_playthrough.h"

#include <cstdio>
#include <cstring>
#include <fstream>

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

void TowerMatcher::line(std::string_view text) {
    if (stage_ >= 3) return;
    const auto has = [&](const char* mark) { return text.find(mark) != std::string_view::npos; };
    const bool hit = stage_ == 0 ? has(kAgrStartMark) : stage_ == 1 ? (has(kTowerStartMark) || has(kRevealStartMark)) : has(kInWorldMark);
    if (hit) ++stage_;  // one stage per line: the next mark must be on a later line
}

void TowerMatcher::feed(std::string_view piece) {
    if (stage_ >= 3) return;
    constexpr size_t kMaxLine = 1u << 20;  // a "line" this long is not a log line: dropped
    while (!piece.empty() && stage_ < 3) {
        const size_t nl = piece.find('\n');
        if (nl == std::string_view::npos) {
            if (carry_.size() + piece.size() <= kMaxLine) carry_.append(piece);
            else carry_.clear();
            return;
        }
        if (carry_.empty()) {
            line(piece.substr(0, nl));
        } else {
            carry_.append(piece.substr(0, nl));
            line(carry_);
            carry_.clear();
        }
        piece.remove_prefix(nl + 1);
    }
}

void TowerMatcher::finish() {
    if (!carry_.empty()) line(carry_);
    carry_.clear();
}

const std::vector<std::string>& runLogFiles() {
    static const std::vector<std::string> files = {"emulator.log", "boot/emulator.log"};
    return files;
}

bool runFolderReachedTower(const std::filesystem::path& runFolder, const std::function<bool(const std::filesystem::path&)>& mayRead) {
    if (runFolder.empty()) return false;
    for (const std::string& rel : runLogFiles()) {
        const std::filesystem::path p = runFolder / std::filesystem::path(rel);
        std::error_code ec;
        if (!std::filesystem::is_regular_file(p, ec) || (mayRead && !mayRead(p))) continue;
        std::ifstream in(p, std::ios::binary);
        if (!in) continue;
        TowerMatcher matcher;
        std::vector<char> buf(1 << 20);
        while (!matcher.reached()) {
            in.read(buf.data(), static_cast<std::streamsize>(buf.size()));
            if (in.gcount() <= 0) break;
            matcher.feed(std::string_view(buf.data(), static_cast<size_t>(in.gcount())));
        }
        matcher.finish();
        if (matcher.reached()) return true;
    }
    return false;
}

bool mayWriteFirstStoryMarker(bool towerSeen, bool alreadyWritten, bool startOverChosen) { return towerSeen && !alreadyWritten && !startOverChosen; }

}  // namespace d1l
