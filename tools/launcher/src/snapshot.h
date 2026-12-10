// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe --snapshot: draws every screen with fixed sample data into PNG files and exits. It is how the design is
// reviewed (and checked at several window sizes) without a visible window, a session, a real dump or the user's settings.
#pragma once

#include <windows.h>

#include <string>
#include <vector>

namespace d1snap {

struct Options {
    std::wstring outDir;
    std::wstring termsFile;   // --terms <file>: the terms text the terms screens are drawn from (tools/launcher/terms.txt); empty: a short sample
    struct Size {
        int w = 1280, h = 720;
    };
    std::vector<Size> sizes;  // window sizes at 100% (default one: 1280 x 720)
    float scale = 1.0f;       // the display scale: the PNG is size * scale pixels
};

// Parses "WxH[,WxH...]"; false when malformed.
bool parseSizes(const std::wstring& text, std::vector<Options::Size>& out);

// Draws every screen at every size and writes outDir\<screen>_<W>x<H>[@<scale>x].png. Returns the exit code (0: all written); `log` gets what to print.
int run(HINSTANCE instance, const Options& options, std::string& log);

}  // namespace d1snap
