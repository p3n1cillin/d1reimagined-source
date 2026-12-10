// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Unit tests for the report zip's deflate: an independent inflater (written here from RFC 1951, fixed and stored blocks, which is what the
// compressor writes) round-trips the streams and the zip members. Run: build.ps1 -Test
#include <cstdint>
#include <cstdio>
#include <string>
#include <vector>

#include "d1l/deflate.h"
#include "d1l/report.h"

namespace {
int failures = 0;
void expect(bool ok, const char* what, int line) {
    if (!ok) {
        std::fprintf(stderr, "FAIL line %d: %s\n", line, what);
        ++failures;
    }
}
#define EXPECT(cond) expect((cond), #cond, __LINE__)

struct In {
    const std::string& s;
    size_t pos = 0;
    int bit = 0;
    bool bad = false;
    unsigned get(int n) {
        unsigned v = 0;
        for (int i = 0; i < n; ++i) {
            if (pos >= s.size()) { bad = true; return 0; }
            v |= ((static_cast<unsigned char>(s[pos]) >> bit) & 1u) << i;
            if (++bit == 8) { bit = 0; ++pos; }
        }
        return v;
    }
    unsigned huff(int len) {  // the next `len` bits as a code, most significant first
        unsigned v = 0;
        for (int i = 0; i < len; ++i) v = (v << 1) | get(1);
        return v;
    }
};

// The fixed literal/length symbol at the reader.
int fixedSymbol(In& in) {
    unsigned v = in.huff(7);
    if (v <= 0x17) return 256 + static_cast<int>(v);
    v = (v << 1) | in.get(1);
    if (v >= 0x30 && v <= 0xBF) return static_cast<int>(v - 0x30);
    if (v >= 0xC0 && v <= 0xC7) return 280 + static_cast<int>(v - 0xC0);
    v = (v << 1) | in.get(1);
    return 144 + static_cast<int>(v - 0x190);
}

bool inflate(const std::string& z, std::string& out) {
    static const int lenBase[29] = {3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258};
    static const int lenExtra[29] = {0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0};
    static const int distBase[30] = {1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577};
    static const int distExtra[30] = {0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13};
    In in{z};
    out.clear();
    for (;;) {
        const unsigned last = in.get(1), type = in.get(2);
        if (type != 1 || in.bad) return false;  // the compressor writes one fixed block
        for (;;) {
            const int sym = fixedSymbol(in);
            if (in.bad) return false;
            if (sym < 256) { out.push_back(static_cast<char>(sym)); continue; }
            if (sym == 256) break;
            const int lc = sym - 257;
            if (lc > 28) return false;
            const int len = lenBase[lc] + static_cast<int>(in.get(lenExtra[lc]));
            const unsigned dc = in.huff(5);
            if (dc > 29) return false;
            const size_t dist = static_cast<size_t>(distBase[dc]) + in.get(distExtra[dc]);
            if (in.bad || dist > out.size()) return false;
            for (int k = 0; k < len; ++k) out.push_back(out[out.size() - dist]);
        }
        if (last) return true;
    }
}

std::string noise(size_t n, std::uint32_t x) {
    std::string t;
    while (t.size() < n) {
        x ^= x << 13; x ^= x >> 17; x ^= x << 5;
        t.push_back(static_cast<char>(x >> 24));
    }
    return t;
}

unsigned le16(const std::string& s, size_t at) { return static_cast<unsigned char>(s[at]) | (static_cast<unsigned char>(s[at + 1]) << 8); }
std::uint32_t le32(const std::string& s, size_t at) { return le16(s, at) | (static_cast<std::uint32_t>(le16(s, at + 2)) << 16); }
}  // namespace

int main() {
    using namespace d1l;

    // The raw stream round-trips: empty, tiny, repetitive, text, every byte value, long runs past the 258 limit, and noise.
    std::string text;
    for (int i = 0; i < 5000; ++i) text += "[Lib.Kernel] <Info> line " + std::to_string(i % 97) + " of the emulator log\n";
    std::string allBytes;
    for (int r = 0; r < 4; ++r)
        for (int c = 0; c < 256; ++c) allBytes.push_back(static_cast<char>(c));
    const std::vector<std::string> samples = {"", "a", "ab", "abc", "abcabcabcabcabc", std::string(100000, 'x'), text, allBytes, noise(70000, 12345u),
                                              noise(40000, 7u) + noise(40000, 7u)};  // a repeat further back than the window start is still correct
    for (const std::string& s : samples) {
        const std::string z = deflateRaw(s);
        std::string back;
        EXPECT(inflate(z, back) && back == s);
    }
    EXPECT(deflateRaw(std::string(100000, 'x')).size() < 1000);
    EXPECT(deflateRaw(text).size() < text.size() / 5);

    // The zip: a repetitive member is deflated (method 8), a tiny one stays stored (method 0); the sizes in both headers and the central
    // directory agree, the member inflates back to its bytes, and zipMemberSize is the size makeZip wrote.
    {
        const std::vector<ReportFile> files = {{"report.txt", "hello\n"}, {"run/emulator.log", text}, {"run/noise.bin", noise(5000, 99u)}};
        const std::string z = makeZip(files);
        size_t at = 0;
        int seen = 0;
        while (at + 30 <= z.size() && le32(z, at) == 0x04034B50u) {
            const unsigned method = le16(z, at + 8);
            const std::uint32_t crc = le32(z, at + 14), csize = le32(z, at + 18), size = le32(z, at + 22);
            const size_t nameLen = le16(z, at + 26), extraLen = le16(z, at + 28);
            const std::string name = z.substr(at + 30, nameLen);
            const std::string data = z.substr(at + 30 + nameLen + extraLen, csize);
            const ReportFile& f = files[static_cast<size_t>(seen)];
            EXPECT(name == f.name && size == f.bytes.size() && crc == crc32(f.bytes));
            EXPECT(csize == zipMemberSize(f.bytes));
            if (method == 8) {
                std::string back;
                EXPECT(inflate(data, back) && back == f.bytes && csize < size);
            } else {
                EXPECT(method == 0 && data == f.bytes && csize == size);
            }
            if (seen == 0 || seen == 2) EXPECT(method == 0);
            if (seen == 1) EXPECT(method == 8);
            at += 30 + nameLen + extraLen + csize;
            ++seen;
        }
        EXPECT(seen == 3);
        EXPECT(z.compare(z.size() - 22, 4, "PK\x05\x06") == 0);
    }

    if (failures == 0) std::printf("deflate_tests: all passed\n");
    return failures == 0 ? 0 : 1;
}
