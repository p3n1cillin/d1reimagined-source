# Testing D1 Reimagined

This is a preservation project. It revives the online services of Destiny 1 so the final PS4 build can run
on a PC emulator. It is not affiliated with Bungie or Activision.

**We never provide game files.** You need your own legally obtained copy of the game, and your own
console to dump it from. The release zip holds our programs and our source, nothing from the game.

**The complete game is not playable.** This is an early test. Read [What works](#what-works-and-what-does-not)
before you start.

## What you need

- Windows 10 or 11, 64-bit, with a GPU that runs Vulkan.
- PowerShell 7. Install it with:

  ```
  winget install --id Microsoft.PowerShell
  ```

- A decrypted dump of Destiny (PS4, CUSA00219) at **build 56578** (package 01.33). The dump folder holds
  `eboot.bin`, `sce_sys\` and `packages\`. Other builds do not work. The Setup window checks your
  `eboot.bin` against the pinned build and tells you if it is the wrong one.
- Plenty of free disk space: the dump, plus the prepared game data the Setup window writes.
- Administrator rights, once, for the network setup.

## Step by step

1. Download `D1Reimagined-tester-<version>.zip` from the GitHub release and unzip it to a folder with a
   short path, on a normal drive (not a network or WSL path). `RELEASE.txt` inside lists the exact source
   and emulator commits and a SHA-256 for every program. `SHA256SUMS.txt` lets you check them.
2. Run `Destiny.exe`. The Setup window opens the first time.
3. In the Setup window:
   1. **Choose dump.** Pick the folder with your dump.
   2. **Prepare game data.** This reads your dump and writes the files the emulator needs into the
      project's data folder. It never changes your dump.
   3. **Set up network (administrator).** Windows asks for permission. See below for what it changes.
   4. Look at the check results. Every line should pass. If one fails, see
      [Reporting a problem](#reporting-a-problem).
4. Press **Play (orbit)** or **Mission 1**. The launcher starts the local servers and the emulator for you.
   Leave the launcher open while you play. Close the game, then the launcher, when you are done.

## What the network setup changes

The game refuses to run on a loopback-only network. So the setup (`tools/ps4_setup/d1-lab-net.ps1`) makes
a private, virtual address that nothing outside your PC can reach. It changes three things:

- **A virtual network adapter.** It uses the "Microsoft KM-TEST Loopback Adapter" that ships with Windows.
  If it is not installed, Windows' hardware wizard opens and you add it by hand (the script prints the
  steps). The adapter is renamed "D1 Lab" and gets the address 10.77.0.2/24, with no gateway and no DNS
  registration.
- **A firewall rule.** "D1 shadPS4 - block outbound" stops the emulator from sending anything to any
  address except 10.77.0.0/24. The emulator can only talk to the project's local servers.
- **Hosts entries.** A block of lines, between `# >>> D1 local redirects` and `# <<< D1 local redirects`,
  in `C:\Windows\System32\drivers\etc\hosts`. It points the game's old server names (for example
  `deadorbit.net`, `gravityshavings.net`, the Demonware STUN names and some PlayStation and Bungie
  names) at 10.77.0.2, so the game finds our local servers. The script saves a copy of your hosts file
  first, as `hosts.d1-backup-<date>` in the same folder.

Nothing is sent to the internet by this setup.

### Undo

Run `tools\ps4_setup\d1-lab-net-remove.cmd` as administrator (right-click, Run as administrator). It:

- removes the 10.77.0.2 address,
- points the hosts entries back at 127.0.0.1,
- puts the firewall rule back to blocking all outbound traffic for the emulator.

It does **not** delete the adapter, the hosts block or the firewall rule. To remove those too:

1. Delete the lines between `# >>> D1 local redirects` and `# <<< D1 local redirects` from the hosts file
   (or restore the `hosts.d1-backup-<date>` copy).
2. Delete the firewall rule: `Remove-NetFirewallRule -DisplayName "D1 shadPS4 - block outbound"` in an
   administrator PowerShell.
3. In Device Manager, under Network adapters, uninstall "Microsoft KM-TEST Loopback Adapter".

## What works and what does not

For the current state see [STATUS.md](STATUS.md) and the [roadmap](../ps4/status/ROADMAP.md). In short:

- **Orbit and the Director** run. You can reach the Director screen.
- **Mission 1 (A Guardian Rises)** runs in part. Expect missing pieces and stops.
- **The Tower** needs extra setup and is greyed out in this release.
- Nothing else is playable yet. There is no matchmaking and no other players.

Crashes, stalls and wrong pictures are expected. That is what the report is for.

## Discord status

The emulator can show "In orbit" or "A Guardian Rises" as your Discord activity. It is on by default
(`D1_DISCORD=1`). To turn it off, add this line to `launcher.env` and restart the launcher:

```
D1_DISCORD=0
```

Discord's "Display current activity" setting must be on to see it. The launcher's `README.md` (in
`tools/launcher`) lists the other Discord settings.

## Reporting a problem

Open a [tester report](https://github.com/p3n1cillin/d1reimagined-source/issues/new?template=tester-report.yml).
Fill in every field. Please attach:

- the **run folder** of the session that failed, zipped, and
- the **emulator log** of that run.

**Do not post:**

- anything from your dump: its files, or data extracted from them (screenshots of the running game are fine),
- account ids, console ids, keys or tokens,
- your IP address, user name or home folder path. Look through logs and remove them first.

Reports with game material are removed.

## Uninstall

1. Run the undo steps above, including the optional ones.
2. Delete the folder you unzipped.
3. Delete the data folders the Setup window named (the prepared game data, and the launcher's
   `%APPDATA%\d1reimagined` and `%LOCALAPPDATA%\d1reimagined`).
4. Your dump was never changed. Keep it or delete it.
