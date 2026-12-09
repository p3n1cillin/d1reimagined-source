# Known issues: tester build 0.1.9
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- **Orbit** (Reef, Strikes, Patrols via Director) and **Mission 1** (A Guardian Rises). Expect missing pieces and occasional stops (#634).
- **Tower** (Our servers): Mission 1 completes itself; hold **CONTINUE** on Activity Rewards.
- On **Our servers** everyone is **D1Guardian** for now; accounts come next.
- **This PC** Orbit saves player state (`tools/item_manager`); **Our servers** sessions still reset between runs.
- Remaining Cosmodrome / surface-copy crashes (#604, #556) are tracked via reports (`d1_crash.txt` included automatically).

**Our servers**
- No network setup or game data needed. Orbit ~2 min, Mission 1 ~5 min.
- Key required (`/tester-key` in Discord); 30 players max. Error **weasel**: connection lost; close the game.
- **This PC** (Settings, Servers) needs network setup once per folder and refuses if port 80 or another server port is busy.
- Future updates apply automatically when `Destiny.exe` starts.

**Your dump**
- Closes right after start: re-copy `sku_config.txt` in FTP **Binary** mode.
- EU/JP dumps accepted if build 56578 (unverified by us).
- Above 30 FPS increases recoil (original engine physics coupling).

**Fixed in 0.1.9**
- Fresh-install render size save (`1440p`/`4K`) and bundled binary precedence (#633).
- Sparrow crash guard, KBM `WASD` lock after LMB fire (`shadps4#43`), and entity-bucket null guard (`shadps4#45`).
- Orbit Director worlds & Item Manager auto-discovery (#635); shorter Mission 1 dark-room waits (#636).

**Reporting**
Redacted logs (`d1_crash.txt` included) submit automatically on crashes, failed starts, and ended runs. Use **Send report...** or **Save bug report** to add notes.
