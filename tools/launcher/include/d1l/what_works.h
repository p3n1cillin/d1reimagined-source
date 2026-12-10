// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - the "What works now" panel of the home screen (tools/launcher/what-works.txt). Portable (no OS
// calls), unit tested. The file is plain text: "## Heading" starts a section, "- text" is a bullet of the section before it,
// a line starting with a single "#" is a comment, anything else is ignored.
#pragma once

#include <string>
#include <string_view>
#include <vector>

namespace d1l {

constexpr size_t kWhatWorksMaxSections = 4;     // sections kept; later ones are dropped
constexpr size_t kWhatWorksMaxBullets = 8;      // bullets kept per section
constexpr size_t kWhatWorksMaxHeading = 40;     // bytes of a heading
constexpr size_t kWhatWorksMaxBullet = 240;     // bytes of a bullet; a longer one is cut (at a UTF-8 boundary) and ends in "..."
constexpr size_t kWhatWorksMaxFile = 16 * 1024; // bytes read from the file; the rest is ignored

enum class WorkKind { Works, Experimental, NotYet, Other };  // how the panel styles the heading

struct WorkSection {
    std::string heading;
    WorkKind kind = WorkKind::Other;
    std::vector<std::string> bullets;
};

// The style of a heading: "Works", "Experimental" and "Not yet" (any case) are the three known ones.
WorkKind workKindOf(std::string_view heading);

// Sections in file order. A bullet before any heading, a section without bullets and empty text are dropped; a BOM is stripped
// and CR is ignored. Everything past the length caps above is dropped, never an error. Empty result: no panel.
std::vector<WorkSection> parseWhatWorks(std::string_view text);

}  // namespace d1l
