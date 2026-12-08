# Known issues: tester build 0.1.7
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- Only **Orbit** and **Mission 1** (A Guardian Rises). Mission 1 runs in part: expect missing pieces and stops.
- The Tower tile is greyed out. You won't meet other players yet.
- Patrol always opens the Moon (one report).
- Crashes (#556, #604): on a job thread, when summoning the sparrow in patrol, in Mission 1's Cosmodrome. Please send a report.
- **Progress is not saved** between sessions.

**Our servers**
- No network setup or game data to prepare. Orbit takes about 2 minutes to start, Mission 1 about 5.
- You need a key once (Scout role): type `/tester-key` in our Discord and paste it into the launcher. Never post your key.
- 5 players at a time. If full, the launcher retries by itself.
- Error **weasel**: connection lost. Close the game.
- Your own PC instead: **This PC** under Settings, Servers. It needs the network setup, once per folder, and refuses if port 80 or another server port is busy.
- No automatic update yet: it is planned for the next build.

**Your dump**
- The game closes right after it starts: if you copied the dump by FTP, copy `sku_config.txt` again with the transfer type set to **Binary**.
- Europe and Japan copies: accepted if their 01.33 executable is the supported build. Not yet seen in game by us.

**Fixed in 0.1.7**
- Mission 1 from a folder with blanks.
- Healthy starts stopped at 30 s: now 120 s.
- Hosted play with local port 8080 busy.

**Reporting**
A start can stop before the emulator starts (#598): the report's boot-progress.log shows the step. Press **Send report...** on the home screen and tell us the report id. Stuck in Setup or on "Starting"? Press **Save bug report** and send us the file.
