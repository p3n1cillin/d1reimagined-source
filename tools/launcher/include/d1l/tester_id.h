// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - the tester id: a short public label the site sends with the relay answer ("tester") and the launcher
// sends back as meta.tester in a bug report, so staff can tell who sent a hosted report. It is not the tester key (d1t_...), which
// is never put in a report. Portable, unit tested.
#pragma once

#include <string>
#include <string_view>

namespace d1l {

// "t" and then exactly 8 lowercase ASCII letters or digits (9 characters), the shape the site accepts. Anything else is not an id.
bool testerIdOk(std::string_view id);
// The line the report shows when the id is sent: "tester id: t........". "" when `id` is not a valid id (nothing is sent then).
std::string testerIdLine(std::string_view id);

}  // namespace d1l
