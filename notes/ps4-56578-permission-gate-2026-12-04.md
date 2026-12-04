# PS4 56578: the activity permission gate, read in game (4 December 2026)

**Result.**
- King's Fall (activity 160), Vault of Glass (12), Cayde's Stash (241) and The Dreadnaught (275) are refused by the client
  before their world loads: "Activity … is lacking permissions -- world-transition not allowed".
  The DLC check passes for all of them. It is the permissions check that fails.
- Earlier probes watched the client's flag test while that check ran. They saw a single read of flag 2838,
  and served 2838 did not help. That read is a background world update (0x546f20, called from 0x90c8d0);
  the probe had attached after the gate had already run.
- A probe armed earlier, at `setup:activity_session_creation`, caught the gate itself for 160 (runs pg160a,
  pg160b1, pg160d1). The rating part passes; the fireteam and leader requirement lists fail.
- Each list is an AND that stops at its first false expression. One flag at a time was read until each
  list passed:
  - pg160a, plain store: 3390 clear (true), 307 clear (true), 435 clear (false).
  - kf2 and pg160b1, with 307, 435 and 3390 all served: still refused. The first expression read 3390 = set
    and was false, so it wants 3390 **clear**.
  - pg160d1, with **435 set** and 307 and 3390 clear: **the gate passes** ("Starting world-transition").
- Each pass below is one probe, with flags seeded into a lab store; it is not how a real account gets them.
- King's Fall's lists, both the same, are six expressions: 3390 clear, 307 clear, 435 set, 2668 set, 5021
  set, and one that reads 834, 833 and 830, satisfied by 834 set with 833 and 830 clear.
- With those flags, King's Fall loaded and our authored script ran phases 0 to 5 with the lab assist (run
  kf3): the Hall of Souls, the jumps, the Totems, Warpriest, the Transept and Golgoroth. About a minute after
  phase 6 moved the client into Golgoroth's Cellar (a new slice set), the emulator exited: the known crash
  at area changes, not the gate.
- Vault of Glass (12) was refused by the same gate (vog1). Its probe (pg12c1) found the fireteam list
  passing and the leader list stopping on flag **128** unset. With 128 served, the gate passed (pg12c2).
  Its lists: 3390 clear, 307 clear, 2668 set, the 834/833/830 expression, and (leader only) 128 set.
- Common to both raids: 3390 clear, 307 clear, 2668 set, 834 set. King's Fall adds 435 and 5021, and Vault
  of Glass adds 128 for the leader.

**Build:** 56578. **Emulator:** deployed `d1` build (sha prefix EF16CBDA). Lab runs: ps241r1, ps275r1, pg160a,
pg160b1, pg160d1, kf1, kf2, kf3, vog1, pg12c1, pg12c2, vog2. Offline values are marked as such.

## The gate (build 56578, eboot-relative)

The world-transition task 0x7a8dd0 refuses with "is lacking permissions" (the string is referenced at
0x7a91f4 and 0x7a9259). The predicate is 0x547ef0(character, activity). It calls 0x2648d0, which writes
three bytes, and returns `A && B && (override ? true : C)`:

| Part | Code | What it checks | pg160a, activity 160 |
|---|---|---|---|
| A | 0x2680a0 | rating (`activity_def+0x8c`, result != 7) | 1 |
| B | 0x267ca0 → 0x267bc0 | fireteam requirement list (iterator 0x263b70), each an unlock expression run by the VM 0x28e590, then a deny-list (0x28a620) | 0 |
| C | 0x267b50 → 0x2679e0 | leader requirement list (iterator 0x263ad0), the deny-list, then the fireteam list | 0 |

- The expression VM reads a flag through 0x28cfe0 (`plane[index] == 2`), which is the same plane the
  served unlock flags fill.
- The override is a profile-record comparison and is not a server value.
- This is the 56578 counterpart of 01.29's 0x546e70, as described in d1preservation's `design/grants-and-unlocks.md` §3.3.

## How it was read

`d1-watchwrite.py` set execute breakpoints, using debug registers only, from `setup:activity_session_creation` for 120 s:
- 0x547f78: the predicate's join, where `al` is the verdict and `[rbp-0x29]`, `[rbp-0x2b]` and `[rbp-0x2a]` are A, B and C;
- 0x28cfe0: the VM's flag read;
- 0x28e590: the VM entry;
- 0x7a91f4: the refusal.

On the game's main thread, the hits before the verdict were three VM calls from the B path (return 0x267c49)
and three from the C path (0x267a79). Each read one flag: 3390, 307 and 435. Each read zero.

## Flag identities

These are 56578 runtime indices (the client's master flag table, 7,731 rows):

| Index | Hash | Storage kind / sub |
|---|---|---|
| 307 | 2808491467 | 2 / 3 |
| 435 | 1380037863 | 0 / - |
| 3390 | 1303059096 | 2 / 229 |
| 128 | 754190209 | 0 / - |

The names of 307, 435, 3390 and 128 are not known. Two of them must stay clear, like the Tower's 308 and 3391 (their neighbours,
not the same flags). Serving every flag is therefore wrong: 3390 set closes King's Fall.

## Open

- Cayde's Stash and The Dreadnaught: their gate loops have not run yet.
- How a real account gets these flags (a completion, a quest step, a DLC entitlement). The lab seeds them into its
  store; serving them by default needs that answer first.
- Whether these flags also gate Wrath of the Machine (380).
- What the three flags mean. 3390 and 307 must be clear, which suggests that "not yet done" markers are part of the requirement.
