# Known issues: tester build 0.1.8
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- Only **Orbit** and **Mission 1** (A Guardian Rises). Mission 1 runs in part: expect missing pieces and stops.
- The Tower tile is greyed out. You won't meet other players yet.
- Patrol always opens the Moon (one report).
- Crashes (#556, #604): on a job thread, when summoning the sparrow in patrol, in Mission 1's Cosmodrome.
- **Progress is not saved** between sessions.

**Our servers**
- No network setup or game data needed. Orbit takes ~2 min to start, Mission 1 ~5 min.
- Key required for **Our servers** (`/tester-key` in Discord). **This PC** needs no key.
- 30 players at a time. Error **weasel**: connection lost; close the game.
- **This PC** (Settings, Servers) needs network setup once per folder and refuses if port 80 or another server port is busy.
- Future updates download and apply automatically when `Destiny.exe` starts.

**Your dump**
- Game closes right after starting: re-copy `sku_config.txt` in FTP **Binary** mode.
- Europe/Japan dumps accepted if build 56578; not yet verified in game by us.

**Fixed in 0.1.8**
- Automatic updates (#609-#614), keyless This PC (#615), automatic crash & run reports (#627).
- Pre-emulator start hang (#598, #626), Mission 1 blank-path error (#626), normal Mission 1 close (#628).
- Server-side Mission 1 step hold during loads (#625) and prompt emulator log flush (`2c9e9d25`).

**Reporting**
Redacted logs submit automatically on crashes, failed starts, and ended runs (toggle off in Settings, Servers). Use **Send report...** or **Save bug report** any time to add notes.
