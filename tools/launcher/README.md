<!-- SPDX-FileCopyrightText: Copyright 2026 xpbeats00-sudo (Platinum Banner) -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# Destiny.exe: the one-click launcher

A small Windows program that starts Project Tiger the way the lab does, without a console window: the
servers, the emulator and the game, one double-click. It stops everything it started when the game window
closes. It is a front end for this repository's own scripts. It does not replace them, and it does not
change what they check (the contained boot still refuses to start unless the lab network is in place).

It is adapted from the launcher of **Platinum Banner** by
[xpbeats00-sudo](https://github.com/xpbeats00-sudo) (the window, the job object, the game-window watch, the
error dialogs, the key-binding editor and the PowerShell session logic are theirs). See [CREDITS.md](../../CREDITS.md)
and [THIRD_PARTY.md](../../THIRD_PARTY.md). The parts that came from Project Tiger stay GPL-2.0-or-later, and so
does this folder.

## What you need

- The lab set up as in [tools/ps4_setup/README.md](../ps4_setup/README.md): your own 56578 copy, the project's
  shadPS4 fork, `D1_ROOT` (or `%APPDATA%\d1reimagined\paths.json`), and the contained lab network
  (`tools/ps4_setup/d1-lab-net.cmd`, run once by you; see [docs/full-game-test.md](../../docs/full-game-test.md)).
  Destiny.exe changes none of that: no firewall rule, no hosts entry. Destiny.exe never elevates itself; in a tester release the Setup window can start tools\ps4_setup\d1-lab-net.cmd as administrator through Windows' own UAC prompt, only when the tester presses "Set up network (administrator)".
- PowerShell 7 (`pwsh.exe`): the lab scripts start `pwsh` themselves. A tester release carries the official portable
  build in `bin\pwsh\` beside Destiny.exe; `findPwsh()` (`src/win_util.h`) uses `bin\pwsh\pwsh.exe` first and, when it
  does, puts `bin\pwsh` first on Destiny.exe's own `PATH` once at start, so every process it starts finds `pwsh` by
  name. Nothing is written to your user or system environment. Outside a release (no such file) it looks on `PATH`,
  then under `%ProgramFiles%\PowerShell\7`, as before. The pure part is `include/d1l/pwsh_path.h`.
- To build it: the Visual Studio (or Build Tools) C++ workload. Nothing else is installed.

## First run on the hosted servers (the tester release's default)

In tester mode the game plays on the project's hosted servers (the VPS) unless `launcher.env` says `D1_SERVERS=local`
(`d1l::serversFor`, `include/d1l/hosted.h`; a developer checkout is local unless `D1_SERVERS=hosted`). A new tester needs
no network setup, no game-data preparation and no PowerShell install (`bin\pwsh` comes with the release):

1. Unzip, run `Destiny.exe`. **Setup** opens by itself only when something is missing. It shows three steps, **Find your
   game**, **Your tester key** and **Check everything**. With the game found and a key saved it does not open, and the home
   screen opens on **Play**.
2. **Your tester key**: paste the key from `/tester-key` in the Discord (**Paste**, or Ctrl+V into the box; the box hides what
   is typed). The text is trimmed of blanks and quotes, lower case is accepted and raised (`d1t_` stays), and a text that is
   not shaped like a key (`d1t_` and 32 characters of 0-9, A-Z without I, L, O, U) is refused at once with a plain sentence and
   no request (`d1l::parseTesterKey`). A kept key is replaced atomically in `%LOCALAPPDATA%\d1reimagined\tester-key.txt` (one
   line, UTF-8, readable by this Windows user only) and shown with all but its last four characters hidden, with **Change key**.
   **Open Discord** opens `https://d1reimagined.com/discord`. The key is never logged, shown in full after saving, put in a report
   (it is in the report redaction), on a command line or in the environment.
3. The checks are the list `d1-tester-setup.ps1 -Json` returns (first line `{"servers":"hosted"}`; without it the mode is the
   launcher's own rule). Nothing else is listed or offered: **Prepare data** and **Set up network** appear only when the list has
   a `manifest`/`eboot_elf` or `network` check (an older emulator), and an id the launcher does not know is shown as a plain row
   (`relay` is "Server connection program"). Counts such as "9 of 9 checks" are the number of checks returned plus one for the key.
4. **Play** first runs the checks that need no address (PowerShell, leftovers of an earlier start, the game and emulator folders, the
   setup's own checks), so a broken game folder spends no request; the session's `-DryRun` needs the address (it is given it in its
   environment), so it runs after the request. Then it asks `GET https://d1reimagined.com/api/tester/relay` (`Authorization: Bearer <key>`; `src/hosted_win.cpp`, WinHTTP
   with TLS checks, no redirects, the answer read up to 16 KB, off the UI thread; **Cancel** returns to Home). `relay_url` is taken
   only when it starts with `wss://`, is at most 512 characters and has no blanks, quotes or control characters. It is handed to
   `Start-D1Session.ps1` as `D1_LAUNCHER_RELAY_URL` in that child's environment block alone (and to the preflight's `-DryRun`), kept in
   memory for the retries, never in this process' environment, a file, a log or a report (`d1_hosted::childEnvironment`). The answer also carries `tester`, the tester id (`t` and 8 lowercase letters or digits, for example `t0abc1234`); it is kept for the report only when it has exactly that shape, and a missing or odd one never stops the start. It is not the tester key. 401 and
   403 show the server's `message` (untrusted: cleaned and cut at 200 characters) with **Enter key**; 429 and 503 show it, with
   Retry-After in minutes for 429; no connection says "Can't reach d1reimagined.com. Check your internet connection and try again."
5. Exit code 75 (servers full): the Starting screen counts down from 30 s and starts the script again with the same address, until
   Cancel. Exit code 76 (a new key the VPS has not learned): every 15 s for at most 3 minutes, then the key dialog. Neither is a
   crash: no error dialog and no crash-report offer (`d1l::nextRetry`). Cancel during a countdown returns to Home at once.
6. **Settings > Servers** (tester release): "Our servers (recommended)" or "This PC", written as `D1_SERVERS` in `launcher.env`;
   "This PC" needs the one-time network setup and prepared game data (the steps below). The tab also has **Change key**.

## First run on this PC's own servers (local mode)

The tester release is a zip whose root is a snapshot of this repository with `Destiny.exe` at the root, plus
`bin\shadPS4\shadPS4.exe` and `bin\servers\*.exe` (our prebuilt binaries). When `bin\shadPS4\shadPS4.exe` sits next
to `Destiny.exe` the launcher is in **tester mode**. You bring your own PS4 dump of CUSA00219 build 56578; nothing
of the game is in the zip.

1. Unzip anywhere and run `Destiny.exe`. With no game dump set, the **Setup** screen opens by itself and looks for the
   dump (it is also the **Setup** tile and the status pill at the top right of the home screen, to run it again).
   The home screen shows **one** primary button, the next step from the failing checks (`d1l::nextStepFor`):
   **Find your game**, **Prepare game data**, **Set up the network (needs admin once)**, then **Play**.
   **Set up everything** (the big button at the top of Setup) does those steps in order and stops when one needs the tester:
   it finds the game (`-FindGame`), runs **Prepare game data** (`-MakeManifest`), then the network setup (`d1-lab-net.cmd`, one
   Windows administrator prompt), then checks again; a row of four marks (Find your game, Prepare game data, Set up the network,
   Check everything) shows done, running and needs-you. Each step never repeats in one run (`d1l::guidedNext`), so a step that
   did not work stops the run with a plain sentence instead of looping. When every check passes, Setup closes by itself and the
   home screen opens with **Play** focused. Each step also has its own button (**Find my game**, **Prepare data**, **Set up
   network**, **Check again**) and its own **Fix** button on the failing check.
2. **Find my game** runs `d1-tester-setup.ps1 -FindGame -Json` (`tools/ps4_setup/d1-find-game.ps1`): the folder above the
   release, the Desktop, Downloads and Documents, then fixed and removable drives, depth about 3, at most about 20 s, never
   a network or CD drive. It returns `{"candidates":[{"path","title_id","version","region","supported","reason"}],"searched":[...],"timed_out":bool}`.
   One supported candidate fills the **Game dump** box and the checks run; several are listed in the right-hand panel
   ("Use this"); unsupported ones are listed with the region message. A dump chosen with **Browse** is treated the same.
   **Data folder**: where game data and run files go (default `%LOCALAPPDATA%\D1Reimagined`).
   **Game dump**: the `CUSA00219` folder (it holds `eboot.bin`, `sce_sys\param.sfo` and `packages\`), or the folder
   that contains exactly one `CUSA00219` folder. Choosing one writes
   `%APPDATA%\d1reimagined\paths.json`, or the file `D1_PATHS_CONFIG` names as in `tools/ps4_setup/D1Paths.ps1` (`root`, `game`, `shadps4`, `server_bin`; other keys already in it are kept) and runs
   `pwsh -NoProfile -ExecutionPolicy Bypass -File tools\ps4_setup\d1-tester-setup.ps1 -Json`. Each check (pwsh, game, eboot_pin, param_sfo,
   packages, manifest, eboot_elf, emulator, emulator_config, servers, network; an id the launcher does not know is shown as a plain row) is a row: a tick or a cross, what was found, and the fix.
3. **Prepare game data** runs by itself after a supported dump is chosen, when the manifest or eboot_elf check fails (it runs the same script with `-MakeManifest`; it can take a
   while, the window stays responsive). Before it, the data folder's drive is checked: under 1 GB free shows a warning.
4. **Set up the network (needs admin once)** appears when the network check fails. It runs `tools\ps4_setup\d1-lab-net.cmd`
   with the Windows administrator prompt (you approve it), waits, then checks again. Destiny.exe never elevates itself; in a tester release the Setup window can start tools\ps4_setup\d1-lab-net.cmd as administrator through Windows' own UAC prompt, only when the tester presses "Set up network (administrator)".
5. If PowerShell 7 is missing (a tester release carries its own in `bin\pwsh`, so this only happens when running from source or
   when the release is damaged and that folder is gone), the primary button becomes **Install PowerShell 7**. With `winget` on the PC it opens a visible console
   that runs `winget install --id Microsoft.PowerShell -e --source winget` (it may ask a question; a failure keeps the console open
   to read) and, when that console ends, Setup finds `pwsh.exe` again (also under `%ProgramFiles%\PowerShell\7`, which this
   process' PATH does not list yet) and checks everything by itself. Without `winget` it opens the download page (https://aka.ms/powershell)
   and says so. Destiny.exe elevates nothing for this: `winget` asks Windows itself if it needs to.
6. When every row passes, close the Setup screen (Esc) and press **Play** on **Orbit** or **Mission 1** (the last session you
   started is selected next time; it is kept in `%APPDATA%\d1reimagined\launcher-state.txt`). In tester mode
   **The Tower** plays with either servers (Settings > Servers): it runs a short Mission 1 that finishes by itself after a few
   minutes (`lab-agr-quick-only-steps.txt`, as our servers' tower session) and you hold CONTINUE on the rewards screen to go
   to the Tower (#660).
7. **Save bug report** (home screen, and Setup's panel) writes `ProjectTiger-report-<time>.zip` to the Desktop and opens the
   folder. It is meant to be enough to see why a start failed. It holds:
   - `report.txt`: a summary first (release, mode, session, last outcome, the emulator's exit code, seconds until it ended, whether a game
     window was seen), then the launcher label, `RELEASE.txt`, the check results, the list of files and what was left out and why;
   - `system.txt` (`src/diag_win.cpp`, format `d1l/diag.h`): Windows edition, version and build; processor name, cores and threads, AVX, AVX2,
     BMI1/2, F16C, FMA, SSE4.2; memory total, free and commit limit; every graphics adapter (name, vendor and device id, dedicated memory,
     driver version and date, which is the main one); the Vulkan loader and the Visual C++ runtime DLLs with their versions; monitors (size,
     refresh rate, HDR); the release, emulator, data and game folders (drive type, file system, free space, path length, non-ASCII characters,
     inside OneDrive, online-only program files, and for the game folder the count of online-only package files); whether the launcher is elevated; the known `launcher.env` settings; the mode and session. Before a start the launcher also counts the
     game dump's online-only package files (the base's and the update's `packages` folders, as the setup finds them; attributes only, nothing is downloaded; system.txt says "packages folder not found" when there is none); if any are, it logs it and shows a warning on the
     start screen ("N game files are stored online only in OneDrive ... choose Always keep on this device, or move it out of OneDrive"). The
     warning never blocks Play: a package OneDrive fetches while the game reads it can fail the game's own package check.
     Never the computer name, user name, e-mail, serial numbers, network addresses, the list of installed programs or window titles. A fact that
     cannot be read says so and why. It is read on its own thread with a 10 second limit;
   - `windows-events.txt`: from the Windows Application log of the last 14 days (at most 40 newest) the Application Error (1000), Windows Error
     Reporting (1001), Application Hang (1002) and .NET Runtime (1026) records that name our programs (`shadPS4.exe`, `Destiny.exe`, `d1-*.exe`,
     `shadnet-server.exe`, and `pwsh.exe` only from the release folder), with time (UTC), faulting module, exception code and offset; and from the
     System log the display-driver resets (4101, `nvlddmkm`, `amdwddmg`, `amdkmdag`, `igfx`). Other programs' crashes are never included;
   - the run folder's logs and small files (`.log` such as `boot-progress.log`, which times each step before the emulator starts, `.err`, `.console`, and exactly `plan.txt`, `receipt.json`, `listeners.txt`,
     `servers-stopped.txt`, `boot-refused.txt`, `emulator.env`, `server.env`, `server-environment.txt`, `relay-session.txt`, `crash_info.txt`,
     `settings-<name>.env`), the session's `launcher.log` and `<name>.console` (the mission1 sibling folder; both the run folder's own folder and the one above it are searched, and report.txt says when neither holds them), and the two runs before it under `previous-1/` and
     `previous-2/` (only their small files and the last 256 KB of `emulator.log`); the emulator log is whole whenever the report fits;
   - the launcher's own logs: the start log, the previous start log, and the timeline `destiny-launcher-events.log` (and `.prev.log`).
   Anything outside that list is never taken: the name list is an allow-list (`d1l::reportFileAllowed`), and the manifest, ELF, eboot, frames,
   screenshots, `config.json`, `paths.json`, keys, the tester key, the server address, the player store and `launcher-state` are on the exclusion list.
   `%USERPROFILE%` replaces the user's home folder, and likewise %LOCALAPPDATA%, %APPDATA%, %HOMESHARE%, OneDrive, a Desktop, Documents or Downloads moved elsewhere, and the bare user name and computer name (%USERNAME%, %COMPUTERNAME%; in UTF-8 and in the ANSI code page); the tester key and the server address are hidden as `(hidden)` in every file. Only a run folder inside the data folder (or beside paths.json) is read, junctions and links are not followed; otherwise report.txt says the run's logs were left out. Its members are deflated (`src/deflate.cpp`, a standard zip any tool opens). The zip is at most 25 MB as written, compressed: when it is larger the previous runs go first, then the beginnings of the server logs, then the middle of the emulator log (its start and end stay, the gap is marked), then the largest file whole; report.txt names each cut. **Logs folder** and **Data folder** open those folders. Saving a report sends nothing anywhere. `Destiny.exe --report <file.zip>` writes the same report to a file of your choice without opening a window or starting anything.
   How the files are read. A log in UTF-16 (with a byte order mark, or recognised by its zero bytes) is converted to UTF-8, and a UTF-8
   byte order mark is dropped, before anything is hidden. A file read from its end drops its partial first line (up to the first line end,
   else the first blank, else the first 4096 bytes), so a key or a path cut in two is never left half visible. User folders and the PC name
   are also hidden when written with `%5C`, `%2F`, `%3A` or `%20`, as a `file:///` URL or with doubled backslashes. In every log except the
   emulator's own, a ws, wss, http or https URL whose host is not d1reimagined.com, github.com or this PC, and any address with a port, is
   hidden, and so is any bare host that stood in one anywhere in the report (the game's host names in the emulator's logs stay). A file that
   Windows marks online-only (OneDrive and the like) is never opened, not even for its version: report.txt lists it as "online only, not read".
   A bare user name or PC name shorter than 3 characters is only hidden inside a path (as a bare word it would match ordinary text). The names
   of the files in the zip are hidden like their contents. The files are gathered on a worker thread (Save bug report shows a
   message and then the result; the Send dialog shows "Gathering the files..." with Send disabled until they are ready), so the window keeps
   drawing; closing the dialog or the launcher meanwhile is safe.
8. **Send report…** (home screen, next to Save bug report) sends that same report to the project, only after you press **Send**. The dialog has a box for what happened, an optional contact, the list of files that go (one zip, at most 25 MB; if it is larger, the largest logs are left out first and report.txt says so), **Open the zip** to look at exactly what is sent, and this sentence: "Logs can contain details about your PC. User folders and the PC name are replaced before sending. Reports are kept for 90 days, then deleted; quote the report id to have one deleted." With it goes a small JSON `meta` part: launcher version, release and emulator commit (from `RELEASE.txt`), Windows version, CPU, graphics adapter and RAM (through the same redaction as the logs), the last session started, the time, your description and contact, and an install id: a random UUID made once and kept in `%LOCALAPPDATA%/d1reimagined/install-id.txt` (not from any hardware or account); `relay_session` is read from the last run folder's `relay-session.txt` when a hosted-server session wrote one, else null; `tester` is the tester id from that start's relay answer, sent as the last key only for a hosted-server start of this launcher run whose report is about the latest start (a This PC start, or a run folder from an earlier start, sends none, and the key is left out rather than sent empty). The Send dialog shows "tester id: t........" when it is sent, so you see what goes out. The request is `POST https://d1reimagined.com/api/reports` over TLS with the normal certificate checks (WinHTTP, `src/report_upload.cpp`; the pure parts are `include/d1l/upload.h`, tested by `tests/upload_tests.cpp`). On success it shows the report id with a Copy button. After a start that failed the dialog that explains it also offers **Send a crash report…**, which opens the same dialog. When the network or the server is not available, **Send later** keeps the zip and meta in `%LOCALAPPDATA%/d1reimagined/pending-reports/`; the next start tries once, at most 3 attempts per report in all (the first Send counts), then deletes it and says so once. A rejected report (400, 413) is not retried; a rate limit (429) is kept for the next start. Automatic reports (crash, run end) are written to that folder first (attempts 0) and deleted only once the server stores them (201), so a launcher that closes mid-send loses nothing: the next start sends it again. Every report carries a random `upload_uid` (UUID v4, made once and kept in the queued meta, so each retry sends the same one) after `tester`. The emulator's `user\log\d1_crash.txt` is renamed to `d1_crash.previous.txt` when a session starts, so a report only carries a crash from that run; the report never includes the `.previous` file. Nothing is sent except the reports you send with Send and, while the tester terms are accepted, the automatic reports (a failed start, a crash, a session ending); **Withdraw** or the **Automatic reports** switch in Settings turns those off. When an automatic report goes, the home screen shows a small "Report sent (id)" note. The Send dialog lists the files, the play trace and the install id.

The portable logic (dump-folder pick, `paths.json` merge, check-line parsing, plain check labels, tester-mode detection) is in
`src/setup.cpp` and tested by `tests/setup_tests.cpp`; the Setup screen is `src/setup_wizard.cpp`.

## The look

`Destiny.exe` draws its own window (Dear ImGui with the Win32 and Direct3D 11 backends, vendored in
`third_party/imgui/`; Direct3D 11 is needed, the software WARP device is the fallback). It is 1280x720 and
resizable (960x600 at least; the layout scales with the window), per-monitor DPI aware, vsync, and idle it draws
only when something changes (input, the timer, the clock once a minute; about 30 frames a second while a tile
grows or a spinner turns).

- **Design system** (`src/ui_draw.h`, namespaces `ds` and `colour`): one 8 px spacing scale, a type scale (display 56,
  title 40, heading 22, subhead 17, body 16, small 14, caption 13), three control heights (52, 44, 36), three corner radii
  and the colours (white at low alpha over the gradient, cream for the primary action, gold for kickers and fixes). Text is
  placed by the middle of its capital letters (`drawTextMid`, `drawTextCentre`, `drawTextIn`), so labels in buttons, pills,
  tiles, rows and keycaps are optically centred; paragraphs are wrapped and centred by `drawParagraph`. The layout is written for
  1280x720 and scales with the window (960x600 at least, any size and display scale above it).
- **Home**: a dark gradient window. Top: the project logo, "Project Tiger", a pill ("Tester release <version>",
  read from the release's `RELEASE.txt`; "Developer checkout" otherwise), then on the right a status pill ("Setup
  complete" or "Setup needed", from the last setup check; tester release only), the gear (Settings) and the clock.
  Then one large **Play** card with **What works now** beside it (the file `tools/launcher/what-works.txt`, read at start from the release;
  three headings, Works, Experimental, Not yet; a missing file leaves the panel out without a message). Play is the only way into the game
  from the home screen, and it follows the original game's flow (an interim rule until the servers serve one unified session,
  `d1l::sessionForPlay`): until the first story has been through, Play starts **A Guardian Rises, then the Tower** (the mission1 session);
  after that every Play **signs in to Orbit** and the player uses the Director. "Been through" is the marker
  `%APPDATA%\d1reimagined\first-playthrough.txt` (one line, an ISO date), written as soon as the emulator's log shows the Tower, while the game runs
  (the launcher reads the live log every few seconds, only for an emulator of this session that started after the session did; the run folder's copy is checked once more when the game ends).
  The rule (`d1l::TowerMatcher`), within one log and in order: a line with `activity_index=164` (A Guardian Rises asked for), then the Tower asked for
  (`requesting activity host startup [activity HASH(0xdf283afb) (activity_index=1,`), then the next `Entering state 'activity:in_world'`. Counting in_world lines is not the rule: the way there has three. A missing
  or damaged marker means the first story is offered again. **Settings > Servers > Start over as a new Guardian** (after a confirm: "Play will start A Guardian Rises again on this PC. Your Guardian and progress on our servers are kept.") deletes it. There is no button that replays A Guardian Rises on its own, as in the original game: it is played again by creating a new Guardian in an empty character slot, and the Play card says so after the first story. First run, in order: Setup (game data), the account name ("the name other players see, like your PSN name"; on our servers the first Play does not start the game until the servers have a name for the tester: no name opens the Create dialog, and a rate limit, a pause or no connection shows the message with Retry; after the first playthrough Play goes on as before. A This PC session has no name step: its session never takes a name; the tester terms are not a step: the first Play with no answer shows them, in `start()` in `src/destiny_main.cpp`), then Play. The card
  says which one Play will do. Under the cards: **Options**, **Setup** (tester release, with "N of M" once checked), the two report buttons
  (tester release) and **Known issues** (the project's docs/KNOWN-ISSUES.md page in the browser). The command-line starts below
  (`--orbit`, `--mission1`, `--tower`, `--activity`) are unchanged and do not touch the marker rules (a mission1 start does write it). The footer shows the build, the Discord status
  (`D1_DISCORD` in `launcher.env`) and the keys. Keys: Enter plays, Tab walks Play, Options, the status pill and the gear.
- **Setup**: two columns. Left: the first-time-setup text, the primary button (**Set up everything**, **Install PowerShell 7** One more check, added by the launcher itself, looks at the chosen game folder's `sku_config.txt` (the update folder's copy when the dump has one). The game itself checks only the file's first two header words and its signature, so a missing file, or one that does not start with `01 00 00 00 00 00 00 00`, stops a start (row `sku_file`: "sku_config.txt in your game folder is damaged or missing ... a good copy is 440 bytes"). A size other than 440 bytes (the size of the one copy tested), or a file that exists but could not be read, is only a warning row (`sku_size`) that never blocks. No hash is kept. With no paths.json, or none that names a game folder, the row is left out (the script's own game checks already say so). The crash text for a log with `failed to validate signature` gives the same sku_config text; a guest `ud2` trap says "The game stopped itself after an error." There is no automatic relaunch after a crash, so no relaunch limit.
  or **Go to Play**), the four steps, **Game dump** and **Data folder** boxes with Browse buttons, a status line and the four
  single-step buttons. Right: the **Checks** panel: the failing checks first, each with its plain label, one plain sentence, the one
  button that fixes it where the launcher can (Install PowerShell 7, Find my game, Choose folder, Prepare, Set up) and **Details** (what
  the script found and its fix text, with **Copy**); the passing ones below, one line each. Esc or Close leaves it; not while a step is
  running.
- **Starting**: while the files are checked and the game starts, a progress screen with the last status line and
  **Cancel** (the same stop as closing the window).
- **Settings**: three tabs (Display, Controls, Keys) in the same look, opened from the gear or **Options**; **Save** writes the files
  described under "Settings" below, **Cancel** or Esc leaves without saving.
- **Messages**: what used to be Windows message boxes (a start that failed, the bug report written, a step still running) are
  dialogs in the same look, with **Copy details** for the long ones; Enter or Esc presses the main button.

The logo is the typographic "D1" mark in Space Grotesk (`branding/mark-512.png`, embedded by `src/destiny.rc` and drawn as a texture; see [branding/README.md](../../branding/README.md)), and `branding/logo.ico` is the exe, taskbar and window icon.

Fonts (Inter and Space Grotesk, SIL OFL 1.1) are embedded in `Destiny.exe` as resources, so a tester release is still
one exe. Licences and checksums: `third_party/` and [THIRD_PARTY.md](../../THIRD_PARTY.md).

## Build

```powershell
pwsh tools/launcher/build.ps1 -Test
```

It finds Visual Studio with `vswhere`, loads the x64 build environment into that one process, configures
CMake with Ninja (the ones on `PATH`, or the ones Visual Studio ships) and builds at BelowNormal priority.
The result is `tools/launcher/build/Release/bin/Destiny.exe`; `-Test` also builds and runs
`launcher_tests` (the portable core: settings, session commands, key bindings, JSON). `-Config Debug` or
`RelWithDebInfo` builds those instead.

`-Version 0.1.8` stamps the release version into the exe (its user-agent `D1ReimaginedLauncher/0.1.8`, bug reports and log;
CMake variable `D1L_RELEASE_VERSION`, default CMake's placeholder project version). The exe holds the text `D1L-VERSION=<version>`;
`tools/release/New-TesterRelease.ps1` refuses a `-LauncherExe` whose text differs from its `-Version`. The updater reads the installed
version from `RELEASE.txt`, not from the exe, and is unchanged.

The opt-in WebView2 Update screen is milestone 1 of [DESIGN-WEBVIEW2-UI.md](DESIGN-WEBVIEW2-UI.md):

```powershell
pwsh tools/launcher/build.ps1 -Test -WebViewUi
```

That command requires Node.js on `PATH`. It runs `npm ci`, the TypeScript check and Vitest tests in `ui/`, embeds the
production HTML/JS/CSS as resources, and downloads the pinned Microsoft.Web.WebView2 SDK into the ignored
`.generated/` directory. `-UiDist <folder>` uses prebuilt assets instead; `D1L_WEBVIEW2_SDK` or `-WebView2Sdk`
selects an existing SDK package. The default build remains the existing ImGui UI. In the WebView2 build only the
mandatory Update screen changes; all other screens and the Update screen fallback remain ImGui.

`Destiny.exe` finds the repository by looking up from its own folder for `tools/launcher/Start-D1Session.ps1`,
so keep it inside the checkout (or set `D1_REPO` to it). A shortcut works from anywhere.

## Use

| Start | What it runs |
|---|---|
| double-click, then choose | the home screen: the large **Play** card (A Guardian Rises then the Tower the first time, Orbit after), What works now, **Options** (Settings), **Setup** (tester release), the gear |
| `Destiny.exe --orbit` | at once: the geared Guardian at orbit, the Director open |
| `Destiny.exe --mission1` | at once: A Guardian Rises, hand-played |
| `Destiny.exe --tower` | at once: the Tower, by the route lab run ec1 proved |
| `Destiny.exe --dry-run [--orbit \| --mission1 \| --tower]` | prints the exact commands each session would run (all three by default), starts nothing |
| `Destiny.exe --snapshot <folder> [--size WxH[,WxH...]] [--scale 1.0\|1.5]` | draws every screen from fixed sample data into one PNG each (`<screen>_<W>x<H>[@<scale>x].png`) and exits 0; no window is shown, no session starts, and `paths.json`, `launcher.env` and your dump are not read or written. `--size` is the window in pixels at 100% (several, comma separated: `1280x720,960x600,1920x1080`), `--scale` the display scale (the PNG is size x scale pixels). It is how the design is reviewed. |

The sessions, and the scripts behind each (all in `tools/launcher/Start-D1Session.ps1`):

- **orbit**: `tools/ps4_setup/d1-full-game.ps1 -Profile tools/launcher/session-base.env`. That profile is
  `ps4/profiles/full-game.env` (the geared Guardian, vendors, the Activity Host following the launched
  activity, and the gameplay subsystems it switches on: multiplayer and matchmaking, the activity framework,
  social, rewards, the player store, the unlock clock) with the PC client's emulator knobs, so a new full-game
  knob reaches testers by default. It turns off only the script bridge, whose inputs a release folder lacks (node,
  the tiger checkout, the bundle export), and the emulator's measurement knobs; `tests/test_tester_mode.py`
  (`OrbitProfileParity`) names each exclusion. The player store keeps its own default folder. The geared profile is first given its missing completion flags once with
  `tools/ps4_setup/d1-geared-profile-flags.ps1` (so the character screen draws the Guardian); if that cannot be
  built, the stock geared profile is served. The first start builds the servers (cargo on `PATH`), which takes a while.
- **mission1**: `tools/ps4_setup/d1-agr-run.ps1` with `ps4/fixtures/56578/mission/agr-steps-hand-played.txt`, and
  `tools/ps4_setup/d1-agr-postgame-watch.ps1` beside it so the post-game screens fill. Take the pad when the
  mission starts; hold CONTINUE (triangle, about 3 s) at the post-game screens to leave for the Tower. In a tester
  session (a game folder is configured) the script gets `-NoAutoSkip`: it presses no skip key, so the Mars opening, the
  revival and the wake-up cutscenes play until the player skips them (the script only presses X at the title to start).
  Lab runs keep the unattended skips.
- **tower on hosted servers** (tester release, our servers): `Start-D1Session.ps1 -Session tower` takes **mission1's** branch
  (`d1-agr-run.ps1 -Hosted`) with `-RelaySession tower` and mission1's profile (`session-base.env`). The relay's own set for
  "tower" decides what the servers serve; the local schedule, unlock list and world table that branch builds are inputs
  `d1-agr-run.ps1` requires and the hosted servers do not read. No node, tiger or bundle export is needed on the PC.
- **Missions & strikes** (tester release, our servers only; command line only: `--activity <index>`; the home screen no longer has a tile for it):
  `Start-D1Session.ps1 -Session mission1 -Activity <index>`, with the index from `tools/launcher/activities.tsv` (index, kind, name,
  game identifier, unlock flags for the operator, how the lab played it). Valid only with mission1 on hosted servers; else the script
  stops with a message. It passes `-RelayActivity <index>` down to `Start-D1ContainedBoot.ps1`, which gives the relay client
  `--activity <index>`; the Discord status is the activity's name; a bug report's session line reads `mission1 activity <index>`.
  With This PC servers it is refused (a tester release lacks the content export and scripts table).
  A mission picked here has no Orbit to go on to (the Activity Rewards screen's hold-triangle wants it), so the launcher stays reachable while it runs:
  it is minimised, not hidden (taskbar, Alt+Tab), and its Playing screen shows a hint and an **End session** button. That stops the session's
  processes like Cancel does (the job and the tracked process ids, the config files put back) and returns to the menu (#808).
- **tower** (This PC servers, the lab): the route lab run ec1 proved (build 56578, emulator fork d1 b5088541): A Guardian Rises started at its
  last phase, its real scripted completion, the rewards screen, CONTINUE, the reveal (165), Tower North. It is
  `tools/ps4_setup/d1-full-game.ps1` on `ps4/profiles/full-game.env` (the script bridge), with
  `D1_AH_SCRIPTS_START_PHASE=164:6`, `D1_AH_SCRIPTS_LIST_RETRY=0`, `D1_AH_SCRIPTS_START_DELAY=5` and the tutorial
  Guardian served as the lab's `gh2.ps1` serves it. **It needs the full-game profile's inputs**: node, the tiger
  checkout, and the private bundle export (`D1_BUNDLES_DIR`); the start check says which is missing. The start-phase
  activity table is the committed `ps4/fixtures/56578/scripts/activities.txt` with `regions=5:104,6:105` (the bridge's own
  phase-log regions for A Guardian Rises' phases 5 and 6, as in `docs/STATUS.md`) added to its row 164, written to the
  staging folder; if that row is not found the start stops and says so. Cutscenes are skippable as usual; hold CONTINUE
  (triangle, about 3 s) on the rewards screen. **Tower characters (experimental)** in Settings also places the characters of all
  three Tower areas: `tools/ps4_setup/d1-tower-npcs.py` (PR #438) writes the list into a staged copy of the mission folder whose
  `world-table-cine-live.txt` Tower rows name it, and the session adds `D1_AH_WORLD_TABLE` (the staged table) and
  `D1_AH_SENSOR_AUTHORITY=3,1,0`. A checkout without that script says so and does not start.

Each start checks first (the lab's path resolver, then the session's own `-DryRun`) and shows a dialog naming what
is missing: PowerShell, `D1_ROOT`, the emulator, an input file, a running lab. It then runs the session hidden in
a job object with kill-on-close, shows a start window with the last line of the start log, and hides it when the
game window appears. Closing the game window ends the job: every server, helper and the emulator it started. Closing
the start window or pressing Cancel does the same, and so does the launcher being killed.
The log is `%LOCALAPPDATA%\d1reimagined\destiny-launcher.log`; the lab's own run folders hold the rest.
Before a start truncates the log, the previous one is kept as `destiny-launcher.prev.log` when it named a run folder (one
generation; a start that got nowhere does not push it out). The bug report takes the run folder from the current log, else from
the previous one, says which in `report.txt`, and includes both logs. Every session script says its run folder as soon as it
is known (`run folder: <path> (manifest.json ...`: the report reads up to ` (manifest.json`); mission1 says the contained
boot's own folder once it exists (not earlier: a start that fails in its first seconds names no run, so it does not replace the
previous run's log). `relay-session.txt` is read beside the logs or in `boot\`; the report's relay_session comes only from the
current log's run, and one found through the previous log is named in `report.txt` as the previous run's. While the run has no `emulator.log` (the boot copies it when it ends), the report adds the tail of
`<emulator folder>\user\log\shad_log.txt` as `emulator/shad_log.txt`, only from the emulator folder the launcher resolved (a link
is never followed; unknown folder: left out, with a note). A shadPS4.exe outside the session's job is taken as the session's only
when its full path is the configured emulator's and it started after the session did; it is then ended with the session (path
and start time re-checked) and one line goes to `destiny-launcher-events.log`. Programs of the session that Windows took out of the
job (a Microsoft Store PowerShell's children) are found by parentage: every process started by the script, by a job member or by
an already exited one of them, created after the session started, is held by handle and ended by that handle, never by name, when
the session ends (servers first, the emulator last); an event-log line names them. In tester mode the Starting screen has
**Save bug report** next to Cancel; it does not stop the session.

## Tester terms and the play trace

A tester release asks about its terms (`tools/launcher/terms.txt`; read them there or in the launcher, they are the text that counts) the first
time you press Play (and again when the terms change). The terms never lock Play: **Accept** turns on the recording and the automatic reports, and **Don't accept**
turns it all off and Play goes ahead either way. Settings -> Servers has an **Automatic reports** switch (on by default while the terms are accepted)
that turns just the automatic reports off; **Withdraw** turns off the play trace and the automatic reports. Accepting turns on:

- **A play trace** of every session (Orbit, Mission 1, the Tower, on our servers and on This PC): your pad, keyboard and mouse input as the game
  receives it, where your Guardian is and which way it faces, and which screen or activity you are in with timings, frame rate and hitches. Nothing
  outside the game window. The emulator writes `playtrace.txt` when `D1_PLAYTRACE=<path>` is set; the launcher sets it for each session (Orbit and
  the Tower into the run folder beside the emulator log, Mission 1 into its session folder) exactly while the terms are accepted
  (`Start-D1Session.ps1 -PlayTrace`).
- **Automatic reports** at the end of a session and on a crash, with the trace in the report: `playtrace.txt` is on the report allow-list,
  deflated like the other files; when the report would pass the upload limit the trace is the first thing cut (its first 2 MB and last 8 MB stay,
  with the line `E <t> note trimmed <n> bytes` between them, where t is the last time in the kept start so the trace stays in time order). A
trace over 10 MB is always cut that way when it is read for a report, whatever the zip size. **Save bug report** includes the newest session's trace too.
  Logs, system details and the trace are kept for 90 days, then deleted.

**Not accepting is the opt-out, and the game stays playable.** With no answer, **Don't accept** or **Withdraw**, no `D1_PLAYTRACE` is set, nothing is
sent automatically, and a report you save or send by hand has no play trace in it (the report itself is still allowed: you chose to send it). The
answer is stored in `%APPDATA%/d1reimagined/launcher-state.txt`: `terms_accepted_version=<version>` and `terms_accepted_utc`, or
`terms_declined_version=<version>` and `terms_declined_utc`; writing one pair removes the other (the latest decision wins), and a decision counts
only while its version equals the `version` line of `terms.txt`, so a changed version asks again. **Settings > Servers > Tester terms** has **Read**
(with **Accept** while they are not accepted) and **Withdraw** (it asks first, and is a decline). Withdrawing takes effect from the next Play:
a session that is already running keeps its trace. On a decline or withdraw the queued automatic reports and any queued report that holds a play
trace are deleted; a queued report you sent by hand without a trace stays and is still sent. At each start the quiet retry sends an automatic
report (or one with a trace) only while the terms are accepted. The lab (a developer checkout) is never asked and records nothing unless a
`D1_PLAYTRACE` setting asks.
`Destiny.exe --snapshot <folder> --terms <terms.txt>` draws the terms screens from that file.

## Settings

The Settings screen writes `%APPDATA%/d1reimagined/launcher.env`, next to the lab's `paths.json`: one
`D1_KEY=VALUE` line per emulator knob (an empty value unsets the knob), and these launcher-only keys,
`D1_LAUNCHER_WIDTH`, `D1_LAUNCHER_HEIGHT` (the render size), `D1_LAUNCHER_TOWER_NPCS`, `D1_LAUNCHER_FPS60` and `D1_LAUNCHER_START_ITEMS`, which are not passed on.
`D1_LAUNCHER_START_ITEMS=1` ("Start the item manager with the launcher", off by default) starts the item manager when the launcher starts, the way the Items (This PC) button does (bundled Python, no console, stopped when the launcher exits) but without a message box and without opening the page again when it is already up. It only acts where the Items button is on: This PC, with the bundled Python and the item manager present; on our servers it does nothing.
`D1_LAUNCHER_FPS60=1` ("Frame rate above 30 (experimental)", off by default) swaps the session's client patch for the 60 Hz engine clock one,
`ps4/patches/CUSA00219-56578-lab-orbit-60hz.xml` (`launch:CLIENT_PATCH` for orbit and tower, `-ClientPatch` for mission1); without it the stock 30 Hz clock runs,
because above 30 the first mission's Breach to Divide transition crashes (#662). 
`Start-D1Session.ps1` gives the emulator knobs to `d1-full-game.ps1` as the optional (`?`) lines of a generated
profile that includes the session's own, so an emulator build that lacks a knob drops it and reports it instead of
refusing to start; the mission1 session sets them as environment variables of the emulator. Nothing else is stored.
The knob names are the fork's (`d1/README.md`, `d1/PC-CONTROLS.md`).

| Setting | Knob | Notes |
|---|---|---|
| Render size (1920x1080, 2560x1440, 3840x2160) | `D1_VIDEO=1` (at every size, so F10 opens the D1 Video panel at 1920x1080 too) with `D1_LAUNCHER_WIDTH`/`HEIGHT`, applied as `D1Video.width`/`height` in the emulator's `user/config.json` **for one session** | The fork's D1 Video controls read the size from `D1Video`; the lab keeps them off (`D1_VIDEO=0`). When the size in `config.json` differs from the one chosen, the launcher saves the original `config.json` bytes beside it (`config.json.d1launcher-backup`), writes the size, and when the session ends (game closed, Cancel, an error, the job kill) waits for the emulator to be gone and puts the original bytes back, checking the hash. If the launcher itself is killed, the backup is restored at the next start. The chosen size is always checked, 1920x1080 included: `config.json` is edited (and restored) only when its `D1Video` size differs from it, so a size the panel saved never beats the Settings choice, and with no size saved at 1920x1080 it is never touched. At 1920x1080 a `config.json` the launcher cannot read or parse (empty, cut short, edited by hand) is left as it is, with a note in the launcher's event log, and the game starts; at another size it stops the start with the reason. `D1_VIDEO` in `launcher.env` is ignored for launcher sessions (always on). The frame rate is not written to `config.json`: the emulator takes `D1_FPS` over a rate saved there, so the Settings choice wins. Changes made in the F10 panel are kept for the next start: when a session ends, before `config.json` is put back, the launcher writes a changed size and frame rate to `launcher.env` (the Settings values, so a later Settings change still wins) and the field of view, look and aim sensitivity, invert Y and stats mode to `%APPDATA%/d1reimagined/d1video.json`, which the next start merges into `D1Video` with the size. A `config.json` that does not parse carries nothing over. A look or aim sensitivity or invert Y changed in the Settings screen replaces the kept value. If the game or the PC is killed mid-session, that session's panel changes are not kept. |
| Window mode | `D1_FULLSCREEN` = `off`, `borderless`, `exclusive` (unset: the emulator's own setting) | |
| Frame rate target | `D1_FPS` (no line or empty: the session's default, 60; `0`: uncapped; Settings writes no line for Default and an empty `D1_FPS=` is skipped, unlike other knobs where empty unsets) | |
| Show the frame rate | `D1_OVERLAY=1` | |
| Keep game speed | `D1_FPS_FAST_GUARD` (`1` or `2`) and `D1_FPS_FLOOR` (10 to 60) | The guard from `d1/README.md`: `2` keeps game time at real time without lowering the frame rate. |
| The PC layout | `D1_PC_LAYOUT=1` with `D1_MOUSE_CURSOR`, `D1_MOUSE_BUTTONS`, `D1_MOUSE_LOOK`, `D1_PAD_KEEP_KEYBOARD` | Off unsets all five. |
| Keyboard keys in the game's prompts | `D1_KBM_PROMPTS=1` | Experimental in the fork. |
| F10 test teleport | `D1_TELEPORT=1` | Testing only: Teleport forward in the F10 panel (#671). |
| Look and aim sensitivity, invert look | `D1_MOUSE_LOOK_SENS`, `D1_MOUSE_ADS_SENS`, `D1_MOUSE_INVERT_Y=1` | Empty is the fork's default. |
| Discord status | `D1_DISCORD` (set to `1` by every session; `0` in `launcher.env` turns it off), `D1_DISCORD_STATE` (the state line, up to 127 bytes; the session sets "In orbit", "A Guardian Rises" or "The Tower"; a value in `launcher.env` wins), `D1_DISCORD_APP_ID` (optional, 17 to 20 digits: another Discord application), `D1_DISCORD_STATUS_FILE` (optional path for the servers' live activity status; empty disables it) | Discord rich presence from the emulator, with the image `branding/mark-512.png` (rendered by `tools/branding/render-mark.py` from the geometry of `branding/logo.svg`). The header line reads "Playing <Discord application name>": since fork `d1` 45029954 (tester build 0.1.3) the emulator's default application is the project's own, so it reads "Playing Project Tiger" (older builds used shadPS4's); `D1_DISCORD_APP_ID` picks another application. The local servers and emulator use the same status-file override. Discord's activity sharing (User Settings, Activity Privacy) must be on. An emulator build without these knobs ignores them. **Settings -> Display -> Show what I'm playing in Discord** (default on) writes `D1_LAUNCHER_DISCORD=0` when off, which the session reads (`Start-D1Session.ps1`); a `D1_DISCORD=0` already in `launcher.env` still turns it off. |
| Key bindings | `%APPDATA%/d1reimagined/input/d1-pc.ini` and `d1-kbm-prompts.ini` (the launcher's own copies), applied to the emulator's `user/input_config` for the session | The files the fork reads (F8 reloads them in game). Nothing is stored in the emulator's folder: at the start of a session the launcher copies your two files into `user/input_config` only if they differ from what is there, after saving the originals (or the fact that a file was absent) beside them, and puts the originals back byte for byte when the session ends. Back at the default keys, your copies are removed and the emulator's files are never touched. Esc, F2-F12, Delete, keypad + and - cannot be bound (the emulator's own hotkeys). |

The emulator's folder is where `tools/ps4_setup/D1Paths.ps1 ShadPS4` puts it. The fork's `d1/README.md` lists `D1_OVERLAY`,
`D1_FULLSCREEN`, `D1_FPS_FAST_GUARD` and `D1_FPS_FLOOR`; an older emulator build drops any it lacks.

## Hosted servers

Outside a tester release every session starts the game's servers on this PC (a tester release plays on the hosted servers by default, see above). With `D1_SERVERS=hosted` in `launcher.env` it starts the
local `d1-relay client` instead (`bin/servers/d1-relay.exe` in the release), which carries the game's traffic to the hosted
servers; the emulator side is the same (the D1 Lab adapter, the hosts redirects, the firewall scope, the emulator config).
No `shadnet-server`, `d1-responder`, `d1-activity-host`, script host or `d1-oracle` is started.

| Key or file | Meaning |
|---|---|
| `D1_SERVERS` | `local` (also missing or empty) or `hosted`; anything else stops the session before it starts. Not an emulator knob. |
| `D1_RELAY_URL` | The relay's `wss://` address (the launcher gives it as `D1_LAUNCHER_RELAY_URL` in the child environment, which wins; this line is the older way). No default; hosted with none set stops with "Hosted servers: no relay address set." |
| `%LOCALAPPDATA%\d1reimagined\tester-key.txt` | One line, the tester key (from `/tester-key` in the Discord). Missing or empty stops with "Hosted servers: no tester key." The session never prints, logs or copies it: the relay gets the file's path (`--key-file`). |
| `%LOCALAPPDATA%\d1reimagined\install-id.txt` | One lowercase UUIDv4 line. Made on the first hosted start and kept; a missing or invalid file is replaced. A `-DryRun` makes none. |

`Start-D1Session.ps1` passes these to `d1-full-game.ps1` (`launch:HOSTED=1`, `RELAY_KEY_FILE`,
`RELAY_INSTALL_ID`, `RELAY_RELEASE`, `RELAY_SESSION`; the relay's address is not among them: it travels in the child environment only, as
`D1_LAUNCHER_RELAY_URL`, which the boot reads and removes before anything starts), which starts `Start-D1ContainedBoot.ps1 -Hosted`. After the usual containment checks the
boot starts `d1-relay.exe client --url <D1_RELAY_URL> --key-file <tester-key.txt> --install-id <uuid> --release <version from RELEASE.txt, or ""> --session <orbit|mission1|tower>`
with its output in `relay.log` and `relay.err.log` of the run's `boot` folder, and waits up to 300 s for the line
`d1-relay: ready session=<s> slot=<n>`. On that line it writes the session id to `relay-session.txt` (and the process id to
`relay.pid`) and starts the emulator. A `d1-relay: refused: ...` line (exit 3), a bind failure (`d1-relay: cannot bind ...`, exit 2),
an early exit or the timeout stops the relay by its exact process id, shows the reason line in the boot's refusal message
(`boot-refused.txt`) and does not start the emulator. When the session ends the relay is stopped by process id where the servers
were (`servers-stopped.txt`). When the game closes on the hosted servers, the launcher reads `relay.log` and `relay.err.log`: if the last `d1-relay: ended:` or `d1-relay: refused:` line comes after a `ready` line (staff ended the session, a newer session from the same install replaced it, or a reconnect was refused), the launcher comes back to its home screen with a "Your session ended" dialog of fixed text (`d1l::sessionEndedText`, never log text) and Play works again; any other end closes the launcher as before. The relay needs its own inbound firewall rule, made by the network setup (`d1-lab-net.ps1`, the same group as the servers'); a setup from before the relay existed has none, and the session stops with "Hosted servers: re-run setup (the relay has no firewall rule yet)." before it starts anything. The relay refuses if one of its own socket binds fails. Contained hosted sessions use only TCP 31313 and 31315 on host loopback, so unrelated applications on other loopback ports can stay running. After the ready line, the boot checks that the relay listens only on loopback and the lab address (`listeners.txt`). Every stop, including a refusal, leaves `servers-stopped.txt`.

The hand-played mission1 session starts its servers through `d1-agr-run.ps1` and `d1-lab-served.ps1`: with hosted servers `Start-D1Session.ps1` passes `-Hosted` and the relay's key file, install id and session down as parameters (the relay's address only in the child environment, `D1_LAUNCHER_RELAY_URL`, never as an argument; an ambient `D1_SERVERS` or `D1_RELAY_*` variable is ignored and removed), `d1-lab-served.ps1` starts the same `Start-D1ContainedBoot.ps1 -Hosted`, `d1-agr-run.ps1` does not wait for a local activity host and ends at once with the boot's refusal text when the boot refuses, and the post-game watch is not started (the hosted servers run their own copy). The Tower session's server-side settings do not apply to hosted servers.

## The emulator's files stay as they were

`user/config.json` (the render size) and the two `user/input_config` ini files (your key bindings) are the deployed
emulator's own. A session changes them only through `FileGuard` (`include/d1l/file_guard.h`): the original bytes (or the
fact that the file was absent) go beside the file with their length and hash, every write is to a temporary name, flushed
to disk and renamed, and when the session ends (game closed, Cancel, an error, the job kill, Windows shutting down)
the launcher waits for every process of the job to be gone (up to 30 s) and then puts the originals back and checks
length and hash. If the launcher itself is killed, the next start restores them, but only when the stored length and
hash of the backup verify: a partial, empty or mismatching backup leaves the file alone and keeps the backup for a person
to look at. The start window says when a recovery ran, and `%LOCALAPPDATA%/d1reimagined/destiny-launcher-events.log`
keeps a line for it, for a settings value that was ignored, and for a restore that failed.

## The memory check before a start

The emulator asks Windows to commit about 8.3 GB at once (7936 MB + 512 MB, plus `extra_dmem_in_mbytes` and
`extra_fmem_in_mbytes` from `user/config.json`); when Windows cannot, it ends at boot with no window. Before a start
changes anything, `d1l::commitPreflight` (`include/d1l/preflight.h`) compares that need plus a 512 MB margin with the free
commit and with how far the page files can grow (the registry's `PagingFiles` list and the free space of their drives). It
refuses, saying how much to free, only when it is known not to fit, and only once per launcher session: pressing Play
again starts anyway (logged), so a wrong reading cannot lock a player out. When the page-file growth cannot be read it
logs a line in the events log and starts anyway.

## Settings file and paths

- `launcher.env` is read tolerantly by both sides: a BOM and blanks around the key and the value are ignored, a line that is
  not `D1_KEY=VALUE` is skipped with a warning, and a number out of range is ignored with a warning (frame rate 0 or 10 to
  1000, lowest frame rate 10 to 60, guard 1 or 2, sensitivity above 0 and up to 100, width 640 to 7680, height 360 to 4320).
- A lab or repository path with blanks: `d1-full-game.ps1`'s `@include` takes no blanks, so the launcher's generated profile
  sits in `tools/launcher/.generated` (git-ignored, removed after the start) and includes the session profile by a relative
  name. `d1-agr-run.ps1` passes its paths to child processes unquoted, so the mission1 session gives it the 8.3 short names of
  the fixtures, staging and workspace folders and of the scripts; if a drive has no 8.3 names it stops and says so. The lab
  scripts themselves are not changed.
- Not supported: a checkout reached through a WSL path (a UNC path such as `//wsl$/Ubuntu/...`, or `/mnt/c/...` seen from Windows tools). The scripts,
  the job object and the 8.3 names all assume a local drive path. Keep the repository and the lab on a Windows drive.

## What this is not

- Not an installer, and not a way around the lab network: it never touches the firewall, adapters or the hosts
  file. If the contained boot refuses, set up the lab network as documented and start again. The refusal text
  (the contained boot's `boot-refused.txt` in the run folder) is shown first in the could-not-start message, and in
  a release the Setup window opens after it. In a release the start also runs the setup's own checks first and
  opens Setup instead of starting anything while one fails.
- Not a different runtime: the game still runs in the shadPS4 fork, served by this repository's servers.
- Offline results only, until someone plays it: the unit tests cover the core, `--dry-run` shows the commands. That
  the window, the job object and each session work in game is shown in a lab run, not by these.

## Files

| File | |
|---|---|
| `src/destiny_main.cpp` | the window and frame loop, the checks, the job object, the game-window watch, `--dry-run` |
| `src/home_ui.cpp`, `src/setup_wizard.cpp` | the home and progress screens, the Setup screen and its worker threads (find the dump, prepare, network, install PowerShell, the guided run) |
| `src/terms.cpp`, `src/terms_ui.cpp`, `terms.txt` | the tester terms: the parser and the acceptance rules (portable, `tests/terms_tests.cpp`), the terms screen, and the text |
| `src/snapshot.cpp` | `--snapshot`: every screen from sample data into PNG files (WIC), no window shown |
| `src/bug_report.cpp`, `src/report.cpp`, `src/deflate.cpp` | the bug report: the Windows side (files, Desktop) and the portable core (redaction, exclusion list, zip) |
| `src/diag.cpp`, `src/diag_win.cpp`, `src/event_log.cpp` | the detail of a report: the summary, the PC facts (`system.txt`), the Windows records (`windows-events.txt`), the known fatal lines, the staged trimming (portable core in `diag.cpp`, unit tested) and the launcher timeline (`destiny-launcher-events.log`) |
| `src/ui_draw.cpp`, `src/ui_controls.cpp`, `src/ui_gfx.cpp`, `src/destiny.rc` | the design system and drawing helpers (gradient, mark, icons, text, buttons, pills), the form controls and message dialog, the Direct3D 11 surface, the embedded fonts |
| `third_party/` | Dear ImGui (MIT) and the Inter and Space Grotesk fonts (SIL OFL 1.1), unmodified, with their licences |
| `src/destiny_settings.cpp` | the Settings screen (opened from the gear) |
| `src/session.cpp`, `src/bindings.cpp`, `src/json.cpp` | the portable core (`include/d1l/`), unit tested |
| `src/session_track.cpp` | the session's processes by parentage (handles held, ended by handle); `tests/track_tests.cpp` runs it on a real child outside a job |
| `Start-D1Session.ps1` | chooses and runs the lab scripts for a session (`-DryRun` prints, starts nothing) |
| `src/file_guard.cpp` | the session's changes to the emulator's files, and their restore |
| `session-base.env`, `session-tower.env` | the launch profiles of the orbit and Tower sessions |
| `build.ps1`, `CMakeLists.txt`, `tests/` | the build and its tests (`launcher_tests`, `guard_tests`, `setup_tests`, `report_tests`, `diag_tests`, `upload_tests`, `hosted_tests`) |
| `include/d1l/hosted.h`, `src/hosted.cpp`, `src/hosted_win.cpp` | the hosted servers: the mode rule, the tester key, the address request and its answer parser, the 75 and 76 retries, the child environment block (portable core, tested by `hosted_tests`) and the Windows side (key file, WinHTTP) |
| `DESIGN-WEBVIEW2-UI.md` | architecture, JS/C++ bridge, build/CI, and licence plan for the `0.1.9` WebView2 React UI redesign |
