// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the "What works now" file parser (see d1l/what_works.h).
#include "d1l/what_works.h"

#include <cctype>

namespace d1l {
namespace {

std::string_view trim(std::string_view s) {
    while (!s.empty() && (s.front() == ' ' || s.front() == '\t' || s.front() == '\r')) s.remove_prefix(1);
    while (!s.empty() && (s.back() == ' ' || s.back() == '\t' || s.back() == '\r')) s.remove_suffix(1);
    return s;
}

std::string lower(std::string_view s) {
    std::string out(s);
    for (char& c : out) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return out;
}

// At most `max` bytes, cut so no UTF-8 sequence is split; "..." replaces what was cut.
std::string capped(std::string_view s, size_t max) {
    if (s.size() <= max) return std::string(s);
    size_t n = max > 3 ? max - 3 : 0;
    while (n > 0 && (static_cast<unsigned char>(s[n]) & 0xC0) == 0x80) --n;
    std::string out(s.substr(0, n));
    while (!out.empty() && out.back() == ' ') out.pop_back();
    return out + "...";
}

}  // namespace

WorkKind workKindOf(std::string_view heading) {
    const std::string h = lower(trim(heading));
    if (h == "works") return WorkKind::Works;
    if (h == "experimental") return WorkKind::Experimental;
    if (h == "not yet") return WorkKind::NotYet;
    return WorkKind::Other;
}

std::vector<WorkSection> parseWhatWorks(std::string_view text) {
    if (text.size() >= 3 && text.substr(0, 3) == "\xEF\xBB\xBF") text.remove_prefix(3);
    if (text.size() > kWhatWorksMaxFile) text = text.substr(0, kWhatWorksMaxFile);
    std::vector<WorkSection> out;
    bool keeping = false;  // the current section is one that is kept (not past the section cap)
    while (!text.empty()) {
        const size_t nl = text.find('\n');
        const std::string_view line = trim(nl == std::string_view::npos ? text : text.substr(0, nl));
        text = nl == std::string_view::npos ? std::string_view() : text.substr(nl + 1);
        if (line.empty()) continue;
        if (line.substr(0, 2) == "##") {
            const std::string_view heading = trim(line.substr(2));
            keeping = !heading.empty() && out.size() < kWhatWorksMaxSections;
            if (keeping) {
                WorkSection s;
                s.heading = capped(heading, kWhatWorksMaxHeading);
                s.kind = workKindOf(heading);
                out.push_back(std::move(s));
            }
        } else if (line.front() == '#') {
            continue;  // a comment
        } else if (line.front() == '-' && keeping) {
            const std::string_view bullet = trim(line.substr(1));
            if (!bullet.empty() && out.back().bullets.size() < kWhatWorksMaxBullets) out.back().bullets.push_back(capped(bullet, kWhatWorksMaxBullet));
        }
    }
    std::vector<WorkSection> kept;
    for (WorkSection& s : out) {
        if (!s.bullets.empty()) kept.push_back(std::move(s));
    }
    return kept;
}

}  // namespace d1l
