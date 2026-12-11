// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Destiny.exe - "Send report": the dialog that sends the bug report to the project (opt-in, nothing leaves the PC before Send), the
// WinHTTP call, "Send later" and the quiet retry of saved reports at the next start. The pure parts are d1l/upload.h (tested).
#pragma once

#include <windows.h>

#include <string>
#include <vector>

#include "d1l/setup.h"
#include "imgui.h"

namespace d1_upload {

constexpr UINT kMsgAutoSent = WM_APP + 24;  // posted to the main window: an automatic report was stored (takeAutoSentNote())
constexpr UINT kMsgNotice = WM_APP + 22;  // posted to the main window: the quiet retry has something to say (takeNotice())

// What the report's files are built from (the same inputs as the "Save bug report" zip).
struct Inputs {
    std::wstring root;
    std::string releaseLabel;
    std::vector<d1l::CheckResult> checks;
    std::wstring launcherLog;
    std::vector<std::wstring> runRoots;
};

// Opens the dialog over the home screen. `kind` is "bug" (the button) or "crash" (offered after a start that failed). Builds the
// files that would be sent; sends nothing.
void open(const Inputs& in, const char* kind);
bool isOpen();
// Draws the dialog (between gfxBegin and gfxEnd, inside the full-window ImGui window). True when it needs animation frames.
bool draw(ImVec2 size);
// Snapshots only: fills the dialog with made-up files. stage 0: the form, 1: "The report was sent", 2: the form when the files could not be gathered.
void preview(bool crash, int stage);

// A hosted-server session id for the meta's relay_session (null until one is set; the hosted mode comes later).
void setRelaySession(const std::string& id);
// The tester id of the hosted session just started (from the relay answer); "" for a This PC start. Sent as meta.tester when valid.
void setTesterId(const std::string& id);

// The tester terms are accepted (true) or not: while not, the quiet retry leaves automatic reports and reports holding a play trace unsent.
void setTermsInForce(bool inForce);
// The Settings "Automatic reports" switch: off, the quiet retry leaves queued automatic reports unsent (they stay queued).
void setAutoReportsSwitch(bool on);
// Decline or Withdraw: deletes every queued report that is automatic or holds a play trace (d1l::pendingMaySend); a manual one without a trace stays.
// Returns how many were deleted.
int purgePendingForDecline();

// At start: tries the reports saved by "Send later" once each, in the background, at most 3 attempts per report over the starts.
// Posts kMsgNotice to `notify` when a report was dropped.
void startQuietRetry(HWND notify);
// The window that gets kMsgAutoSent (the main window); set before the first automatic report.
void setNoticeWindow(HWND notify);
// The note for the report just stored ("Report sent (R-XXXXXXXX)"; "" when none).
std::string takeAutoSentNote();
// The one-time message about dropped reports ("" when none).
std::string takeNotice();

// Sends a redacted report automatically in tester mode (`kind` is "crash" or "log").
// When `blocking` is true (normal exit or cancel closing the window), waits up to a bounded timeout for the upload to finish and
// saves to pending-reports on retryable failure (up to d1l::kAutoPendingCap).
void submitAuto(const Inputs& in, const char* kind, const std::string& description, bool blocking = false);
// Waits briefly on launcher shutdown for any in-flight async auto-report to finish.
void waitForAutoSubmit(int maxWaitMs = 5000);

}  // namespace d1_upload
