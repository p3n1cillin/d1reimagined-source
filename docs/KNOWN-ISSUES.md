# Known issues: tester build 0.1.6
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- Only **Orbit** and **Mission 1** (A Guardian Rises). Mission 1 runs in part: expect missing pieces and stops.
- The Tower tile is greyed out. You won't meet other players yet.
- One tester reports that patrol always opens the Moon, and a crash near the end of Mission 1, in the corridor with the big fans. We have no log of that crash yet, so please send a report if you get it.
- **Progress is not saved** between sessions.

**Our servers (new in 0.1.6)**
- No network setup and no game data to prepare. Orbit takes about 2 minutes to start, Mission 1 about 5.
- You need a key once (Scout role): type `/tester-key` in our Discord and paste it into the launcher. Never post your key.
- 5 players at a time. If they are full, the launcher waits and tries again by itself.
- Error **weasel** means the connection was lost. Close the game; the launcher says why if it knows.
- If Windows asks about the firewall, press **Cancel** and tell us.
- Your own PC instead: **This PC** under Settings, Servers. That needs the network setup, once for every new folder.

**Your dump**
- The game closes right after it starts: if you copied the dump by FTP, copy `sku_config.txt` again with the transfer type set to **Binary**.
- Europe and Japan copies: accepted if their 01.33 executable is the supported build. We have not seen one in game ourselves yet.

**Reporting**
Press **Send report...** on the home screen and tell us the report id. Stuck in Setup or on "Starting"? Press **Save bug report** there and send us the file.
