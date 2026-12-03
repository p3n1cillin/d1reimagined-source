# Live captures, fifth batch (29 to 30 November 2026): Prison of Elders levels, Lost to Light, a quest chain

A community member who shared the earlier batches recorded ten more captures of Destiny 1 on Bungie's live servers, on an Xbox 360 (build 51539, the same plugin). The captures stay private; this note records what they cover and what they can check in the build 56578 work. Every value here is a 51539 test target, not a 56578 constant: it comes from build 51539 and has not been seen in the 56578 client. One console per capture, so each shows what the activity host sends to that console and what that console sends back. Players are P1..Pn; no ids, addresses or item numbers appear.

## Coverage

- Three Prison of Elders challenges: The Forever Eater (activities.tsv row 28, level 32), Machine Wrath (row 33, level 34) and Skolas's Revenge (row 38, level 35), Lost to Light heroic (239), Shadows at Twilight (226), Blood in the Garden (253), an orbit visit with no activity host, and three Tower visits (row 1).
- No capture has a public instance: every region record is private.

## What they check, and the result

- **Start slice sets.** Read from the client's own report: the three Prison of Elders levels start in slice set 8, Lost to Light heroic in 40, Shadows at Twilight in 0, the Tower in 24. All agree with our table except **Blood in the Garden, which starts in slice set 200** (our row said 0, a stand-in; it also reaches 104 about 104 s in). Rows 28, 33, 38, 226 and 239 are now captured starts with no value change; row 253 is corrected 0 -> 200. Slice set 200 exists in our `quest_nitrogen` table and is private, as in the capture.
- **Records.** Every sensor row each host served is in our world tables: Prison of Elders 567 of 567 (all in slice set 8, with none of ours unserved), Shadows at Twilight 43 of 43, Lost to Light 416 of 416 (in some slice set of its world), Blood in the Garden 173 of 173 (in some slice set).

## Who launches, and what a join looks like

- Two captures are member joins (Prison of Elders level 35, Lost to Light): a host-proxy request with the host's id, no launch message and no matchmaking search or advertisement. The host id arrives outside the captured traffic (probably the console's party layer: inference). The host's first membership image already has both simulation bits set, and both join incidents arrive 0.7 s later.
- Two captures are the console's own launch (levels 32 and 34), although the contributor remembered the other player as leader: host id zero, a launch message, the other player already in the occupancy mask, the second simulation bit 3.5 to 4.0 s later (2.1 to 2.5 s in the five-player raid). A two-player launch has the same shape as a five-player one.
- The host's own join-result byte agrees with the launch message's presence in all ten files.

## Prison of Elders: round structure

- The lifetime row (global group) drives it: 3 = a step is running, 9 = a 9-second step-end window then back to 3, 0 = restart after a wipe, 6 = complete, 7 = 30.1 s later (the raid's equivalent is 300 s; timer fields are in deciseconds).
- Level 35 has six rounds plus a final step; levels 32 and 34 have five rounds plus a final step. Round lengths 196 to 868 s. One wipe in each of the 32 and 34 runs, none in the 35 run.
- A wipe has the raid's shape: the client reports a death, the host sends the hard-wipe incident with one insertion point, the lifetime goes 3 -> 0 -> 3 within 3 s, and the same step restarts.
- Five payload-free marker incidents arrive 10 to 26 s after the starts of steps 2 to 6, in the same order in all four Prison of Elders captures we hold (levels 28, 32, 34, 35). The final step is marked by two insertion-point incidents and one more, and the hard-wipe row switches from armed to unarmed.
- The post-game window is 30 s. The chest is 2 new item instances (levels 32, 34) or 5 (level 35) plus three currency pushes within about 2 s of the completion event.
- Group use per step differs per level (which row groups each step updates), over the same shared 567 rows.

## Modifiers are not visible on the wire

The three hosts serve identical first-image bodies for all 567 rows (only two player slots, the clock and the lifetime stamp differ), objective rows never change value, the per-step incidents are identical across levels and no incident carries a value. The client's UI reads a skull-modifier structure from the activity definition, so modifiers most likely come from the definition, not the host link (inference, to confirm in the definition). The contributor says level 35's last-round modifiers rotate weekly and levels 32 and 34 are fixed; one capture of each cannot test that.

## Quest chain (No Time to Explain)

- It is one quest item in one profile slot whose content index steps, driven by two requests only: an inventory item action and a vendor interaction. The orbit visit is a single item action followed by one profile push that empties the consumed item, empties one more slot and creates the quest item. Each Tower conversation is one vendor interaction whose response carries the new profile version and a push that steps the item by one; each mission completes with an unsolicited push 0.3 to 1.7 s before the completion event (stepping by two) plus one new key item. The last conversation grants the gun and removes the quest item; before it a key item is moved, then spent at a vendor.
- Two expected steps never appear inside any capture (around Shadows and Blood), probably pushed at launch outside the captured windows.
- Shadows at Twilight is a minimal real activity host: its own launch, the 43 rows of our one slice set (three groups), one objective row, one member, a normal completion chain with one extra incident, and about 86 client position-style reports. It lasts about 4 minutes.

## Lost to Light

- The heroic run (row 239) takes a different path from the normal run (row 238), and the difference is host-visible: shared-group objective rows 23 and 26 are used (activated at 640 and 686 s; 26 completes the mission) where the normal run uses row 20; the client's slice set goes 24 -> 64 -> 56 (the normal run stays in 24); four extra row groups appear; one extra incident arrives with the completion chain.
- The no-death condition is not visible as a flag, row or incident. The capturing console died once, after the branch had started, so a check, if there is one, happens earlier (client, or host from death reports). One run cannot separate the heroic variant from a no-death condition.
- Rewards: one claim yields three new item instances 0.4 s before completion and one more after leaving; 3 claims, 6 new instances and 14 currency pushes in all. Which are the guaranteed items cannot be told without resolving the item table.

## Open, and what would settle it

- Boss rounds are not marked on the wire, modifiers cannot be tied to anything, two quest steps are outside the captures, and several incidents seen in these runs are not decoded.
- A second capture of the level 35 run from another week would settle the modifier question: a different order of the optional incident pair, or a changed row, if the rotation is host-side; identical rows and incidents if not.
- A capture of Lost to Light heroic by a player who never dies, and one by a player who dies before the branch, would separate the heroic path from a no-death condition.
