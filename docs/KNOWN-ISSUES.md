# Known issues: tester build 0.1.14
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- **Orbit** (Reef, Strikes, Patrols) and **Mission 1**. Expect missing pieces and stops (#634).
- **Tower**: after Mission 1, hold **CONTINUE** on Activity Rewards.
- **Missions & strikes** (Our servers, experimental): public areas often miss enemies and objects; some doors stay shut.
- **Vault of Glass**: plates appear but don't activate. Reef vendors are empty.
- A to B and straight back to A can still hang some public loads (#669).

**Our servers**
- No network setup or game data needed. Orbit ~2 min, Mission 1 ~5 min.
- Key required (`/tester-key` in Discord); 30 players max. Error **weasel**: connection lost.
- Mission 1 and Missions & strikes keep your Guardian (new); orbit and Tower reset.
- **Linux**: `d1-linux.sh` (untested by us).
- **This PC** servers need network setup once per folder.
- Updates install when `Destiny.exe` starts.

**Your dump**
- Closes right after start every time: re-copy `sku_config.txt` in FTP **Binary** mode.
- In OneDrive: choose *Always keep on this device* or move it out (error -93, crashes on load).
- 30 FPS by default; **Settings > Frame rate above 30** for 60 (experimental: the Breach to Divide load can crash, #662, and recoil rises).

**Fixed in 0.1.14**
- Linux (Proton): starts that sometimes closed after ~5 s (`sku_manager`) should now load; if one still does, the log names the file (emulator #61).
- A new Guardian on our servers has its level data from creation (#741).
- **This PC** no longer refuses some Windows PCs as "Wine/Proton" (#745).

**Reporting**
Redacted logs submit automatically on crashes and failed starts. Use **Send report...** to add notes.
