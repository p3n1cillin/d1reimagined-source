# Known issues: tester build 0.1.10
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- **Orbit** (Reef, Strikes, Patrols via Director) and **Mission 1** (A Guardian Rises). Expect missing pieces and occasional stops (#634).
- **Tower** (Our servers and This PC): Mission 1 completes itself; hold **CONTINUE** on Activity Rewards.
- On **Our servers** everyone is **D1Guardian** for now; accounts come next.
- **This PC** Orbit saves player state (`tools/item_manager`); **Our servers** sessions still reset between runs.
- Remaining Cosmodrome / surface-copy crashes (#604, #556) are tracked via your reports.

**Our servers**
- No network setup or game data needed. Orbit ~2 min, Mission 1 ~5 min.
- Key required (`/tester-key` in Discord; a copied key fills itself in); 30 players max. Error **weasel**: connection lost; close the game.
- **Linux (Wine/Proton)**: Our servers only; no `sysctl` needed now (untested by us).
- **This PC** (Settings, Servers; Windows only) needs network setup once per folder; refuses if a server port (e.g. 80) is busy.
- Updates install when `Destiny.exe` starts.

**Your dump**
- Closes right after start: re-copy `sku_config.txt` in FTP **Binary** mode.
- EU/JP dumps accepted if build 56578 (unverified by us).
- Above 30 FPS increases recoil (original engine physics coupling).

**Fixed in 0.1.10**
- Frame-rate limiter crash (`shadps4#48`).
- Linux ports 80/443 moved (`shadps4#49`, #647).
- Item Manager finds runs and the decrypted executable (#646).
- Setup finds your game by itself (#650).

**Reporting**
Redacted logs (`d1_crash.txt` included) submit automatically on crashes, failed starts, and ended runs. Use **Send report...** or **Save bug report** to add notes.
