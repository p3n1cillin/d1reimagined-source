<!-- SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors -->
<!-- SPDX-License-Identifier: GPL-2.0-or-later -->
# Item manager

A small local web page for looking at and changing what your Guardian carries while the game runs on
the private server. It runs on this PC only (it answers `127.0.0.1` / `localhost` and nothing else,
and live responder detection via `tasklist` is Windows-only for now), uses only the Python standard
library, and reads the game's own item data through `d1-oracle`.

```
python tools/item_manager/item_manager.py            # serves http://127.0.0.1:8777
python tools/item_manager/item_manager.py --check    # prints what it found and exits
```

Every change goes through the responder's store command file (`D1_STORE_CONTROL`) or its profile
push file (`D1_PROFILE_PUSH_FILE`), the same paths the game's own actions take, so the game sees each
change on its next profile update. With either variable unset, the actions that need it refuse with a
message saying so; the page still opens and shows the item list.

Set XP, subclass XP and currency use the store commands `set-xp`, `subclass-xp` and
`account-stack` (added to `d1-responder`'s player store in the companion pull request). Without
them those three buttons get "unknown command" from the responder; everything else works.

## What the page does

- **Item list.** Every item in the game's content table (about 7,000), from
  `ps4/fixtures/56578/items/item-content-index.tsv`, enriched with public item names, descriptions,
  stats, and icon filenames when DIM's public Destiny 1 manifest archive (`d1-manifest-base.json.gz`
  and `d1-manifest-strings-en.json.gz`) is placed under `D1_DIM_MANIFEST_DIR` (defaults to
  `<data>/manifest`). Without that manifest folder the page still runs cleanly and lists items by
  content index, type, and slot with placeholder names/no icons.
  Tabs cover Weapons, Armour, Ghosts, Ships, Sparrows, Shaders, Emblems, Emotes, Ornaments, Masks,
  Artifacts, Subclasses, Consumables, Engrams, Currency and Quests & misc. Sort by name, rarity,
  type or item number; advanced search narrows to one type, givable items, instanced items or items
  the Guardian holds, across all tabs. Icons show if they have been downloaded (`fetch_icons.py` in
  the companion CLI tools PR).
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
  `guardian-name.json` in the store folder. `dress_guardian.py` writes them into the roster card.
  The player's own name is the sign-in name (`shadnet_npid` in the emulator's `users.json`), which
  this does not change.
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
| `fetch_icons.py` | Downloads item icons from Bungie's public site into the icons folder, using the item database `d1-manifest-base.json.gz` in `D1_DIM_MANIFEST_DIR`. It resolves `www.bungie.net` through public DNS because a PC set up for the private server points that name at itself. |

## Settings

| Variable | Default | What it is |
|---|---|---|
| `D1_ITEM_MANAGER_PORT` | `8777` | Port for the page. |
| `D1_ITEM_MANAGER_DATA` | `%LOCALAPPDATA%/d1reimagined/item-manager` | Saved copies, backups, icons, manifest. |
| `D1_STORE_DIR` | `%LOCALAPPDATA%/d1reimagined/player-store` | The responder's player store (same variable as the responder). |
| `D1_STORE_CONTROL` | unset | The responder's store command file. Unset: give, equip, remove, XP and currency refuse. |
| `D1_PROFILE_PUSH_FILE` | unset | The responder's profile push file. |
| `D1_ORACLE` | `d1paths` server bin, else `target/release` | `d1-oracle` executable. |
| `D1_EBOOT` | `<D1_GAME>/eboot.bin` | The game executable the oracle reads. |
| `D1_PKGDIR` | the packages folder next to the eboot | The game's packages. |
| `D1_STAGING` | `d1paths` staging | Staging folder (audits). |
| `D1_DIM_MANIFEST_DIR` | `<data>/manifest` | Folder holding DIM's `d1-manifest-base.json.gz` and `d1-manifest-strings-en.json.gz` for public item names and icons (optional). |

Nothing the tool writes goes into the repository (`state.json` is kept in `D1_ITEM_MANAGER_DATA`). Companion helper scripts (`dress_guardian.py`, `grids.py`, `talent_node.py`, `audit_*.py`, `fetch_icons.py`) ship in the follow-up PR.
