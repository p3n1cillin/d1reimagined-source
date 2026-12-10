# Known issues: tester build 0.1.11
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- **Orbit** (Reef, Strikes, Patrols via Director) and **Mission 1** (A Guardian Rises). Expect missing pieces and occasional stops (#634).
- **Tower** (Our servers and This PC): Mission 1 completes itself; hold **CONTINUE** on Activity Rewards.
- **Missions & strikes** (Our servers, experimental): pick a story mission, strike or raid.
- On **Our servers** everyone is **D1Guardian** for now; accounts come next.
- Going A to B and straight back to A can hang the load (#669).

**Our servers**
- No network setup or game data needed. Orbit ~2 min, Mission 1 ~5 min.
- Key required (`/tester-key` in Discord; a copied key fills itself in); 30 players max. Error **weasel**: connection lost; close the game.
- **Linux (Wine/Proton)**: Our servers only (untested by us).
- **This PC** (Settings, Servers; Windows only) needs network setup once per folder; refuses if a server port (e.g. 80) is busy.
- **Items (This PC)** edits your Guardian (internet once for names and icons). Not on Our servers.
- Updates install when `Destiny.exe` starts.

**Your dump**
- Closes right after start: re-copy `sku_config.txt` in FTP **Binary** mode.
- Above 30 FPS increases recoil (original engine physics coupling).

**Fixed in 0.1.11**
- The Tower plays on This PC too (#660).
- F10 panel settings are kept for the next start (size, rate, FoV, mouse).
- Test teleport: Settings → F10 test teleport, then F7 (#671).
- Linux start no longer needs Windows-only network commands (#668).

**Reporting**
Redacted logs (`d1_crash.txt` included) submit automatically on crashes, failed starts, and ended runs. Use **Send report...** or **Save bug report** to add notes.
