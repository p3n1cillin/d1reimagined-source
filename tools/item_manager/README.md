<!-- SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# Item manager

A small local web page for looking at and changing what your Guardian carries while the game runs on
the private server. It runs on this PC only (it answers `127.0.0.1` / `localhost` and nothing else,
and live responder detection uses `tasklist` on Windows and `/proc` on Linux; elsewhere it assumes the servers are stopped), uses only the Python standard
library, and reads the game's own item data through `d1-oracle`.

In a tester release nothing needs installing: the home screen's **Items (This PC)** button starts it with the
release's own Python (`bin/python`: the official python.org embeddable package, which has the standard library this
tool needs), hidden, opens the page, and ends it when the launcher exits. The button is greyed out on Our servers,
where the Guardian is stored on the VPS and editing it from here is not supported. On Linux the launcher's **Items (This PC)** button starts it with the launcher's own `python3` (see `linux/README.md`). In a checkout:

```
python tools/item_manager/item_manager.py            # serves http://127.0.0.1:8777
python tools/item_manager/item_manager.py --check    # prints what it found and exits
python tools/item_manager/item_manager.py --check --fetch   # ...and downloads the item names first if missing
```

Every change goes through the responder's store command file (`D1_STORE_CONTROL`) or its profile
push file (`D1_PROFILE_PUSH_FILE`), the same paths the game's own actions take, so the game sees each
change on its next profile update. With This PC servers you set nothing: the tool finds the newest
run folder (the one holding `server.env`, up to two levels under the staging folder, such as
`full-game/<stamp>-play-<stamp>`) and reads the control file, push file, oracle and ELF from it.
Variables you set yourself win over what it finds. If no run is found the actions that need them
refuse with a message saying so; the page still opens and shows the item list.

`--check` prints the staging folder searched, the run folder found, the control and push files, the
oracle, and the ELF with its status (ELF, SELF or missing), then the item count and how many have names,
whether the item names are downloaded, and the player store folder with its Guardian files.

The oracle needs the plain ELF, not the dump's `eboot.bin` (an encrypted SELF). The tool uses
`D1_EBOOT`, then the run's `D1_EBOOT`, then the ELF Setup prepared, and only last `<D1_GAME>/eboot.bin`.
If it ends up with the encrypted file it says so: run Setup's Prepare game data (or press Play once
on This PC).

Set XP, subclass XP and currency use the store commands `set-xp`, `subclass-xp` and
`account-stack` (added to `d1-responder`'s player store in the companion pull request). Without
them those three buttons get "unknown command" from the responder; everything else works.

## What the page does

- **Item list.** Every item in the game's content table (about 7,000), from
  `ps4/fixtures/56578/items/item-content-index.tsv`, enriched with public item names, descriptions,
  stats and icons from DIM's public Destiny 1 manifest archive (`d1-manifest-base.json.gz` and
  `d1-manifest-strings-en.json.gz`). On the first start the tool downloads those two files once, with a
  message, into `D1_DIM_MANIFEST_DIR` (default `<data>/manifest`): `manifest_fetch.py` takes them from a
  pinned commit of the Destiny Item Manager repository (MIT) and keeps only files whose SHA-256 matches the
  pin. They are Bungie's data and never part of the repository or a release (see `THIRD_PARTY.md`). Without
  internet the page still runs and lists items by content index, type and slot with letters for icons, and
  shows a banner with a button to try the download again. `D1_ITEM_MANAGER_NO_FETCH=1` switches every
  download off. You can also put the two files there yourself.
  Tabs cover Weapons, Armour, Ghosts, Ships, Sparrows, Shaders, Emblems, Emotes, Ornaments, Masks,
  Artifacts, Subclasses, Consumables, Engrams, Currency and Quests & misc. Sort by name, rarity,
  type or item number; advanced search narrows to one type, givable items, instanced items or items
  the Guardian holds, across all tabs. Icons are fetched from Bungie's public site the first time the
  page shows an item and kept in `<data>/icons` (`icon_net.py`; a failed one is not asked for again for a
  few minutes, and the item shows its letters). `fetch_icons.py` still downloads them all at once.
- **Carried.** What the signed-in Guardian has in each slot right now, with the equipped item
  marked, read from the player store.
- **Give.** Puts the chosen item into the right slot with a chosen item level (and quantity for
  stackables). It refuses items for another class, full slots and items the game cannot place yet.
  Weapons and armour get their talent grid (`grids.py`) so sights, perks and exotic traits are
  active, like a dropped item. "Give all selected" gives a queue of items in one go.
- **Equip.** Makes a carried item the equipped one, the same change the game makes when you equip
  in the character screen.
- **Remove.** Deletes a carried, unequipped item.
- **Currency.** Sets Glimmer, Marks and the other account currencies to an amount (`account-stack`).
- **Progress.** Shows the Guardian's XP and level and the equipped subclass's XP, with their caps;
  "Set" changes either (`set-xp`, `subclass-xp`). "Max" fills it to the cap.
- **Clan.** Saves a clan name (up to 26 characters) and clan tag (up to 4) to
  `guardian-name.json` in the store folder and writes them into the stored Guardian's roster card (the
  card the game shows the clan from) in the player store file. The responder keeps the store in memory
  while it runs and saves it over the file, and has no store command for the roster, so the write
  happens only while the servers are stopped: at once if they are, otherwise as soon as they stop while
  the page is still open (it checks every few seconds), and the page says which. It shows from the next
  launch. The same writer is used by `dress_guardian.py`. The player's own name is the sign-in name
  (`shadnet_npid` in the emulator's `users.json`), which this does not change. (A live clan change
  needs a responder store command; not built.)
- **Keep for next launch.** Copies the store files into `saved-guardian` under the data folder;
  the previous copy goes to `saved-guardian-backups` first.
- **Saved Guardians.** Lists Guardians saved in the store's `guardians` folder (class, level,
  Light). "Bring back" marks one in `guardian-swap.json` for `dress_guardian.py` to restore.

## The helper scripts

| File | What it does |
|---|---|
| `dress_guardian.py` | Makes the Guardian *in the world* wear and hold what the profile equips: it rewrites the equipment lists in the peer card and character record from the game's own art data, applies a saved clan name and tag and a chosen saved Guardian, and backs the store up first. It edits the store file, so run it while the servers are stopped (`--dry-run` shows what it would change). The launcher does not call it yet. |
| `grids.py` | Builds an item's talent grid (sights, perks, traits) with `d1-oracle` and `tools/ps4_setup/d1-talent-grid.py`. |
| `talent_node.py` | Applies a talent node choice to a subclass or item element and rebuilds the peer view's abilities and perks from the active nodes. Run by hand; it needs the `--active` / `--sets` options from the talent-grid pull request. |
| `audit_weapons.py`, `audit_items.py` | Check every weapon and equippable item the page offers against the game's data (slot, object, model, dyes) and write the list the page uses to mark what works. |
| `manifest_fetch.py` | Downloads DIM's two manifest archives (names, descriptions, icon names) into `D1_DIM_MANIFEST_DIR`, checking a pinned SHA-256. Runs by itself on the first start; `python manifest_fetch.py [folder]` runs it by hand. |
| `icon_net.py` | The connection to Bungie's public site for icons, shared by the page (one icon on demand) and `fetch_icons.py`. It resolves `www.bungie.net` through public DNS because a PC set up for the private server points that name at itself. |
| `fetch_icons.py` | Downloads every item icon into the icons folder, using the item database `d1-manifest-base.json.gz` in `D1_DIM_MANIFEST_DIR`. |

## Settings

| Variable | Default | What it is |
|---|---|---|
| `D1_ITEM_MANAGER_PORT` | `8777` | Port for the page. |
| `D1_ITEM_MANAGER_DATA` | `%LOCALAPPDATA%/d1reimagined/item-manager` | Saved copies, backups, icons, manifest. |
| `D1_STORE_DIR` | `%LOCALAPPDATA%/d1reimagined/player-store` | The responder's player store (same variable as the responder). |
| `D1_STORE_CONTROL` | the newest run's | The responder's store command file. None found: give, equip, remove, XP and currency refuse. |
| `D1_PROFILE_PUSH_FILE` | the newest run's | The responder's profile push file. |
| `D1_ORACLE` | the newest run's, else `d1paths` server bin, else `target/release` | `d1-oracle` executable. |
| `D1_EBOOT` | the newest run's, else the prepared plain ELF | The plain ELF the oracle reads (not the encrypted `eboot.bin`). |
| `D1_PKGDIR` | `<D1_GAME>/packages` | The game's packages. |
| `D1_STAGING` | `d1paths` staging | Staging folder (audits). |
| `D1_DIM_MANIFEST_DIR` | `<data>/manifest` | Folder holding DIM's `d1-manifest-base.json.gz` and `d1-manifest-strings-en.json.gz` for public item names and icons. Filled by the first start's download when empty. |
| `D1_ITEM_MANAGER_NO_FETCH` | unset | `1`: never download names or icons (offline use, tests). |

Nothing the tool writes goes into the repository (`state.json` is kept in `D1_ITEM_MANAGER_DATA`).
