// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
#include "d1l/file_guard.h"

#include <algorithm>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <iterator>
#include <map>
#include <system_error>

#ifdef _WIN32
#include <windows.h>
#else
#include <fcntl.h>
#include <unistd.h>
#endif

#include "d1l/json.h"

namespace d1l {

bool readFileBytes(const std::filesystem::path& p, std::string& out) {
    std::ifstream in(p, std::ios::binary);
    if (!in) return false;
    out.assign(std::istreambuf_iterator<char>(in), std::istreambuf_iterator<char>());
    return true;
}

namespace {

bool writeFlushed(const std::filesystem::path& p, std::string_view bytes) {
#ifdef _WIN32
    HANDLE h = CreateFileW(p.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (h == INVALID_HANDLE_VALUE) return false;
    bool ok = true;
    size_t done = 0;
    while (ok && done < bytes.size()) {
        DWORD put = 0;
        ok = WriteFile(h, bytes.data() + done, static_cast<DWORD>(std::min<size_t>(bytes.size() - done, 1u << 20)), &put, nullptr) && put > 0;
        done += put;
    }
    ok = ok && FlushFileBuffers(h);
    CloseHandle(h);
    return ok;
#else
    const int fd = ::open(p.c_str(), O_WRONLY | O_CREAT | O_TRUNC, 0644);
    if (fd < 0) return false;
    bool ok = true;
    size_t done = 0;
    while (ok && done < bytes.size()) {
        const ssize_t put = ::write(fd, bytes.data() + done, bytes.size() - done);
        ok = put > 0;
        if (ok) done += static_cast<size_t>(put);
    }
    ok = ok && ::fsync(fd) == 0;
    ::close(fd);
    return ok;
#endif
}

// Appends on the path itself (wide on Windows), so a non-ASCII folder never goes through the ANSI code page.
std::filesystem::path sidecar(const std::filesystem::path& p, const char* suffix) {
    std::filesystem::path s = p;
    s += suffix;
    return s;
}

std::map<std::string, std::string> readMeta(const std::filesystem::path& p) {
    std::map<std::string, std::string> m;
    std::string text;
    if (!readFileBytes(p, text)) return m;
    size_t pos = 0;
    while (pos < text.size()) {
        size_t end = text.find('\n', pos);
        if (end == std::string::npos) end = text.size();
        const std::string line = text.substr(pos, end - pos);
        pos = end + 1;
        const size_t eq = line.find('=');
        if (eq != std::string::npos) m[line.substr(0, eq)] = line.substr(eq + 1);
    }
    return m;
}

}  // namespace

bool writeDurable(const std::filesystem::path& path, std::string_view bytes) {
    std::filesystem::path tmp = path;
    tmp += ".tmp";
    if (!writeFlushed(tmp, bytes)) {
        std::error_code ec;
        std::filesystem::remove(tmp, ec);
        return false;
    }
    std::error_code ec;
    std::filesystem::rename(tmp, path, ec);
    if (ec) {
        std::filesystem::remove(tmp, ec);
        return false;
    }
    return true;
}

std::uint64_t fnv1a(std::string_view bytes) {
    std::uint64_t h = 0xcbf29ce484222325ull;
    for (const char c : bytes) h = (h ^ static_cast<unsigned char>(c)) * 0x100000001b3ull;
    return h;
}

std::string withVideoSize(std::string_view text, int width, int height, bool& changed, std::string& error) {
    changed = false;
    std::string_view body = text;
    if (body.size() >= 3 && body.substr(0, 3) == "\xEF\xBB\xBF") body.remove_prefix(3);
    Json root;
    if (!Json::parse(body, root, error)) return {};
    if (!root.isObject()) {
        error = "config.json is not a JSON object";
        return {};
    }
    long long w = 1920, h = 1080;
    if (const Json* video = root.find("D1Video"); video && video->isObject()) {
        if (const Json* jw = video->find("width")) w = jw->asInt(w);
        if (const Json* jh = video->find("height")) h = jh->asInt(h);
    }
    if (w == width && h == height) return std::string(text);
    root["D1Video"]["width"] = Json::number(width);
    root["D1Video"]["height"] = Json::number(height);
    changed = true;
    return root.dump() + "\n";
}

FileGuard::FileGuard(std::filesystem::path file) : file_(std::move(file)) {}

std::filesystem::path FileGuard::backupPath() const { return sidecar(file_, ".d1launcher-backup"); }
std::filesystem::path FileGuard::metaPath() const { return sidecar(file_, ".d1launcher-backup.meta"); }

bool FileGuard::recoverStale(std::string& error, bool& recovered) {
    error.clear();
    recovered = false;
    std::error_code ec;
    if (!std::filesystem::exists(metaPath(), ec) && !std::filesystem::exists(backupPath(), ec)) return true;
    const auto meta = readMeta(metaPath());
    const auto get = [&](const char* k) { const auto it = meta.find(k); return it == meta.end() ? std::string() : it->second; };
    const std::string existed = get("existed");
    if (existed != "0" && existed != "1") {
        error = file_.filename().string() + ": a backup from an earlier session has no valid record; the file was left alone";
        return false;
    }
    if (existed == "0") {
        // The session added the file: remove it only if it is still what the session wrote.
        std::string now;
        if (readFileBytes(file_, now) && std::to_string(fnv1a(now)) != get("applied")) {
            error = file_.filename().string() + ": the file added by an earlier session has changed since; it was left alone";
            return false;
        }
        std::filesystem::remove(file_, ec);
        std::filesystem::remove(metaPath(), ec);
        recovered = true;
        return true;
    }
    std::string saved;
    if (!readFileBytes(backupPath(), saved) || std::to_string(saved.size()) != get("length") || std::to_string(fnv1a(saved)) != get("fnv")) {
        error = file_.filename().string() + ": the backup from an earlier session is partial or does not match its record; the file was left alone";
        return false;
    }
    std::string now;
    if (!writeDurable(file_, saved) || !readFileBytes(file_, now) || now != saved) {
        error = file_.filename().string() + ": the original could not be put back";
        return false;
    }
    std::filesystem::remove(backupPath(), ec);
    std::filesystem::remove(metaPath(), ec);
    recovered = true;
    return true;
}

bool FileGuard::apply(std::string_view newBytes, std::string& error) {
    error.clear();
    if (active_) return false;
    std::string current;
    const bool exists = readFileBytes(file_, current);
    if (exists && current == newBytes) return false;
    const std::string appliedHash = std::to_string(fnv1a(newBytes));
    // The original (or its absence), with its length and hash, goes to disk first; only then is the file written.
    std::string meta = std::string("existed=") + (exists ? "1" : "0") + "\nlength=" + std::to_string(current.size()) +
                       "\nfnv=" + std::to_string(fnv1a(current)) + "\napplied=" + appliedHash + "\n";
    std::error_code ec;
    std::filesystem::create_directories(file_.parent_path(), ec);
    if ((exists && !writeDurable(backupPath(), current)) || !writeDurable(metaPath(), meta)) {
        error = file_.filename().string() + ": the backup could not be written";
        return false;
    }
    existed_ = exists;
    original_ = current;
    hash_ = fnv1a(current);
    appliedHash_ = fnv1a(newBytes);
    if (!writeDurable(file_, newBytes)) {
        error = file_.filename().string() + ": could not be written";
        std::string unused;
        if (exists) writeDurable(file_, original_);
        std::filesystem::remove(backupPath(), ec);
        std::filesystem::remove(metaPath(), ec);
        return false;
    }
    active_ = true;
    return true;
}

bool FileGuard::applyVideoSize(int width, int height, std::string& error) {
    error.clear();
    std::string current;
    std::error_code ec;
    if (!std::filesystem::exists(file_, ec)) {
        // Fresh installs have no user\config.json yet; seed an empty object so FileGuard::apply records existed=0 and removes it on restore.
        current = "{}";
    } else if (!readFileBytes(file_, current)) {
        error = "the emulator's config.json could not be read";
        return false;
    }
    bool changed = false;
    const std::string edited = withVideoSize(current, width, height, changed, error);
    if (!error.empty() || !changed) return false;
    return apply(edited, error);
}

bool FileGuard::restore(std::string& error) {
    error.clear();
    if (!active_) return true;
    std::error_code ec;
    if (!existed_) {
        std::filesystem::remove(file_, ec);
        if (std::filesystem::exists(file_, ec)) {
            error = file_.filename().string() + " (added for the session) could not be removed";
            return false;
        }
    } else {
        std::string now;
        if (!writeDurable(file_, original_) || !readFileBytes(file_, now) || now.size() != original_.size() || fnv1a(now) != hash_ ||
            now != original_) {
            error = file_.filename().string() + " was NOT restored to its original bytes (the copy stays beside it as " +
                    backupPath().filename().string() + ")";
            return false;
        }
    }
    std::filesystem::remove(backupPath(), ec);
    std::filesystem::remove(metaPath(), ec);
    active_ = false;
    return true;
}

}  // namespace d1l
