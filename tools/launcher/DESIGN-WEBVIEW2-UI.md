<!-- SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# Launcher 0.1.9 UI Redesign: WebView2 + React + shadcn/ui + Tailwind

Status: **Proposed design (before implementation)**

This document defines the architecture, security boundaries, JS-to-C++ bridge, build/CI pipeline, and licensing plan for moving `Destiny.exe` from Dear ImGui / Direct3D 11 (`0.1.8`) to **React + shadcn/ui + Tailwind CSS** rendered inside **Microsoft Edge WebView2** (`0.1.9`), while leaving the C++ core unchanged.

---

## 1. Goals and Non-Goals

### Goals
- Replace the Dear ImGui presentation layer (`home_ui.cpp`, `setup_wizard.cpp`, `destiny_settings.cpp`, `ui_draw.cpp`, `ui_controls.cpp`, `ui_gfx.cpp`) with React + TypeScript + Tailwind CSS + shadcn/ui running inside a Win32 WebView2 surface.
- Keep every non-UI subsystem in C++ untouched in scope and contract:
  - Single-instance mutex (`Local\D1ReimaginedDestinyLauncher`), job objects, `SessionTracker` (`session_track.cpp`), `FileGuard` (`file_guard.cpp`), `Start-D1Session.ps1` invocation, and `--dry-run`.
  - Self-updater state machine (`update.cpp`, `update_win.cpp`), startup `recoverInterruptedSwap()`, and `--updated-from`.
  - Portable domain logic (`d1l_core`: `session.cpp`, `setup.cpp`, `hosted.cpp`, `report.cpp`, `upload.cpp`, `diag.cpp`, `bindings.cpp`).
  - Win32 OS integrations (`hosted_win.cpp`, `bug_report.cpp`, `report_upload.cpp`, `event_log.cpp`, `diag_win.cpp`).
- Preserve 100% of existing accessibility/ergonomics, secret-handling invariants, and offline self-containment (no network fetches for UI assets or fonts).
- Keep all dependencies open source under permissive licences (MIT / ISC / BSD / Apache-2.0 / SIL OFL 1.1) compatible with `GPL-2.0-or-later`.

### Non-Goals
- Changing session boot scripts (`Start-D1Session.ps1`, `tools/ps4_setup/*.ps1`), relay protocols, or report zip schemas.
- Moving any filesystem writes, process spawning, key storage, or WinHTTP calls into JavaScript.
- Shipping a second Chromium/Electron binary (WebView2 uses the OS Evergreen Runtime already present on Windows 10/11).

---

## 2. Host and WebView2 Architecture

### Native Host Window
- `destiny_main.cpp` continues to own the Win32 `HWND`, message loop, DPI awareness, dark titlebar (`DWMWA_USE_IMMERSIVE_DARK_MODE`), single-instance mutex, `WM_CLOSE` guard (`d1_update::closeAllowed()`, `stopEverything()`), and background worker threads.
- A new thin host module (`src/webview_host.h`, `src/webview_host.cpp`) creates an `ICoreWebView2Environment` + `ICoreWebView2Controller` bound to the Win32 client rect (resizing cleanly on `WM_SIZE` / `WM_DPICHANGED`).
- WebView2's user data folder lives under `%LOCALAPPDATA%\d1reimagined\webview2` (non-roaming, excluded from bug-report zips).

### Offline Asset Serving & Lockdown
No local HTTP/WebSocket port is opened for UI assets:
1. **Production (`Destiny.exe`):** Static assets (`index.html`, hashed JS/CSS bundles and self-hosted Inter & Space Grotesk WOFF2 fonts) are embedded in `Destiny.exe` via `RCDATA` or loaded from a read-only build manifest in `.rc` and served through `AddWebResourceRequestedFilter` on a synthetic origin (`https://ui.d1reimagined.local/`). Wait-free memory serving eliminates broken relative paths, localhost port conflicts, and filesystem tampering. Decorative art is omitted; any future functional icon must come from an established, licensed icon set.
2. **Development (`D1_LAUNCHER_UI_DIR` override or dev flag, developer builds only):** Optionally maps a local `dist/` folder for rapid iteration.
3. **Browser Lockdown in Release Builds:**
   - Strict Content-Security-Policy injected on every response: `default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'none'; script-src 'self'; object-src 'none'`. (UI never makes `fetch()` calls; all HTTP goes through C++ WinHTTP.)
   - `AreDevToolsEnabled = FALSE`, `AreDefaultContextMenusEnabled = FALSE`, `IsStatusBarEnabled = FALSE`, `IsZoomControlEnabled = FALSE` in non-debug builds.
   - `NavigationStarting` cancels any navigation away from `https://ui.d1reimagined.local/*`.
   - `NewWindowRequested` cancels popup windows; explicit external actions (such as Discord invite) go through the bridge to C++ `ShellExecuteW`.

### WebView2 Runtime Availability
Windows 11 and modern Windows 10 systems include the Evergreen WebView2 Runtime. If `CreateCoreWebView2EnvironmentWithOptions` fails (`HRESULT_FROM_WIN32(ERROR_FILE_NOT_FOUND)` or runtime too old):
- CLI modes (`--dry-run`, `--report`) still work without WebView2.
- Interactive startup shows a clear `MessageBoxW` naming Microsoft's WebView2 Evergreen Bootstrapper and offering to open the download page.

---

## 3. Typed JS <-> C++ Bridge Protocol

Communication uses WebView2's `window.chrome.webview.postMessage` (JS -> C++) and `ICoreWebView2::PostWebMessageAsJson` (C++ -> JS), validated on both sides with a versioned JSON envelope:

```ts
// C++ -> JS
type HostMessage =
  | { type: "init"; payload: { version: string; releaseLabel: string; testerMode: boolean; serversMode: "hosted" | "local" } }
  | { type: "state/update"; payload: UpdateState }
  | { type: "state/home"; payload: HomeState }
  | { type: "state/setup"; payload: SetupState }
  | { type: "state/settings"; payload: SettingsState }
  | { type: "state/report"; payload: ReportUploadState }
  | { type: "modal/show"; payload: ModalState }
  | { type: "toast/info"; payload: { id: string; text: string } };

// JS -> C++
type ClientAction =
  | { type: "ui/ready" }
  | { type: "home/select-session"; payload: { session: "orbit" | "mission1" | "tower" } }
  | { type: "home/play"; payload: { session: "orbit" | "mission1" | "tower" } }
  | { type: "home/cancel" }
  | { type: "home/set-discord"; payload: { enabled: boolean } }
  | { type: "update/retry" }
  | { type: "setup/open" }
  | { type: "setup/close" }
  | { type: "setup/guided" }
  | { type: "setup/find" }
  | { type: "setup/browse"; payload: { target: "game" | "data" } }
  | { type: "setup/use-candidate"; payload: { path: string } }
  | { type: "setup/run-action"; payload: { action: "prepare" | "network" | "rename-update" | "install-pwsh" | "check" } }
  | { type: "setup/save-key"; payload: { keyText: string } }
  | { type: "setup/switch-servers"; payload: { mode: "hosted" | "local" } }
  | { type: "settings/open" }
  | { type: "settings/save"; payload: SettingsDraft }
  | { type: "settings/close" }
  | { type: "report/save-local" }
  | { type: "report/open-upload"; payload: { kind: "bug" | "crash" } }
  | { type: "report/send"; payload: { kind: "bug" | "crash"; note: string; deferred: boolean } }
  | { type: "modal/action"; payload: { modalId: string; buttonId: number } }
  | { type: "open/external"; payload: { target: "discord" | "logs-folder" | "data-folder" } };
```

### Strict Secret Boundary
- **Relay URL (`wss://...`):** NEVER crosses the bridge into JS. `d1_hosted::fetchRelay` keeps it in C++ memory only and passes it to `Start-D1Session.ps1`'s child environment block.
- **Tester key (`d1t_...`):** Moves in one direction only (`setup/save-key`, `settings/save` if edited) on explicit submit/paste. The React component immediately clears its controlled input/clipboard buffer on send; C++ parses, validates, atomically writes `tester-key.txt`, and wipes temporary strings with `SecureZeroMemory`.
- **What C++ sends back to JS:** Only `keyPresent: boolean`, `keyMasked: string` (all but last 4 chars masked as bullets), and pre-redacted plain-word status/failure text (`hosted.cpp`, `diag.cpp`).

### Threading & State Updates
- All C++ background threads (`runCheckWorker`, `runUpdateWorker`, `setup_wizard` jobs, relay fetch, report packager/uploader) post lightweight Win32 `WM_APP + N` messages to the UI thread (`destiny_main.cpp`), just as today.
- The UI thread builds an immutable state snapshot (coalescing download progress updates to ~10 Hz / 100 ms intervals) and dispatches `PostWebMessageAsJson` on the WebView2 UI thread.
- Every action handler checks current state (`!swapping`, `!busy`, `testerMode`) in C++ before acting; UI disable states are convenience only, never trust boundaries.

---

## 4. Build, Packaging, and CI

### Repository Layout
```text
tools/launcher/
  DESIGN-WEBVIEW2-UI.md
  CMakeLists.txt
  build.ps1
  include/d1l/          # Unchanged pure C++ core
  src/
    destiny_main.cpp    # Window lifecycle, mutex, job object, WebView2 host wiring
    webview_host.{h,cpp}
    ui_bridge.{h,cpp}   # JSON schema encode/decode, unit tested in C++
    ...                 # Existing update_win, hosted_win, setup, bug_report, etc.
  ui/                   # Node/Vite React application
    package.json
    package-lock.json   # Pinned exact versions
    tsconfig.json
    tailwind.config.ts
    components.json     # shadcn/ui config (MIT components copied into src/components/ui)
    src/
      bridge/           # Typed HostMessage / ClientAction contract + mock mode for tests
      screens/          # UpdateScreen, HomeScreen, SetupScreen, SettingsModal, ReportModal
      components/ui/    # Button, Card, Dialog, Input, Progress, Tabs, Badge, Tooltip
```

### Build Flow & Reproducibility
1. **UI build (`tools/launcher/ui`):**
   - `npm ci` (strict lockfile install, no floating versions).
   - `npm run typecheck` (`tsc --noEmit`), `npm test` (Vitest unit tests over pure view state/bridge formatting with mocked bridge messages), `npm run build` (`vite build` -> deterministic static `dist/`).
2. **Native C++ build (`tools/launcher/build.ps1`):**
   - `build.ps1` builds `ui/` when Node is present (or accepts `-UiDist <path>` in split CI jobs), embeds the built assets via generated `.rc` / CMake header resource, compiles `d1l_core`, `destiny_launcher`, and all CTest suites (`launcher_tests`, `bridge_tests`, `update_tests`, etc.), and produces `Destiny.exe`.
   - `WebView2.h` and static `WebView2LoaderStatic.lib` (BSD-3-Clause, Microsoft Edge WebView2 SDK) are linked cleanly with no extra side-by-side DLL required.
3. **Tester Release Packaging (`tools/release/New-TesterRelease.ps1`):**
   - `New-TesterRelease.ps1` runs against committed artifacts only (never ships `node_modules/`). Only the compiled `Destiny.exe` (with embedded `dist/` assets) goes into `D1Reimagined-tester-<version>.zip`, hashed cleanly into `SHA256SUMS.txt` and `RELEASE.txt`.
4. **CI Integration (`.github/workflows/ci.yml`):**
   - Add a `launcher-ui` job (`ubuntu-latest`, Node 22 LTS): runs `npm ci`, `npm run typecheck`, `npm test`, and `npm run build`.
   - Keep `check_pr.py` hygiene checks over `tools/launcher/ui/src/` (no personal paths, no external runtime URLs, SPDX headers where required).

### Visual Regression (`--snapshot`)
Replace ImGui off-screen D3D11 snapshot rendering with headless WebView2 / Playwright screenshot capture fed by deterministic `HostMessage` fixtures (all ~40 existing screens: Update, Home ready/needed/tower-locked, Setup hosted/local/guided, Settings tabs, Report upload, Modals) at `1280x720` so layout diffs remain reviewable without needing a live game dump.

---

## 5. Dependency and Licence Audit

Every dependency in the UI stack is permissively licensed and compatible with `GPL-2.0-or-later`:

| Package | Role | Licence |
|---|---|---|
| `react`, `react-dom` | UI component runtime | MIT |
| `tailwindcss`, `postcss`, `autoprefixer` | Utility CSS build pipeline | MIT |
| `shadcn/ui` components (copied into repo) | Accessible component templates | MIT |
| `@radix-ui/react-*` primitives | Dialog, Tabs, Tooltip, Switch, Progress | MIT |
| `class-variance-authority`, `clsx`, `tailwind-merge` | Component variant styling | Apache-2.0 / MIT |
| `typescript`, `vite`, `@vitejs/plugin-react`, `vitest` | Dev/build/test tooling only (not in output bundle) | Apache-2.0 / MIT |
| Microsoft Edge WebView2 SDK (`WebView2.h`, `WebView2LoaderStatic.lib`) | Native host headers & static loader | BSD-3-Clause |
| Inter & Space Grotesk font families (already in `third_party/`) | UI typography & wordmark | SIL OFL 1.1 |

---

## 6. Phased Migration Plan

1. **Milestone 1 — WebView2 shell, bridge & mandatory Update screen:**
   - Implement `webview_host.{h,cpp}` + `ui_bridge.{h,cpp}` + `bridge_tests.cpp`.
   - Ship React Update screen (`Phase::Updating`) behind a CMake/build flag alongside existing ImGui screens to verify single-instance restart (`--updated-from`), close guard (`closeAllowed()`), and `RCDATA` offline loading.
2. **Milestone 2 — Home, Starting & Waiting screens:**
   - Port tiles (Orbit, Mission 1, Tower locked pill in tester mode), status summary pill, Discord toggle, retry countdowns (exit codes 75 / 76), and modal error dialogs.
3. **Milestone 3 — First-Run Setup, Settings & Bug-Report Dialogs:**
   - Port Setup stepper (both Hosted 3-step and Local 4-step), key paste/masking + "Play on this PC instead (no key needed)" switch, `Games found` selector, Settings (Display / Controls / Keys / Servers), and crash/bug report composer.
4. **Milestone 4 — Cutover & cleanup:**
   - Default `Destiny.exe` exclusively to WebView2, update `snapshot` harness, remove Dear ImGui / D3D11 UI sources, and complete a full two-package update smoke test + lab Orbit/Mission 1 verification before tagging `v0.1.9`.

---

## 7. Implementation Decisions and Remaining Budget

1. **Static WebView2 loader:** Milestone 1 uses `WebView2LoaderStatic.lib`, keeping `Destiny.exe` a single executable without a side-by-side loader DLL (simplifying self-updater swaps).
2. **Embedded `RCDATA`:** Milestone 1 embeds `dist/` inside `Destiny.exe`, keeping the release root clean and preventing partial mismatches between `Destiny.exe` and `ui/` files. The native `webview_host_tests` smoke proves that the embedded production bundle executes and reaches `ui/ready`.
3. **Bundle size & startup latency budget:** Target `dist/` uncompressed < 1 MB and cold WebView2 first paint < 500 ms on Windows 10/11. The initial bundle is about 243 KB uncompressed; first-paint latency still needs a visual timing check, since the bridge-ready smoke is not a paint measurement.
