// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the "Items (This PC)" button's pure rules (d1l/items_path.h). Run: build.ps1 -Test
#include <cstdio>
#include <cstring>
#include <string>

#include "d1l/items_path.h"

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

    // Where the release keeps its Python and the item manager.
    EXPECT(bundledPythonExe(L"rel") == L"rel\\bin\\python\\pythonw.exe");
    EXPECT(bundledPythonExe(L"rel\\") == L"rel\\bin\\python\\pythonw.exe");
    EXPECT(bundledPythonExe(L"").empty());
    EXPECT(itemManagerScript(L"rel dir x/") == L"rel dir x\\tools\\item_manager\\item_manager.py");
    EXPECT(itemManagerScript(L"").empty());

    // The port: the default unless the variable holds a valid one.
    EXPECT(itemManagerPort(L"") == L"8777");
    EXPECT(itemManagerPort(L"9001") == L"9001");
    EXPECT(itemManagerPort(L"0") == L"8777");
    EXPECT(itemManagerPort(L"65536") == L"8777");
    EXPECT(itemManagerPort(L"65535") == L"65535");
    EXPECT(itemManagerPort(L"80a") == L"8777");
    EXPECT(itemManagerPort(L"123456") == L"8777");
    EXPECT(itemManagerUrl(L"8777") == L"http://127.0.0.1:8777");

    // Both paths are quoted, so a folder with spaces survives.
    EXPECT(itemManagerCommandLine(L"a b\\pythonw.exe", L"a b\\im.py") == L"\"a b\\pythonw.exe\" \"a b\\im.py\"");

    // The button: off on our servers (the store is on the VPS), off without Python or script, otherwise on.
    EXPECT(itemsButton(false, true, true).enabled);
    EXPECT(!itemsButton(true, true, true).enabled);
    EXPECT(std::strstr(itemsButton(true, true, true).tip, "VPS") != nullptr);
    EXPECT(!itemsButton(false, false, true).enabled);
    EXPECT(std::strstr(itemsButton(false, false, true).tip, "Python") != nullptr);
    EXPECT(!itemsButton(false, true, false).enabled);
    EXPECT(std::strstr(itemsButton(false, true, false).tip, "missing") != nullptr);
    EXPECT(itemsButton(true, false, false).enabled == false);  // our servers wins: the tooltip says why first

    // Start with the launcher: needs the setting and a working Items button (so never on our servers, never without Python or script).
    EXPECT(startItemsWithLauncher(true, itemsButton(false, true, true)));
    EXPECT(!startItemsWithLauncher(false, itemsButton(false, true, true)));
    EXPECT(!startItemsWithLauncher(true, itemsButton(true, true, true)));
    EXPECT(!startItemsWithLauncher(true, itemsButton(false, false, true)));
    EXPECT(!startItemsWithLauncher(true, itemsButton(false, true, false)));

    if (failures) return 1;
    std::puts("items_tests: ok");
    return 0;
}
