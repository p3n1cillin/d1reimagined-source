# Live captures, fourth batch (22 to 25 November 2026): coverage

The Discord member who shared the earlier batches recorded 32 more captures of Destiny 1 on Bungie's live servers, on an Xbox 360 (build 51539, the same plugin). Two further files in the same upload were repeats of files from the last batch under new names and were ignored.
The captures stay private; this note records what they cover and what they can check in the build 56578 work. Values read from them are 51539 test targets, not 56578 constants: every start and timing here comes from build 51539 and has not been seen in the 56578 client.

## Coverage

| Kind | Activities |
|---|---|
| Strike (1) | Echo Chamber, a complete run this time (the earlier one stopped before the boss) |
| Sleeper Simulant quest (8) | Blighted Coven (the first real capture of it), The First Firewall, Shadow Call, The Archive replayed for the quest, three orbit steps with no activity (entering the code, dismantling for a node, finishing the core) and the Tower turn-in of the core |
| Other missions and Tower (2) | the long hidden-ghost route of Paradox, and the Cult Ghost turn-in in the Tower (its tail is a session the contributor says was modified, so it is not used) |
| Prison of Elders level 28 (3) | two failed attempts with two players that never found a game, and one complete matchmade run with three players |
| Taken War quests (4) | Venus and Mars patrol steps and the two Reef turn-in visits |
| Wolves of Mars quest (10) | patrols on Venus, Mars and the Moon, A New Den, Knock Knock, The Prime's Path, and four Reef turn-in visits |
| No Time to Explain quest (4) | a Venus patrol step, an orbit step and two Tower turn-in visits (one after the daily reset) |

Notes on the set:
- 26 captures carry activity-host traffic and decode with the existing tools. The four orbit captures and the two failed Prison of Elders attempts have none, but their services traffic reads in plaintext.
- Every mission, strike and arena capture carries the host's activity-complete event; the patrols, the Tower and the Reef do not.

## What they check, and the result

- **Start slice sets.** 10 activities now have a live first slice set where our table had a stand-in or a derived one. For six of them our stand-in was wrong (Blighted Coven, The First Firewall, the Moon patrol, A New Den, Knock Knock and The Prime's Path); for the other four the stand-in was right (Shadow Call, the Paradox variant, the Tower, Prison of Elders 28).
  Every slice set the live client reported exists in our table, and every region the live host advertised as public is public in ours. The activities table now carries these ten as captured starts, with the twins and same-world rows that follow them.
- **Records.** Over a whole mission, every record the live host served is in our generated world's table in all 26 hosted captures, except the Tower plaza: the same ten cast records are missing from our Tower in all four Tower captures here and in the earlier Tower capture, so the live server's choice is fixed, not random.
- **Public instances.** All 21 public-instance starts have a fixture, and the live first list contains the whole fixture each time. No new public fixture is needed from this batch.
- **First full lists.** The live host's first list is partly in other slice sets of the same world, as before; Prison of Elders 28's first list is wholly inside our generated list.
- **Ambassador release timing.** Nine more starts agree with the rule from the earlier notes: about 10 seconds after the first publish when the client starts its own public instance, about 6 seconds when it joins another player's, and well under a second when the first region is private.
- **Quests and inventory.** The quest steps are ordinary plaintext inventory traffic, in three shapes: a mission or patrol completion makes the host push the next quest item a fraction of a second around the activity-complete event, followed by a small flags message from the client; a turn-in at a vendor is one "vendor interact" request with a no-sale marker that our responder does not serve yet, and the answer is the next quest item; the Sleeper Simulant "code" is a series of node activations on four quest items, each series ending in a new item.
  Three whole chains are in the data (Wolves of Mars with nine consecutive steps, Sleeper Simulant with its Ikelos core nodes, No Time to Explain's Shatter and Lakshmi steps). Public events credit the Ikelos core by an unsolicited push to one profile slot.
- **Multiplayer.** A client starts an instance with one host-proxy request for id zero followed by a launch message, and joins one with the host's id and no launch message. The second and third player of a patrol or Prison of Elders appear in the host's membership as occupancy first, simulation 2.3 to 2.4 seconds later; leaves run the other way.
  A shared host sends each incident once per present player (the three-player Prison of Elders run shows its completion chain three times, a public event shows three copies).
  One capture shows the peer relay messages (300/301) that our responder does not answer yet.
- **Prison of Elders level 28.** There is no refusal message for a short fireteam: the two-player searches get empty answers for about ten minutes and the client then deletes its own advertisement and stops. The advertisement's open-slot field falls from two to one as the fireteam fills, the search always asks for three, and the complete run joined a game that already had three members.

## Open after this batch

- Which content field gives the next quest item for a vendor interaction with the no-sale marker (needs a look at the 56578 client).
- Whether the 56578 client accepts one copy of an incident per member in a shared instance (needs two clients in the lab).
- Value-level comparison of the Tower's ten cast records and of the first lists (this batch is key-level only).
- The peer relay exchange (300/301), and the exact time of the contributor's reset in the Cult Ghost capture.
