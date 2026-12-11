// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - a small deflate compressor for the report zip (portable, no dependency). Output is a standard raw deflate stream
// (RFC 1951): one block with the fixed Huffman codes, matches found by a hash chain over the 32 KB window. Any zip reader inflates it.
#pragma once

#include <string>
#include <string_view>

namespace d1l {

// The raw deflate stream of `bytes`.
std::string deflateRaw(std::string_view bytes);

}  // namespace d1l
