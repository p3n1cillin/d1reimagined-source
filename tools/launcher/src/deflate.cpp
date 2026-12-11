// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Project Tiger launcher - a small deflate compressor for the report zip (see d1l/deflate.h).
#include "d1l/deflate.h"

#include <algorithm>
#include <cstdint>
#include <vector>

namespace d1l {
namespace {

constexpr int kWindow = 32768, kMinMatch = 3, kMaxMatch = 258, kChain = 24, kNice = 128, kHashBits = 15;

constexpr int kLenBase[29] = {3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258};
constexpr int kLenExtra[29] = {0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0};
constexpr int kDistBase[30] = {1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577};
constexpr int kDistExtra[30] = {0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13};

class Bits {
public:
    explicit Bits(std::string& out) : out_(out) {}
    void put(std::uint32_t value, int count) {  // LSB first
        acc_ |= static_cast<std::uint64_t>(value) << n_;
        n_ += count;
        while (n_ >= 8) {
            out_.push_back(static_cast<char>(acc_ & 0xFF));
            acc_ >>= 8;
            n_ -= 8;
        }
    }
    void putCode(std::uint32_t code, int len) {  // Huffman codes go most significant bit first
        std::uint32_t r = 0;
        for (int i = 0; i < len; ++i) r |= ((code >> i) & 1u) << (len - 1 - i);
        put(r, len);
    }
    void flush() {
        if (n_ > 0) out_.push_back(static_cast<char>(acc_ & 0xFF));
        acc_ = 0;
        n_ = 0;
    }

private:
    std::string& out_;
    std::uint64_t acc_ = 0;
    int n_ = 0;
};

void putLiteralOrLength(Bits& b, int sym) {  // the fixed code of a literal/length symbol 0..285
    if (sym < 144) b.putCode(0x30 + sym, 8);
    else if (sym < 256) b.putCode(0x190 + (sym - 144), 9);
    else if (sym < 280) b.putCode(sym - 256, 7);
    else b.putCode(0xC0 + (sym - 280), 8);
}

}  // namespace

std::string deflateRaw(std::string_view in) {
    std::string out;
    out.reserve(in.size() / 4 + 64);
    Bits b(out);
    b.put(1, 1);  // the last block
    b.put(1, 2);  // fixed Huffman codes
    const std::size_t n = in.size();
    const auto* d = reinterpret_cast<const unsigned char*>(in.data());
    std::vector<std::int32_t> head(1u << kHashBits, -1), prev(kWindow, -1);
    const auto hashAt = [&](std::size_t i) { return ((d[i] << 10) ^ (d[i + 1] << 5) ^ d[i + 2]) & ((1u << kHashBits) - 1); };
    const auto insert = [&](std::size_t i) {
        if (i + kMinMatch > n) return;
        const unsigned h = hashAt(i);
        prev[i & (kWindow - 1)] = head[h];
        head[h] = static_cast<std::int32_t>(i);
    };
    std::size_t i = 0;
    while (i < n) {
        int bestLen = 0;
        std::size_t bestDist = 0;
        if (i + kMinMatch <= n) {
            const std::size_t maxLen = std::min<std::size_t>(kMaxMatch, n - i);
            std::int32_t cand = head[hashAt(i)];
            for (int chain = 0; chain < kChain && cand >= 0; ++chain) {
                const std::size_t dist = i - static_cast<std::size_t>(cand);
                if (dist > static_cast<std::size_t>(kWindow)) break;
                std::size_t len = 0;
                while (len < maxLen && d[cand + len] == d[i + len]) ++len;
                if (static_cast<int>(len) > bestLen) {
                    bestLen = static_cast<int>(len);
                    bestDist = dist;
                    if (bestLen >= kNice || len == maxLen) break;
                }
                const std::int32_t next = prev[static_cast<std::size_t>(cand) & (kWindow - 1)];
                if (next >= cand) break;  // a slot overwritten by a newer position: the chain ends
                cand = next;
            }
        }
        if (bestLen >= kMinMatch) {
            int lc = 28;
            while (kLenBase[lc] > bestLen) --lc;
            putLiteralOrLength(b, 257 + lc);
            if (kLenExtra[lc]) b.put(static_cast<std::uint32_t>(bestLen - kLenBase[lc]), kLenExtra[lc]);
            int dc = 29;
            while (kDistBase[dc] > static_cast<int>(bestDist)) --dc;
            b.putCode(static_cast<std::uint32_t>(dc), 5);
            if (kDistExtra[dc]) b.put(static_cast<std::uint32_t>(static_cast<int>(bestDist) - kDistBase[dc]), kDistExtra[dc]);
            for (int k = 0; k < bestLen; ++k) insert(i + k);
            i += static_cast<std::size_t>(bestLen);
        } else {
            putLiteralOrLength(b, d[i]);
            insert(i);
            ++i;
        }
    }
    putLiteralOrLength(b, 256);  // end of block
    b.flush();
    return out;
}

}  // namespace d1l
