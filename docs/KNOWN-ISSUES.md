# Known issues: tester build 0.1.6
<!-- Shown in Discord's #known-issues as it is: keep it under 1,900 characters, plain bullets, first line "# Known issues: tester build <version>". Update it with every tester release. -->

**What runs**
- Only **Orbit** and **Mission 1** (A Guardian Rises). Mission 1 runs in part: expect missing pieces and stops.
- The Tower tile is greyed out. You won't meet other players yet.
- Patrol and most other picks in the Director open the same place on the Moon, whatever you choose.
- Mission 1 can crash near its end, in the corridor with the big fans. Please send a report if it does.
- **Progress is not saved** between sessions.

**New in 0.1.6**
- You play on **our servers**. No network setup, no administrator prompt, no waiting for game data.
- You need a tester key once: type `/tester-key` in our Discord and paste the key into the launcher. Never post your key.
- The launcher says why a session ended or why the game closed.
- Bug reports hold much more, so we can find the cause. Nothing is sent until you press **Send**.

**Our servers**
- If they are full, the launcher waits and tries again by itself.
- Error **weasel** means the connection to the servers was lost. Close the game, and the launcher says why if it knows.
- Your own PC instead: **This PC** under Settings, Servers. Only that needs the network setup, once for every new folder.

**Your dump**
- The game closes right after it starts: if you copied the dump by FTP, copy `sku_config.txt` again with the transfer type set to **Binary**.
- Europe and Japan copies are accepted when their 01.33 executable is the supported build. We have not seen one in game ourselves yet.

**Reporting**
Setup problems are worth reporting too. Press **Send report...** in the launcher and tell us the report id, or press **Save bug report** and send us the file.
