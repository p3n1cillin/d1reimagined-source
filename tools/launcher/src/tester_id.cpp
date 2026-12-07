// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
#include "d1l/tester_id.h"

namespace d1l {

bool testerIdOk(std::string_view id) {
    if (id.size() != 9 || id[0] != 't') return false;
    for (std::size_t i = 1; i < id.size(); ++i) {
        const char c = id[i];
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'z'))) return false;
    }
    return true;
}

std::string testerIdLine(std::string_view id) {
    if (!testerIdOk(id)) return {};
    return "tester id: " + std::string(id);
}

}  // namespace d1l
