// SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner)
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - a session's change to a file of the emulator, undone at the end.
// The lab keeps the deployed emulator's files byte-exact (user/config.json, user/input_config/*.ini), so the
// launcher changes them for one session only: it keeps the original bytes beside the file with their length and
// hash, and puts them back when the session ends (game closed, cancel, error or the job-kill path) or, if the
// launcher was killed, at the next start. Every write is to a temporary name, flushed to disk, then renamed.
// Portable, unit tested.
#pragma once

#include <cstdint>
#include <filesystem>
#include <string>
#include <string_view>

namespace d1l {

// FNV-1a, 64 bit: enough to tell that a file is the original.
std::uint64_t fnv1a(std::string_view bytes);

// `extras` (the kept panel object, d1video.json) without the mouse keys the Settings screen has just changed: look_sensitivity,
// ads_sensitivity and/or invert_y. Text that does not parse is returned as it was.
std::string withoutMouseKeys(std::string_view extras, bool look, bool ads, bool invertY);

// `text` (a config.json) with D1Video.width/height set; every other member and number keeps its value.
// `changed` is false (and `text` returned as it was) when the file already has that size, or when it has no
// D1Video and the size is the default 1920x1080. Empty string and `error` set when `text` is not a JSON object.
std::string withVideoSize(std::string_view text, int width, int height, bool& changed, std::string& error);

// What the F10 panel changed in a session, read from the live config.json against the one the session started with.
struct PanelKept {
    int width = 0, height = 0;  // a changed size that is one of the three valid ones; 0 = nothing to carry
    int fps = -1;                // a changed frame rate as D1_FPS has it (0 = uncapped, 10..1000); -1 = nothing to carry
    std::string extras;          // JSON object text of fov, look_sensitivity, ads_sensitivity, invert_y, stats ("" = nothing)
    std::string summary;         // for the event log ("size 2560x1440, fps 120, fov 85"); "" when nothing is carried
    bool any() const { return width != 0 || fps >= 0 || !extras.empty(); }
};
// Compares the D1Video object of `live` with that of `atStart` (an empty `atStart` is an empty object). False and
// `error` set when either does not parse: nothing is carried then.
bool panelKept(std::string_view live, std::string_view atStart, PanelKept& out, std::string& error);

// `text` (a config.json) with the five panel keys of `extras` (JSON object text, as PanelKept::extras) merged into
// D1Video; invalid members are skipped, every other byte-level member keeps its value. Same contract as withVideoSize.
std::string withPanelSettings(std::string_view text, std::string_view extras, bool& changed, std::string& error);

// Writes `bytes` to `path` through `path.tmp` (flushed to disk) and a rename. False on any failure.
bool writeDurable(const std::filesystem::path& path, std::string_view bytes);
bool readFileBytes(const std::filesystem::path& path, std::string& out);

class FileGuard {
public:
    explicit FileGuard(std::filesystem::path file);

    // The copy kept beside the file while it is changed, and the record of its length and hash.
    std::filesystem::path backupPath() const;
    std::filesystem::path metaPath() const;

    // A backup left by a session that did not end cleanly: put it back, but only if its stored length and hash
    // verify (otherwise the file is left alone, `error` says why, and the backup stays for a person to look at).
    // `recovered` is true when a file was put back (or an added file removed).
    bool recoverStale(std::string& error, bool& recovered);

    // Makes the file hold `newBytes` for this session. The original (or its absence) is recorded first. False,
    // touching nothing, when the file already holds those bytes (`error` empty) or on a failure (`error` set).
    bool apply(std::string_view newBytes, std::string& error);

    // `apply` with the D1Video size set in a config.json. False and `error` empty when no change is needed.
    bool applyVideoSize(int width, int height, std::string& error);

    // `applyVideoSize` and, in the same write, the panel's kept settings (`extras`, "" = none) merged into D1Video.
    bool applyVideo(int width, int height, std::string_view extras, std::string& error);

    // Puts the original bytes back (or removes a file the session added), checks them by length and hash, and
    // removes the backup. True when nothing was applied.
    bool restore(std::string& error);

    bool active() const { return active_; }
    std::uint64_t originalHash() const { return hash_; }

private:
    std::filesystem::path file_;
    std::string original_;
    bool existed_ = false;
    std::uint64_t hash_ = 0;
    std::uint64_t appliedHash_ = 0;
    bool active_ = false;
};

}  // namespace d1l
