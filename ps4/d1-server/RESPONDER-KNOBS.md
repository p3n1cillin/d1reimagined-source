# d1-responder environment knobs

Generated from `KNOBS` and `rewards::KNOBS` in `d1-responder`. Regenerate with:

```sh
cargo run --manifest-path ps4/d1-server/Cargo.toml --bin d1-responder -- --knobs
```

| Knob | Default | Meaning |
|---|---|---|
| `D1_RESPONDER_LOG_TIME` | `0` | 1 = prefix every log line with the UTC time |
| `D1_MM_LIVE_REPLIES` | `0` | 1 = answer matchmaking searches (no sessions found) and advertisements (an id) as the live services did |
| `D1_BAP_DUMP_DIR` | `<unset>` | write every decrypted inbound BAP body, whole, to this directory |
| `D1_BAP_FIFO` | `1` | ⭐ correlation table ON. 0 = legacy immediate-write (reproduces the Weasel) |
| `D1_BAP_DEADLINE_MS` | `2000` | ⭐ R2: synthesise a 500 for a head older than this. [U] guess |
| `D1_BAP_TICK_MS` | `250` | ⭐ how often to check the deadline with no inbound frame |
| `D1_AH_MANAGER` | `1` | ⭐ answer BAP msg 6 with msg 7 (hands the client an activity-host id) |
| `D1_AH_HOST_TOKEN` | `0xD100000000000A01` | ⭐ msg 7 host_token. MUST be non-zero or 0x594320 issues nothing |
| `D1_AH_HOST_TEXT` | `<D1_AH_IP>:<D1_AH_PORT>` | ⭐ msg 7 host_text, 128B NUL-padded. Contents are [U] |
| `D1_AH_PROXY` | `1` | ⭐ answer BAP msg 16 with msg 17 (resolves the AH id to an address) |
| `D1_AH_IP` | `<D1_BAP_IP>` | ⭐ address msg 17 resolves to |
| `D1_AH_PORT` | `<D1_BAP_PORT>` | ⭐ port msg 17 resolves to; defaults to the primary BAP port |
| `D1_AH_ENDIAN` | `be` | ⛔ msg 17 byte order. `le` REPRODUCES A FAILED RUN - see the note at the send site |
| `D1_MM_CONFIG` | `1` | ⭐ answer BAP msg 42 with msg 43 (matchmaking configuration, f4 present) |
| `D1_AH_PUSH_100` | `0` | ⭐ send the msg 100 push. ✅ UNBLOCKED - header class 6 is 32 bytes |
| `D1_AH_PUSH_102` | `0` | ⭐ attempt the msg 102 push. Refused: 102 is not on the accept-set |
| `D1_AH_RECIPIENT` | `<D1_ACCOUNT_SOID>` | ⭐ msg 100 recipient_id. A wrong value is a SILENT drop |
| `D1_AH_UDT` | `10` | ⭐ msg 100 user_defined_type |
| `D1_AH_PAYLOAD` | `<empty>` | ⭐ msg 100 payload, hex |
| `D1_AH_LOG_TEXT` | `d1-responder` | ⭐ msg 102 text |
| `D1_SIGNON_HEX` | `<unset>` | raw /SignOn response body override |
| `D1_SIGNON_TYPESWEEP` | `<unset>` | sweep response_type across retries |
| `D1_SIGNON_SILO` | `12345` | signon f5 silo_id |
| `D1_SIGNON_ENV` | `live` | signon f13 environment |
| `D1_BAP_IP` | `10.77.0.2` | signon f2.6 - where the client dials BAP (LITTLE-endian packed) |
| `D1_BAP_PORT` | `3075` | signon f2.7 - NOT 3074, the guest binds that itself |
| `D1_CLIENT_IP` | `10.77.0.2` | signon f14 client_external_ip (BIG-endian packed) |
| `D1_MANIFEST_URL` | `http://cdn.deadorbit.net/manifest.bin` | signon f4.3 engine-config key 100 |
| `D1_MANIFEST_FILE` | `<unset>` | ⚠ UNSET SERVES A 2-BYTE MANIFEST - 0 packages, dies in bap_signin |
| `D1_MANIFEST_HEX` | `<unset>` | manifest body override |
| `D1_UPLOAD_DIR` | `/tmp/d1-uploads` | where guest crash uploads land |
| `D1_BAP_REPLY_HEX` | `<unset>` | raw unsecured BAP reply (probe escape hatch) |
| `D1_BAP_SHELLO` | `<unset>` | answer channel-startup with a secure hello instead |
| `D1_BAP_SEQ` | `<hello seq + 1>` | secure-hello response sequence |
| `D1_SUB_ACK` | `1` | answer 0x000C. echo = ACK + echoed body. ⚠ 0 is a 500 at the deadline under FIFO, not silence |
| `D1_ANSWER_FAMILIES` | `<unset>` | families to answer with a body on their subscription, e.g. 0,2 |
| `D1_ROSTER_DIR` | `<unset>` | ⭐ family-2 roster fixtures from `d1-oracle roster build` (f<fam>t<type>-<key>.bin). Default OFF; FAMILY 2 ONLY - a family-0 object substitutes the rich fill and BLANKS the plate |
| `D1_RESEND_FAMILIES` | `<unset>` | ⛔ re-send family answers as BASELINES - at state 3 that PURGES to the keep-list (0x56B2D0). Use D1_FAMILY4_INVALIDATE for family 4 |
| `D1_ACK_PROFILE_SETUP` | `1` | answer 0x0015 (UPO) and 0x0020 (user message). ⚠ 0 becomes a 500 under FIFO |
| `D1_CFG_COOKIE` | `0` | 0x0013 client_config cookie |
| `D1_INACTIVITY_MS` | `<unset>` | 56578 signon: the PvE idle limit in ms (engine-config key 1020, client default 900000 = 15 min) |
| `D1_SOCIAL_INACTIVITY_MS` | `<unset>` | 56578 signon: the social idle limit in ms (engine-config key 1022, client default 3600000 = 60 min) |
| `D1_CFG_SOCIAL_MM_ID` | `0` | 0x0013 social_matchmaking_id |
| `D1_AIDT` | `<unset>` | online id for platform_to_investment_response |
| `D1_INV_STATUS` | `200` | ⚠ ignored when D1_BAP_FIFO=1 - drain writes 200 |
| `D1_INV_PAD` | `0` | zero bytes of argument bitstream to append |
| `D1_INV_SILENT` | `<unset>` | ⚠ violates R2 by construction; under FIFO these become a 500, not silence |
| `D1_503_SOID` | `<unset>` | answer 503 with the account SOID per its own schema |
| `D1_503_RAW` | `<unset>` | exact 503 argument bitstream, hex |
| `D1_503_FIELDS` | `<unset>` | 503 field probe, value:bits pairs |
| `D1_205_RAW` | `<unset>` | ⭐ 205 body override - MUST agree with D1_503_RAW on the shared 0x80801941 |
| `D1_ACTIVITY_FOLLOW_FILE` | `<unset>` | write each kind-4 matchmaking request's activity hash here (read by the Activity Host) |
| `D1_UNLOCK_CLOCK` | `<unset>` | ⭐ the unlock schedule clock in 0x80801941 field [1] on BOTH 503 and 205: `now` = the Unix seconds at responder start (frozen per process so 503 and 205 agree), a decimal integer = that Unix-seconds value; unset/empty/0 = off (bodies as before). Dated flags (435 TTK, 128 VoG) apply only when the clock is sent. Not applied to D1_503_RAW/D1_205_RAW |
| `D1_UNLOCK_FLAGS` | `<unset>` | ⭐ unlock-flag INDICES (<= 50) served on BOTH 503 and 205, decoded back before use |
| `D1_504_RAW` | `<unset>` | 504 login_character body override |
| `D1_701_RAW` | `<unset>` | 701 body override |
| `D1_702_RAW` | `<unset>` | 702 body override |
| `D1_206_BODY` | `<unset>` | 206 body OVERRIDE - ⚠ REFUSED unless its span is for the family the client asked for |
| `D1_206_SPAN` | `1` | ⭐ answer fetch_family with the requested family's span. =0 restores the pre-2026-08-10 no-span 0x10 |
| `D1_206_TAIL` | `<unset>` | 206 body 0x10 + tail - CANNOT express a span |
| `D1_ACCOUNT_SOID` | `0xD100000000000001` | account SOID; must be stable across runs |
| `D1_CHARACTER_SOID` | `0xD100000000000101` | character SOID |
| `D1_PROFILE_SOID` | `0xD100000000000201` | profile SOID |
| `D1_PROFILE_FILE` | `<unset>` | oracle-encoded profile object |
| `D1_CHARACTER_FILE` | `<unset>` | oracle-encoded character object |
| `D1_ACCOUNT_RSAT` | `<unset>` | account payload override - profile NOT sent |
| `D1_ACCOUNT_FILE` | `<unset>` | oracle-encoded account object, served with D1_PROFILE_FILE (e.g. currencies in field [6]) |
| `D1_PUSH_ON_IDLE` | `1` | Deliver profile/account/loadout pushes as soon as the connection is idle (0 = wait for the 5 s echo) |
| `D1_ITEM_LOCK` | `1` | Keep an item lock (406) in the store; 0 = accept it without keeping it (the lock is lost) |
| `D1_ORACLE_SERVE` | `1` | Run one d1-oracle process for every codec call instead of one per call (0 = one per call) |
| `D1_ORACLE_WORKDIR` | `<unset>` | Working folder for the d1-oracle calls a live equip makes (art arrangement, default dyes, weapon stats) |
| `D1_TALENT_NODE_TOOL` | `<unset>` | tools/item_manager/talent_node.py: a talent node chosen in game (802) is applied and pushed; unset = logged only |
| `D1_PYTHON` | `python` | The Python that runs D1_TALENT_NODE_TOOL |
| `D1_VEHICLE_OBJECT` | `<unset>` | Object record for an equipped sparrow whose definition names none (equipment entry 10) |
| `D1_WEAPON_OBJECT_OVERRIDES` | `<unset>` | content=object,...: weapon object records used instead of the art table's on a live equip |
| `D1_DISCORD_STATUS_FILE` | `<unset>` | Path of the Discord presence status file (JSON: details, state, image keys, start, updated). The responder writes it at sign-on (orbit); the activity host writes the activity it serves. Unset = off |
| `D1_UNLOCK_SLOTS` | `<unset>` | 1 = at sign-in, open a weapon slot (profile completion sub 615 primary, 616 special, 614 heavy) when the stored inventory holds an item in that weapon bucket (0x02, 0x03, 0x04), as a pickup does (#776), so a store saved before that rule no longer keeps a held special or heavy weapon behind a padlock. An empty bucket stays padlocked. Needs the player store. Unset/anything else = off, as before |
| `D1_ITEM_LEVEL_CAP` | `<unset>` | 1 = opt-in cap on an item's value (level plus quality bonus): a dropped or infused item above it becomes exactly it. Any positive level enables it (60 holds Attack/Defense at 400). The game's own curves continue past 60 (stat-curves.json: 70 gives 500, 80 gives 600), so the cap is our choice, not a game limit. Unset/0 = off, items are as the game gives them |
| `D1_ROSTER_CARDS_PROFILE_SOID` | `<unset>` | 1 = serve the roster cards (peer view 0/1, roster card 2/1) under the character's profile SOID, with the contacts linked to it, and push an equip's peer card under it too. The character screen's nameplate looked the peer view up by the profile SOID and found nothing under the fixtures' link key. Based on one observation (10 Dec), unverified in game. Needs D1_EBOOT and the player store. Unset/0 = cards as stored, as before |
| `D1_CHARACTER_USER_DATA` | `<unset>` | 1 = keep the character user data the client saves with investment 702 (what the inventory remembers, such as the items already looked at; player store) and write it into the profile's field [7] at sign-in. Needs D1_EBOOT and the player store. Unset/0 = off, as before |
| `D1_ACCOUNT_USER_DATA` | `<unset>` | 1 = keep the account user data the client saves with investment 701 (the Settings choices; player store, else session memory per account) and serve it back in the account's field [5] at sign-in and on account pushes. Needs D1_EBOOT. Unset/0 = off, as before |
| `D1_ORBIT_DESTINATION` | `2468353467` | last_orbited_destination; 0 = unset |
| `D1_PUSH_CHARACTER` | `1` | push the character family at the trigger |
| `D1_PUSH_AT` | `relay` | push trigger: relay \| investment \| echo |
| `D1_PUSH_AFTER_206` | `0` | 1 = with D1_PUSH_AT=echo, hold the push until the client's 206 fetch_family has been answered on the primary connection (an echo that beats the 206 otherwise gets baselines the client rejects). 0 = off, push on the first echo |
| `D1_PUSH_AFTER_206_MAX_ECHOES` | `4` | D1_PUSH_AFTER_206 fallback: after this many primary-connection echoes with no 206, push anyway (warns once) |
| `D1_PUSH_FAMILY` | `3` | families to push, in order (4 then 3 is the subscribe order) |
| `D1_QUEUEZ_PROBE` | `<unset>` | empty = family header with 0 objects |
| `D1_FAMILY4_INVALIDATE` | `ping` | ⭐⭐ re-deliver family 4 as a DELTA on the first echo after the baseline, so 0x574440(4) clears the availability cache and 0x25FF40 rebuilds the plane. ping = 0 objects (purge-free) \| objects = verbatim re-stamp \| 0 = off |
| `D1_FAMILY4_VERSION` | `<baseline version + 1>` | the delta's family version. 0x56AF60 accepts only prev+1 and NAMES the value it expected when it refuses |
| `D1_FAMILY4_SERIAL` | `0` | ⚠ objects mode only: account field [2] (+0x60) = N, which makes 0x56B5F0's memcmp differ so the object is announced as an UPDATE. NOT needed for the invalidation; +0x60's inertness is [U] |
| `D1_EMPTY_ROSTER` | `<unset>` | ⭐⭐ roster with 0 characters AND an account-only family 4 (no profile object, +0x68 ABSENT) - client offers CREATION and STAYS in it. ⭐ D1_CHARACTER_SOID=0 does the same |
| `D1_CHARACTER_SELECT` | `<unset>` | ⭐ 1 = a returning account stops at the character select screen: the sign-in family 4 withholds the profile (account field 3 + the 4/1 object) until the client sends 504, then delivers it as a delta. Empty roster and post-501 unchanged |
| `D1_LIGHT_FROM_GEAR` | `<unset>` | ⭐ 1 = with the player store on, the served profile (0x80801743) carries no stat override (present byte 0, entries {0xFF,0}; 56578 +0x6FDC/+0x6FE0), so the client derives Light from the equipped gear; sign-on, every re-encode and an adopted push are cleared. Unset = the profile keeps its override |
| `D1_NO_ROSTER` | `<unset>` | family 3 = character only |
| `D1_CHARACTER_LIFECYCLE` | `1` | ⭐ answer investment 501/502/505/506 (create/delete/signout/customize). DEFAULT ON since 2026-08-10 - measured: the proven route never SENDS them. =0 opts out |
| `D1_CREATED_CHARACTER_SOID` | `0xD100000000000101` | SOID minted in the 501 create_character reply, then served as family 3/1 + 4/1 |
| `D1_CHARACTER_TRANSCRIPT_DIR` | `$RUN_OUT` | where create-character-<t>.txt/.bin land |
| `D1_UNLOCKS` | `<unset>` | family 4/type 4: key \| <path>. ⚠ default OFF, orbit was reached without it |
| `D1_FAMILY42` | `<unset>` | family 4/type 2 key-only object |
| `D1_INVENTORY` | `capture-rig/inventory` | family 4/type 3 item elements (dir or file) |
| `D1_ITEM_SOID_BASE` | `0xD100000000000301` | first item instance SOID |
| `D1_ITEM_GRIDS_ON_SERVE` | `0` | 1 = served fixture items whose element says talent grid 0xFFFF but whose definition has a grid are served with it (grid index, ordinal, XP 0, auto-unlock nodes active). Offline only: node-state bytes decoded from the client's readers, never seen served |
| `D1_PROGRESSIONS` | `<unset>` | family 2 elements - where LEVEL and LIGHT live |
| `D1_PROGRESSION_ROOT` | `<unset>` | family 2 root payload |
| `D1_PROGRESSION_KEY_BASE` | `0xD100000000000401` | fallback progression key |
| `D1_ORACLE` | `d1-server/target/release/d1-oracle` | native encoder used to stage loadouts |
| `D1_RSAT_NATIVE` | `1` | the client's codec in process (d1-rsat) for profile and item objects; 0 = a d1-oracle start per call (2.2 s each) |
| `D1_LOOT_GRANT` | `<unset>` | NONCE=SOID:FILE[\|PROFILE][;…] - the item a claimed world drop delivers |
| `D1_ITEMS_MATCH_PROFILE` | `on` | 0 = off - at sign-on, each profile-slot instance's item element names the slot's item (else the client won't equip it); missing ones are built from D1_VENDOR_ITEM_TEMPLATE |
| `D1_LOOT_GRANT_AT_SIGNIN` | `<unset>` | 🧪 NONCE - that D1_LOOT_GRANT entry's item is in the inventory from sign-in (lab, F53) |
| `D1_LOOT_GRANT_ROSTER` | `<unset>` | roster fixtures served after a loot grant |
| `D1_PROFILE_PUSH_FILE` | `<unset>` | on-demand family-4 profile delta: write this file (plus optional .item/.soid) to push it |
| `D1_ACCOUNT_PUSH_FILE` | `<unset>` | on-demand family-4 account delta: write this file (a client-encoded account) to push it |
| `D1_SOCIAL` | `0` | 1: stream I's social services on 901-905 and 402-405 (vendor rules, vault, Postmaster, refunds, bounties, Armsday, Cryptarch); social_hooks.rs |
| `D1_AOT_STUB` | `0` | 1: at startup log `stub: Age of Triumph record book <row>` for the record-book progressions in the rewards tables (data only, challenge rules not built); age_of_triumph.rs |
| `D1_CLAN_STUB` | `0` | 1: log `stub: clan request` for BAP clan messages (44/45); recognition only, no clan service, replies unchanged; social_hooks.rs |
| `D1_SOCIAL_STOCK` | `0` | 1 (with D1_SOCIAL): refuse sales outside the vendor's current stock (the placeholder rotation) |
| `D1_DISMANTLE_YIELDS` | `<unset>` | a sourced dismantle yields table (content<TAB>content:quantity:bucket, ...); its rows win over the placeholder ones (integration review, finding 32) |
| `D1_DISMANTLE_PLACEHOLDER` | `0` | 1 (with D1_SOCIAL): dismantles give the labelled PLACEHOLDER yields of inventory_ops::PLACEHOLDER_YIELDS |
| `D1_VAULT_VENDOR` | `<content: 26>` | override the Vault's row in the client's vendor table (903/902 to it store and take) |
| `D1_POSTMASTER_VENDOR` | `<content: 20,36>` | additional Postmaster row; both exported variants are recognized (903 to it collects) |
| `D1_CHARACTER_CLASS` | `0` | the served character's class for stream I's rules (0 Titan, 1 Hunter, 2 Warlock) |
| `D1_CHARACTER_LEVEL` | `40` | the served character's level for stream I's rules (sale requiredLevel) |
| `D1_ACTIVITY_RULES` | `<content: 653>` | override rows of the exported 56578 activity launch programs (director::parse_rules) |
| `D1_STARTING_KIT` | `<unset>` | a starting-kit file, or content for the exported first default-gear list; grant policy remains unverified |
| `D1_CREATION_FLAGS` | `<unset>` | content: a created Guardian's completion record (profile field [11]) is its class/race creation record's (subs 341, 673, 693, 706, 826 = 2; new-guardian-defaults.json) instead of the served save's |
| `D1_MP` | `0` | MP(H): 1 = multiplayer services (identities, fireteams, the 42/43 matchmaking directory, PSN sessions); mp.rs, d1-mp |
| `D1_MM_CONFIG_FILE` | `<unset>` | MP(H): the kind-4 matchmaking configurations (ps4/fixtures/56578/matchmaking/configurations.json) |
| `D1_MP_ACCOUNTS` | `<unset>` | MP(H): explicit online id -> account SOID bindings, <online id>=<soid>,... |
| `D1_MP_FIRETEAM_CAP` | `3` | MP(H): the fireteam cap with no activity selected |
| `D1_MP_RECONNECT_GRACE_MS` | `120000` | MP(H): how long a disconnected member keeps their fireteam slot |
| `D1_AH_ACTIVITY_FRAMEWORK` | `<unset>` | stream O2 (with D1_MP=1): the activity framework folder (or 1); its matchmaking-playlists.tsv feeds the matchmaker's playlists |
| `D1_AH_PUBLIC_INSTANCES_FILE` | `<unset>` | stream O2 (with D1_MP=1): the activity host's public-instance snapshot; slot-1 bubble searches place a fireteam there and hold its slots (public_feed.rs) |
| `D1_VENDOR_SALES` | `<unset>` | vendor-sales.tsv (d1-oracle vendor-sales write): apply 901 purchases and push the account and profile |
| `D1_VENDOR_PROFILE_OBJ` | `<unset>` | the served profile as a decoded C object (purchases add items to it) |
| `D1_VENDOR_ITEM_TEMPLATE` | `<unset>` | a decoded 0x80801732 item element, the template for bought instances |
| `D1_VENDOR_ACCOUNT_SLOTS` | `<unset>` | slot:content:quantity,... - the account slots D1_ACCOUNT_FILE serves (e.g. 308:869:25000 = Glimmer) |
| `D1_STORE` | `<unset>` | 💾 1 = persist the account and character (seeded from the knobs above on first sign-on, then served from it). Unset = off, as before |
| `D1_STORE_DIR` | `<%LOCALAPPDATA%/d1reimagined/player-store>` | 💾 where the store keeps identities.json and account-<soid>.json (OUTSIDE the repo) |
| `D1_STORE_SEED_COMPLETED` | `<unset>` | ⚠ LAB ONLY: activity indices (164,…) completed aside in the profile served at sign-on when the record has no completion of them, so the client launches the next story activity itself (run fg2j) |
| `D1_STORE_PLAYER` | `local` | 💾 the player name the identity is filed under (the first player gets the D1_*_SOID knobs) |
| `D1_STORE_SAVE_SECS` | `300` | 💾 the periodic save (important events save at once) |
| `D1_CREATE_IF_NEW` | `<unset>` | 💾 with D1_STORE=1 and a non-zero D1_CHARACTER_SOID: creation is offered only while the record has no created Guardian; the 501 returns D1_CHARACTER_SOID and marks it created (saved at once); later sign-ons serve it and never offer creation or rewrite its creation record. Unset, empty and 0 are off. D1_STORE_CONTROL `start-over` removes the characters so creation is offered again |
| `D1_STORE_CONTROL` | `<unset>` | 💾 a command file the store polls: activity N \| xp N \| complete N \| checkpoint N STEP \| checkpoint N - \| lockout N ENCOUNTER week=W \| grant CHARACTER HASH OUTCOME (D1_REWARDS=1) \| handoff CHARACTER N \| completed CHARACTER HASH [aside] \| started CHARACTER HASH \| ended CHARACTER HASH \| reputation NAME N \| give ITEM_HASH [QTY] (an item into the inventory at no cost, delivered as a purchase is; needs D1_VENDOR_SALES) \| start-over (D1_CREATE_IF_NEW: remove every character, offer creation again) \| unlock +N -N; the store writes <file>.state.json back |
| `D1_REFUND_WINDOW` | `<1800; with D1_STORE=1 the manifest's>` | seconds a refundable vendor purchase stays refundable (the length only: with D1_STORE=1 the manifest says which, Eververse/Silver Dust items, 900 by default; with it off every purchase; the same with D1_SOCIAL on and off) |
| `D1_REFUND_POLICIES` | `<repo table>` | override ps4/fixtures/56578/progression/refund-policies.tsv (which vendors refund, and for how long) |
| `D1_PROGRESSION_CURVES` | `<repo table>` | override ps4/fixtures/56578/progression/progression-curves.tsv (XP and rank curves) |
| `D1_VENDOR_RESETS` | `<repo table>` | override ps4/fixtures/56578/progression/vendor-resets.tsv (vendor reset schedules) |
| `D1_ACTIVITY_REWARDS` | `<repo table>` | override ps4/fixtures/56578/progression/activity-rewards.tsv (what completing an activity gives) |
| `D1_REWARDS` | `0` | 1 = stream M's reward and growth services answer grant_activity_rewards (placeholders labelled; see notes/ps4-56578-rewards-and-growth-2026-11-05.md) |
| `D1_REWARDS_SEED` | `<time>` | fixed seed for every reward roll (decimal or 0x hex), so a grant can be replayed |

Per-message escape hatches `D1_INV_BODY_<id>` are open-ended and reported at startup when set.
