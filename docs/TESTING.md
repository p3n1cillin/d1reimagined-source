# Testing D1 Reimagined

This is a preservation project. It revives the online services of Destiny 1 so the final PS4 build can run
on a PC emulator. It is not affiliated with Bungie or Activision.

**We never provide game files.** You need your own legally obtained copy of the game, and your own
console to dump it from. The release zip holds our programs and our source, nothing from the game.

**The complete game is not playable.** This is an early test. Read [What works](#what-works-and-what-does-not)
before you start.

## What you need

- Windows 10 or 11, 64-bit, with a GPU that runs Vulkan.
- PowerShell 7.3 or newer. Install it with:

  ```
  winget install --id Microsoft.PowerShell
  ```

- A decrypted dump of Destiny (PS4) at **build 56578** (package 01.33). The dump folder holds
  `eboot.bin`, `sce_sys\` and `packages\`. A region works when its executable is the supported build, and the Setup
  window checks exactly that: your `eboot.bin` against the pinned build, whatever the title id (CUSA00219 for the US release
  is the one confirmed; Europe, CUSA00568, is accepted if its executable matches, not yet confirmed with a dump; see
  [REGIONS.md](REGIONS.md)). Other builds do not work, and the Setup window tells you if yours is one. The emulator side
  of Europe and Japan is in tester build 0.1.1 and later; neither has been confirmed with a dump yet (see REGIONS.md).
- A dump that came in **two folders**, a base and an update (patch), is supported: keep the two folders side by side.
  Setup reads the update's `eboot.bin` and `param.sfo` (its `APP_VER` is the update level, 01.33), the base's `packages\`,
  and points the emulator at the base, which overlays the update when the update folder is named `<base folder name>-UPDATE` or
  `<base folder name>-patch`. You can pick the base, the update, or the folder holding both. If the two folders are named
  otherwise, setup still passes and tells you the exact rename (it never renames anything for you).
- Plenty of free disk space: the dump, plus the prepared game data the Setup window writes.
- Administrator rights, once, for the network setup.

## Step by step

1. Download `D1Reimagined-tester-<version>.zip` from the GitHub release and unzip it to a folder with a
   short path, on a normal drive (not a network or WSL path). `RELEASE.txt` inside lists the exact source
   and emulator commits and a SHA-256 for every program. `SHA256SUMS.txt` lets you check them.
2. Run `Destiny.exe`. The first time, with no game dump set, the Setup window opens and looks for your dump by
   itself (see "Finding your dump" below). The home screen and the Setup window always show **one** button for
   the next step: **Find your game**, then **Prepare game data**, then **Set up the network (needs admin
   once)**, then **Play**. Press the filled button.
3. In the Setup window:
   1. **Find my game** looks for your dump (below). One supported dump is filled in for you; if several are
      found you pick one from a short list. You can also fill in the two boxes yourself (use **Browse** or
      paste a path): the **data folder**, where game data and run files are kept, and **your game dump**, the
      CUSA00219 folder or the folder that holds it. Choosing a supported dump saves your paths and runs the checks.
   2. The window runs eleven checks and shows one row each: `pwsh`, `game`,
      `eboot_pin`, `param_sfo`, `packages`, `manifest`, `eboot_elf`, `emulator`, `emulator_config`,
      `servers` and `network`. A failed row says how to fix it. Press **Check again** after
      each fix. `emulator_config` passes when the emulator has no settings file yet: it is created the
      first time you press Play. If it fails, press **Play** once (see "What the launcher changes in the
      emulator's settings" below). If PowerShell 7 is missing, **How to install** shows the `winget` command
      and the download page.
   3. **Prepare game data** runs by itself after a supported dump is chosen and `manifest` or `eboot_elf` is
      missing (you can also press it). It writes two files into
      your data folder, from your dump: the manifest our servers serve, and the plain ELF unwrapped
      from your `eboot.bin` (no keys, no decryption; an `eboot.bin` that is already the decrypted ELF of the supported build is accepted and copied). Each is checked against the pinned build, and a
      file that does not match is deleted. Both files are private to you: never post them. Your dump
      is not changed. This can take a while; the window stays responsive. The files are about 30 MB; the window
      warns when the data folder's drive has less than 1 GB free.
   4. **Set up the network (needs admin once)** appears only when `network` fails. Windows asks for permission
      (UAC). The window waits up to ten minutes, then checks again. See below for what it changes.
   5. When every row passes, close the window.
4. Press **Play (orbit)** or **Mission 1**. The launcher remembers the last one you started and selects it next time. It starts the local servers and the emulator for you.
   Leave the launcher open while you play. Close the game, then the launcher, when you are done.

## What the network setup changes

The game refuses to run on a loopback-only network. So the setup (`tools/ps4_setup/d1-lab-net.ps1`, started
by `d1-lab-net.cmd`) makes a private, virtual address that nothing outside your PC can reach. It changes
four things:

- **A virtual network adapter.** It uses the "Microsoft KM-TEST Loopback Adapter" that ships with Windows.
  If it is not installed, the setup adds it itself (it creates the device from Windows' own `netloop.inf`,
  hardware id `*MSLOOP`; nothing is downloaded) and carries on in the same run. Only if that fails does it
  open Windows' hardware wizard, print the steps to add it by hand and stop; run the setup again after
  that. The adapter is renamed "D1 Lab" and gets the address 10.77.0.2/24,
  with no gateway, no DNS registration, IPv6 off and the lowest priority (metric 9999).
- **A firewall rule.** "D1 shadPS4 - block outbound" stops the emulator, by the exact path of
  `bin\shadPS4\shadPS4.exe` in the folder you unzipped to, from sending anything to any address except
  10.77.0.0/24. The emulator can only talk to the project's local servers. **If you move the folder or
  unzip a new release somewhere else, the rule no longer matches: undo the old setup first, then run
  Set up network again.**
- **Firewall rules for the release's servers.** The servers run from the release's own `bin\servers` folder,
  and Windows Firewall judges each program by its exact path. For `d1-responder.exe`, `d1-activity-host.exe`
  and `shadnet-server.exe` in that folder (found from the setup script's own location, never from an
  environment variable; a network, subst or relative path is refused), the setup adds inbound **Allow** rules
  named `D1 server - <name>` in the firewall group "D1 Reimagined servers" (TCP; the responder has a second
  one for UDP). Each rule covers only that exact program, your lab address 10.77.0.2 (and 127.0.0.1), and
  connections from 10.77.0.0/24 (and 127.0.0.1): nothing else on your network can reach the servers.
  The setup also deletes the block rules Windows creates when its prompt for these servers is cancelled
  (enabled, inbound, named like the program, no group, for exactly one of the three programs); a Block rule
  beats an Allow rule. Every rule it deletes is printed and logged in `d1-lab-net-removed-rules.log` (in the
  staging folder, or your temp folder if that is not set). A Block rule you made yourself is never touched.
  Run the setup again after moving the release: it creates the new rules first, then replaces the old group rules.
- **Hosts entries.** A block in `C:\Windows\System32\drivers\etc\hosts`. It begins with a line starting
  `# >>> D1 local redirects (` and ends with `# <<< D1 local redirects`. It points the game's old server
  names (for example `deadorbit.net`, `gravityshavings.net`, the Demonware STUN names and some PlayStation
  and Bungie names) at 10.77.0.2, so the game finds our local servers. Each run saves a copy of your
  hosts file first, as another `hosts.d1-backup-<date>` in the same folder.

Nothing is sent to the internet by this setup.

If you start a session before running the setup, Windows may show an "allow public and private networks to
access d1-responder.exe" prompt for a server. Choose **Cancel** (a cancelled prompt leaves a Block rule, which
the setup removes), then run **Set up network (administrator)**. If you pick Allow instead, the game may
work, but the rule Windows makes belongs to that folder only. The game shows the error "chicken" (connection
to the character servers lost) when the servers' ports are blocked. The Setup window's `network` check lists
a server with no allow rule, or with a block rule, and says to run Set up network again.

### Undo

Run the undo before you move or delete the folder, and use the same folder you set up from, so the
hosts block is found. Run `tools\ps4_setup\d1-lab-net-remove.cmd` as administrator (right-click, Run as administrator). It:

- removes the 10.77.0.2 address,
- points the hosts entries back at 127.0.0.1,
- puts the firewall rule back to blocking all outbound traffic for the emulator,
- deletes the firewall group "D1 Reimagined servers" (the allow rules for the servers).

It does **not** delete the adapter, the hosts block or the emulator's firewall rule. To remove those too:

1. Delete the lines between `# >>> D1 local redirects` and `# <<< D1 local redirects` from the hosts file
   (or restore the `hosts.d1-backup-<date>` copy).
2. Delete the firewall rule: `Remove-NetFirewallRule -DisplayName "D1 shadPS4 - block outbound"` in an
   administrator PowerShell.
3. Remove the adapter, which the setup may have added for you: in Device Manager, under Network adapters,
   uninstall "Microsoft KM-TEST Loopback Adapter" (it is named "D1 Lab" in the network connections). Or,
   in an administrator PowerShell, find its instance id with
   `Get-PnpDevice | Where-Object { $_.HardwareID -contains '*MSLOOP' }` (it works on any Windows language;
   the name can be translated) and run `pnputil /remove-device "<InstanceId>"`.

## What the launcher changes in the emulator's settings

When a session starts, the release writes these settings into `bin\shadPS4\user\config.json`. It creates
the file if it is missing, and leaves every other setting as it is:

- the local shadNet server on (`127.0.0.1:31313`, web API `http://127.0.0.1:31315`), `connected_to_network`
  on and UPnP off, so the game talks only to the local servers;
- window and internal resolution 1920x1080;
- the Vulkan pipeline cache on.

They are set again at every start, so a different value for one of these that you choose inside the
emulator does not stay. If `config.json` is not valid JSON, the session stops and says so: delete the file
and start again.

## What works and what does not

For the current state see [STATUS.md](STATUS.md) and the [roadmap](../ps4/status/ROADMAP.md). In short:

- **Orbit and the Director** run. You can reach the Director screen.
- **Mission 1 (A Guardian Rises)** runs in part. Expect missing pieces and stops.
- **The Tower** needs extra setup and is greyed out in this release.
- Nothing else is playable yet. There is no matchmaking and no other players.

This route has been tested end to end once: a release zip built by `tools/release/New-TesterRelease.ps1`,
with a dump checked against the pins and the prebuilt servers, reached orbit on the project's own PC (run
e2e1, 3 December 2026), using that PC's emulator folder and network setup. Not tested yet: a fresh PC with
nothing of ours installed, the Setup window itself (its buttons were not pressed), and Mission 1 started
from a release. The status page's other runs used scripts, not this launcher. Expect setup problems as
well as game problems, and report both.

Crashes, stalls and wrong pictures are expected. That is what the report is for.

## Discord status

The emulator can show "In orbit" or "A Guardian Rises" as your Discord activity. It is on by default
(`D1_DISCORD=1`). To turn it off, add this line to `launcher.env` and restart the launcher:

```
D1_DISCORD=0
```

Discord's "Display current activity" setting must be on to see it. The launcher's `README.md` (in
`tools/launcher`) lists the other Discord settings.

## Finding your dump

**Find my game** (also `tools\ps4_setup\d1-tester-setup.ps1 -FindGame -Json`, or `d1-find-game.ps1`) looks for a
folder that holds `eboot.bin`, `sce_sys\param.sfo` and `packages\`, to a depth of about three folders, in this order:
the folder above the unzipped release and the release itself; your Desktop, Downloads and Documents; then the root of every
fixed or removable drive (network and CD drives are never touched). It skips Windows, Program Files, ProgramData,
`$Recycle.Bin`, System Volume Information and AppData, and stops after about 20 seconds. It only reads folder names, each
`param.sfo` and, when the title and update match, the size and SHA-256 of `eboot.bin`; nothing is written, copied or sent.

A base folder and its update folder are listed as one dump (the base). Each dump found is listed with its title id, update and region, and whether it is the supported build. Dumps whose executable is not the supported build,
or of another update, are listed with the reason ([docs/REGIONS.md](REGIONS.md) says how to find out if yours could work).

## Reporting a problem

**Save bug report** (on the home screen and in the Setup window) writes `D1Reimagined-report-<time>.zip` to your Desktop and
opens the folder. It holds the launcher version and `RELEASE.txt` (with the commit), the results of the setup checks, and the
server and launcher logs of your last run (error logs first). It never holds your dump, the manifest or ELF, frames or
screenshots, `config.json`, `paths.json` or keys, and your home folder shows as `%USERPROFILE%`. Look through it, then attach it.
**Logs folder** and **Data folder** (Setup window) open the last run's folder and your data folder.

Open a [tester report](https://github.com/p3n1cillin/d1reimagined-source/issues/new?template=tester-report.yml).
Fill in every field. Please attach:

- the **bug report zip** (or, by hand: the **emulator log** of the run and the **launcher log**,
  `%LOCALAPPDATA%\d1reimagined\destiny-launcher.log`).

Keep the run folder, but never attach or post it. We may ask you for parts of it privately.

**Do not post:**

- anything from your dump: its files, or data extracted from them (screenshots of the running game are fine),
- the manifest or ELF the Setup window wrote,
- account ids, console ids, keys or tokens,
- your IP address, user name or home folder path. Look through logs and remove them first.

Reports with game material are removed.

## Uninstall

1. Run the undo steps above, including the optional ones.
2. Delete the folder you unzipped.
3. Delete the data folders the Setup window named (the prepared game data, and the launcher's
   `%APPDATA%\d1reimagined` and `%LOCALAPPDATA%\d1reimagined`).
4. Your dump was never changed. Keep it or delete it.
