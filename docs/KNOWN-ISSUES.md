# Known issues: tester build 0.1.12
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- **Orbit** (Reef, Strikes, Patrols via Director) and **Mission 1** (A Guardian Rises). Expect missing pieces and occasional stops (#634).
- **Tower** (Our servers and This PC): Mission 1 completes itself; hold **CONTINUE** on Activity Rewards.
- **Missions & strikes** (Our servers, experimental): enemies appear in private areas; public areas often miss enemies and objects, some doors stay shut.
- **Vault of Glass**: plates appear but don't activate. Reef vendors are empty.
- Going A to B and straight back to A can hang the load (#669; a fix for private areas is next).

**Our servers**
- No network setup or game data needed. Orbit ~2 min, Mission 1 ~5 min.
- Key required (`/tester-key` in Discord; a copied key fills itself in); 30 players max. Error **weasel**: connection lost; close the game.
- Progress resets between sessions.
- **Linux**: `d1-linux.sh` (untested by us).
- **This PC** (Settings, Servers) needs network setup once per folder; if a server port is busy it names the program.
- Updates install when `Destiny.exe` starts.

**Your dump**
- Closes right after start: re-copy `sku_config.txt` in FTP **Binary** mode.
- 30 FPS by default: above 30 the Breach to Divide load can crash (#662) and recoil rises (original engine).

**Fixed in 0.1.12**
- Orbit crash on This PC, a physics crash, "Not Responding" at load (emulator #59).
- Equips change your Guardian at once; item manager needs no Python (#722, #698).
- Venus intro black screen (#725).

**Reporting**
Redacted logs (`d1_crash.txt` included) submit automatically on crashes, failed starts, and ended runs. Use **Send report...** or **Save bug report** to add notes.
