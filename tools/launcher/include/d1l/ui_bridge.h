// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// D1 Reimagined launcher - typed JSON bridge contract between the Win32 C++ core and the
// WebView2 React UI (DESIGN-WEBVIEW2-UI.md §3). Portable (std only, no Windows calls), unit tested.
//
// Secrets: relay URLs (wss://) and unmasked tester keys (d1t_...) MUST NEVER cross this boundary
// from C++ into JS. Incoming key submissions move one way (setup/save-key) and are never echoed.
#pragma once

#include <cstdint>
#include <string>
#include <string_view>

#include "d1l/hosted.h"

namespace d1l {

enum class BridgePhase { Checking, Updating, Failed, Restarting, Done };
enum class BridgeStep { Download, Verify, Unpack, Install, Restart };

struct UpdateSnapshot {
    BridgePhase phase = BridgePhase::Checking;
    BridgeStep step = BridgeStep::Download;
    std::uint64_t done = 0;
    std::uint64_t total = 0;
    std::string target;
    std::string failure;
};

struct InitSnapshot {
    std::string version;
    std::string releaseLabel;
    bool testerMode = false;
    Servers serversMode = Servers::Hosted;
};

enum class ActionType { Invalid, UiReady, UpdateRetry, WindowClose, OpenExternal };

struct BridgeAction {
    ActionType type = ActionType::Invalid;
    std::string target;  // for OpenExternal ("discord" | "logs-folder" | "data-folder")
    std::string error;   // non-empty when Invalid
};

// Map d1_update phase/step/state values into a redacted bridge UpdateSnapshot.
UpdateSnapshot snapshotFromUpdate(BridgePhase phase, BridgeStep step, std::uint64_t done, std::uint64_t total,
                                  std::string_view target, std::string_view failure);

// True if `text` contains no secret markers (wss:// URLs or full unmasked d1t_... keys).
bool bridgeTextRedacted(std::string_view text);

// Scrubs accidental secret substrings before serializing text to the WebView2 UI.
std::string sanitizeBridgeText(std::string_view raw);

// Serialize HostMessage envelopes as UTF-8 JSON for CoreWebView2::PostWebMessageAsJson.
std::string encodeInitMessage(const InitSnapshot& init);
std::string encodeUpdateStateMessage(const UpdateSnapshot& state);

// Format byte count concisely ("12.4 MB", "850 KB", etc.) for bridge payloads.
std::string formatBridgeBytes(std::uint64_t bytes);

// Parse and strictly validate a ClientAction JSON payload sent from JS via postMessage.
BridgeAction parseClientAction(std::string_view jsonText);

}  // namespace d1l
