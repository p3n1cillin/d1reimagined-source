// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// LAB ONLY, SYNTHETIC. D1_AH_SCRIPTS_ASSIST=SECONDS lets a mission's scripts run from
// phase 0 to completion with no player: a script thread that has waited longer than
// SECONDS in a `sleep_until` whose condition reads something only a player can change
// has that condition treated as met, and the sidecar says so in a log line starting
// "⚠ ASSIST (lab, synthetic):". A run that used it is a test of the scripts and the
// host's plumbing, never a played mission. Off unless the knob is set; with it unset
// nothing here is installed and behaviour is unchanged.
//
// What may be assisted (D1_AH_SCRIPTS_ASSIST_KINDS, default the five without destructible):
//   squad         Squad.alive_count() / current_in_combat_count(), and the kill tally a
//                 kill listener's get_count() reads; a named squad member's is_alive() and
//                 get_health_fraction() (a fraction, tried as 0, 0.25, 0.5, 0.75, 1)
//   trigger       PlayerTrigger.is_triggered(), a trigger/volume's test_any_inside() /
//                 any_objects_are_inside(), a PlayerMonitor's get_count()
//   interactable  Object.is_active() / get_active() (an interactable used since clear(); get_active
//                 also on the encounter_binding of a countdown_objective), and the use count of
//                 an interactable_incident_listener bound by import_only_bind (no incident
//                 watch of its own: get_count() > 0 is how interactable_objective completes);
//                 a Loot row's get_count(), a pickup, is assisted as an interactable count
//                 (how a collect_loot_objective completes)
//   destructible  (opt-in, not in the default set) Object.is_alive() on a world object, tried false
//   cinematic     Cinematic.is_done()
//   ready         c_player_script_utilities.all_players_are_ready() (the host's own
//                 ready signal is real; this only covers a client that never sends it)
// A trigger_volume_objective's is_complete() is a script method over its player trigger's
// is_triggered(), so it is the "trigger" kind with no special case; a native is_complete() on a
// member named *trigger_volume_objective is the same kind. Generic and server-completed
// objectives (progress_is_complete, other is_complete) are never assisted.
// Never assisted: timers and sleeps, Sequence.is_done (a duration, so a timer), the
// objectives and lifetime the server itself owns, and the activity's completion.
//
// How a condition is forced. The condition is arbitrary script code (`alive_count() > 0`,
// `alive_count() == 0`, `is_triggered()`, `not is_used()`), so no one answer is right. Once
// the wait is over SECONDS and the real condition is still false, the condition is run
// again with the assisted reads overridden, trying in order:
//   booleans true, squad/count reads 0, 1, 2, 3 ... 64, then booleans false with 0.
// The first override that makes the whole condition true releases the wait: so a wait for
// "a squad exists" (>0) is released by a count of 1 (the squad "spawned"), and the next wait
// for "it is cleared" (==0) by a count of 0, each after its own SECONDS. A condition that
// no single override satisfies (two squads wanting opposite counts, say) is left blocked
// and said so once. A health fraction read takes the mode's fraction (0, then 0.25, 0.5, 0.75, then
// 1), so `< 0.6` is released by 0 and `> 0.5` by 0.75 (the first fraction that satisfies it); `not is_alive()` by the final "false" mode and
// `is_alive()` by "true", each only after its own SECONDS, so a wait for the boss to stand comes
// before the wait for it to fall. Reads of other kinds, and of kinds not in the filter, are never touched.

// A released wait that forced a squad count of 0 (or a named member not alive) also puts that into the
// sidecar's own state, as a client's report would (squad alive + tally loss + alive 0; the member's
// spent edge), for the squads the condition read, so a plain `if` after the wait, other threads and
// objectives agree; the ASSIST line says "(sidecar state: <squads> reported dead)". A later place() or
// respawn() of the squad drops that report: a new wave starts from its bodies. Forcing a count above 0
// stays a read override for the waiting condition only (the script's own place() already says "spawned").

// The kinds on when D1_AH_SCRIPTS_ASSIST_KINDS is unset, and the kinds that may be named. "destructible"
// is opt-in: Object.is_alive() on a world object the player destroys (a Vex node), released as false.
export const DEFAULT_ASSIST_KINDS = Object.freeze(["squad", "trigger", "interactable", "cinematic", "ready"]);
export const ASSIST_KINDS = Object.freeze([...DEFAULT_ASSIST_KINDS, "destructible"]);
export const ASSIST_LOG_PREFIX = "⚠ ASSIST (lab, synthetic):";

// What the counts and booleans are tried as, in order.
const COUNTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 24, 32, 64];
// A health fraction is 0..1: 0 and 1 come from the count steps, the middle values are their own
// steps between count 0 and count 1 (every other read takes the plain count, as before).
const FRACTIONS = [0.25, 0.5, 0.75];
const MODES = [
  ...COUNTS.flatMap((n) =>
    n === 1
      ? [...FRACTIONS.map((f) => ({ bool: true, frac: f, num: 0 })), { bool: true, frac: 1, num: 1 }]
      : [{ bool: true, frac: Math.min(n, 1), num: n }]
  ),
  { bool: false, frac: 0, num: 0 },
];

// { seconds, kinds } from the knobs, `undefined` when off, `problems[]` for what to say.
export function assistFromEnv(env = process.env) {
  const problems = [];
  // The host passes its own normalised copy (D1_SCRIPT_ASSIST_*); the knob itself is the
  // fallback for a sidecar run by hand. Decimal seconds only, as the host reads it.
  const raw = (env.D1_SCRIPT_ASSIST_SECONDS ?? env.D1_AH_SCRIPTS_ASSIST ?? "").trim();
  if (raw === "") return { assist: undefined, problems };
  const seconds = /^\d+(\.\d+)?$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isFinite(seconds) || seconds <= 0) {
    problems.push(`D1_AH_SCRIPTS_ASSIST=${raw}: want a number of seconds above 0; assist stays off`);
    return { assist: undefined, problems };
  }
  const listed = (env.D1_SCRIPT_ASSIST_KINDS ?? env.D1_AH_SCRIPTS_ASSIST_KINDS ?? "").trim();
  let kinds = new Set(DEFAULT_ASSIST_KINDS);
  if (listed !== "") {
    kinds = new Set();
    for (const k of listed.split(/[\s,]+/).filter(Boolean)) {
      if (ASSIST_KINDS.includes(k.toLowerCase())) kinds.add(k.toLowerCase());
      else problems.push(`D1_AH_SCRIPTS_ASSIST_KINDS: unknown kind ${k} ignored (known: ${ASSIST_KINDS.join(", ")})`);
    }
  }
  return { assist: { kinds, seconds }, problems };
}

// Which assistable read a native call is, or undefined. `self` is a BullShcript
// BoundInstance (row, types, incident, handle); the answer says whether the verb returns
// a count or a boolean.
export function classifyRead(self, method) {
  const types = self.types;
  const typeId = self.row?.typeId;
  switch (method) {
    case "alive_count":
    case "current_in_combat_count":
      return { kind: "squad", count: true };
    case "is_alive":
      // an Object row is a world object the player destroys: only the opt-in destructible kind
      if (typeId === types.Object) return { kind: "destructible", count: false };
      // a named squad member (an Actor row)
      return typeId === types.Actor ? { kind: "squad", count: false } : undefined;
    case "is_bound":
      // a named squad member's placed-and-not-spent read
      return typeId === types.Actor ? { kind: "squad", count: false } : undefined;
    case "get_health_fraction":
      return typeId === types.Actor || typeId === types.Health ? { kind: "squad", count: "fraction" } : undefined;
    case "is_triggered":
    case "test_any_inside":
    case "any_objects_are_inside":
      return { kind: "trigger", count: false };
    case "is_complete":
      // the native verb only answers (unknown) when the objective's own script did not load
      return /trigger_volume_objective$/.test(self.path ?? "") ? { kind: "trigger", count: false } : undefined;
    case "is_active":
      return typeId === types.Object ? { kind: "interactable", count: false } : undefined;
    case "get_active":
      // the same "used since clear()" read, spelled get_active: on an Object row, or on the
      // encounter_binding a countdown_objective keeps for the thing the player uses (its _object)
      return typeId === types.Object || (types.EncounterBinding !== undefined && typeId === types.EncounterBinding)
        ? { kind: "interactable", count: false }
        : undefined;
    case "is_done":
      return typeId === types.Cinematic ? { kind: "cinematic", count: false } : undefined;
    case "get_count": {
      // a Loot row's count is a pickup (a collect_loot_objective): assisted as an interactable count
      if (types.Loot !== undefined && typeId === types.Loot) return { kind: "interactable", count: true };
      if (typeId === types.PlayerMonitor) return { kind: "trigger", count: true };
      const watch = self.incident?.watch;
      if (watch) {
        // A listener bound by identifier counts interactions; any other counts kills.
        const interaction = !watch.squads && self.handle !== undefined;
        return { kind: interaction ? "interactable" : "squad", count: true };
      }
      // An interactable_incident_listener bound by import_only_bind has a handle and no watch (the
      // listener's type is not on the instance, so: a listener field with a handle; a kill listener
      // is armed by bind_squad_*, which gives it a watch and is handled above).
      if (self.handle !== undefined && /(?:^|\.)(?:il_[^.]*|_incident_listener)$/.test(self.path ?? "")) {
        return { kind: "interactable", count: true };
      }
      return undefined;
    }
    default:
      return undefined;
  }
}

// sleep_until_timeout is never assisted: its own timeout is the branch the script takes.
// Gates it makes are tagged here (the timeout is a closure variable, so the gate cannot say).
const timeoutGates = new WeakSet();
let timeoutCalls = 0;
const timeoutPatched = new WeakSet();
function patchTimeoutCalls(LuaHostObject) {
  if (timeoutPatched.has(LuaHostObject)) return;
  timeoutPatched.add(LuaHostObject);
  const method = LuaHostObject.prototype.method;
  LuaHostObject.prototype.method = function patchedMethod(name) {
    const fn = method.call(this, name);
    if (!fn.assistTagged) {
      fn.assistTagged = true;
      const callback = fn.callback;
      const timeout = name === "sleep_until_timeout";
      const ready = name === "all_players_are_ready";
      fn.callback = (...args) => {
        const watching = current;
        if (watching?.probe) watching.probe.calls.add(fn.name);
        if (ready && watching && watching.kinds.has("ready")) {
          if (watching.mode) {
            watching.touched.add("ready");
            return [watching.mode.bool];
          }
          if (watching.probe) watching.probe.read = true;
        }
        if (!timeout) return callback(...args);
        timeoutCalls += 1;
        try {
          return callback(...args);
        } finally {
          timeoutCalls -= 1;
        }
      };
    }
    return fn;
  };
}

// How long a gate no override could release waits before the overrides are tried again.
const RETRY_SECONDS = 30;

// One wrapper on BoundInstance.invoke for the process, installed on first use; it does
// nothing unless an Assist is evaluating a forced condition.
let current;
const patched = new WeakSet();
function patchBoundInstance(BoundInstance) {
  if (patched.has(BoundInstance)) return;
  patched.add(BoundInstance);
  const original = BoundInstance.prototype.invoke;
  BoundInstance.prototype.invoke = function invoke(invocation) {
    const forcing = current;
    if (forcing) {
      const read = classifyRead(this, invocation.method);
      if (read && forcing.kinds.has(read.kind)) {
        if (!forcing.mode) {
          // the real evaluation: remember that it read something assistable
          if (forcing.probe) forcing.probe.read = true;
        } else {
          forcing.touched.add(read.kind);
          if (read.kind === "squad" && forcing.mode.num === 0) forcing.reads.push({ method: invocation.method, self: this });
          if (this.row?.typeId === this.types.PlayerMonitor && invocation.method === "get_count") forcing.monitors.push(this);
          return [read.count === "fraction" ? forcing.mode.frac : read.count ? forcing.mode.num : forcing.mode.bool];
        }
      }
    }
    if (invocation.method === "place" || invocation.method === "respawn") {
      // a squad the assist reported dead is a new wave once the script places it again: any handle
      // (BoundInstances are one per script path, so several can name one row) that touches the squad
      // or one of its named members drops the assist's own report of it
      const marks = marksOf.get(this.context);
      if (marks && marks.size > 0) {
        for (const leaf of leavesOf(this)) for (const key of rowKeysTouched(leaf)) marks.get(key)?.();
      }
    }
    return original.call(this, invocation);
  };
}

// host context -> (row key -> undo) for the squads and members the assist reported dead; the undo
// drops the report on the next place()/respawn() that touches the row, only if it still holds
// exactly what the assist wrote (a real client report since then stays).
const marksOf = new WeakMap();
const leavesOf = (self) => (self.children?.length > 0 ? self.children.flatMap(leavesOf) : [self]);
const rowKey = (row) => `${(row.bundle >>> 0).toString(16)}:${row.typeIndex}`;
// The rows a place()/respawn() on this leaf acts on: its own, and a squad's named members.
function rowKeysTouched(leaf) {
  const row = leaf.row;
  if (!row) return [];
  const keys = [rowKey(row)];
  if (row.typeId === leaf.types.Squad) for (const m of leaf.rows.namedMembers?.(row) ?? []) keys.push(rowKey(m));
  return keys;
}

const fileBase = (f) => f.path.slice(f.path.lastIndexOf("/") + 1).replace(/\.\w+$/, "");
const CONDITION_WORDS = new Set(["and", "or", "not", "true", "false", "none", "self", "in", "if", "else"]);

const truthy = (v) => v !== undefined && v !== null && v !== false;

export class Assist {
  // session: the ActivitySession; options: { seconds, kinds }
  constructor(session, options) {
    this.session = session;
    this.seconds = options.seconds;
    this.kinds = options.kinds;
    this.assists = [];
    this.extraBundles = new Set(); // bundles the assist made active (kept across active_bundles)
    this.gates = new WeakMap();
    this.mode = undefined;
    this.touched = new Set();
    this.reads = [];
    this.monitors = [];
    this.monitorMarks = new Map(); // monitor row key -> the count the assist reported
    this.probe = undefined;
    patchBoundInstance(session.bs.BoundInstance);
    patchTimeoutCalls(session.bs.LuaHostObject);
    const runtime = session.runtime;
    const suspend = runtime.scheduler.suspend;
    runtime.scheduler.suspend = (gate) => {
      if (timeoutCalls > 0 && gate) timeoutGates.add(gate);
      return suspend.call(runtime.scheduler, gate);
    };
    const call = runtime.vm.call;
    runtime.vm.call = (...args) => {
      if (this.probe && !this.probe.evaluated) {
        this.probe.evaluated = true;
        this.probe.fn = args[0];
      }
      return call.apply(runtime.vm, args);
    };
  }

  // Looks at every thread waiting on a condition; run after each tick and after start.
  scan() {
    const now = this.session.runtime.now;
    for (const thread of this.session.runtime.scheduler.threads) {
      const gate = thread.gate;
      // a plain time gate has a deadline: never assisted
      if (!gate || gate.deadline !== undefined || !("phantomOnly" in gate) || timeoutGates.has(gate) || this.gates.has(gate)) {
        continue;
      }
      this.gates.set(gate, { since: now });
      this.wrap(thread, gate, now);
    }
  }

  wrap(thread, gate, since) {
    const original = gate.isReady.bind(gate);
    let unreleasable = false;
    let retryAt = 0;
    let blindLogged = false;
    let mixedLogged = false;
    let settleUntil = 0;
    gate.isReady = (context) => {
      this.probe = { calls: new Set(), evaluated: false, fn: undefined, read: false };
      current = this;
      let ready;
      let probe;
      try {
        ready = original(context);
      } finally {
        current = undefined;
        probe = this.probe;
        this.probe = undefined;
      }
      if (ready || !probe.evaluated) return ready;
      const waited = this.session.runtime.now - since;
      if (!probe.read) {
        // blocked on something the assist has no read for (or a kind left out): say what it reads
        if (waited >= this.seconds && !blindLogged && this.activateHeldBack(thread, gate, probe, waited)) {
          blindLogged = true; // said as an ASSIST line instead
          return false;
        }
        if (waited >= this.seconds && !blindLogged) {
          blindLogged = true;
          this.session.log(
            `assist (lab, synthetic): ${this.where(thread, probe.fn)} ${gate.describe()} ` +
              `blocked ${Math.round(waited)}s and reads nothing assistable [${[...this.kinds].join(",")}]; reads: ${this.callList(probe)}` +
              this.writersNote(gate.describe(), probe.fn?.prototype?.lineDefined)
          );
        }
        return false;
      }
      if (waited < this.seconds) return false;
      if (this.session.runtime.now < retryAt) return false;
      const forced = this.force(probe.fn);
      if (!forced) {
        // a condition mixing assistable reads with variables a held-back thread writes: the writer's
        // bundle is made active (once per bundle), the read override then releases it when the real
        // condition is true
        if (!mixedLogged && this.activateHeldBack(thread, gate, probe, waited, true)) {
          mixedLogged = true;
          settleUntil = this.session.runtime.now + 2 * this.seconds + 1; // the writer's chain gets its own wait first
          return false;
        }
        if (this.session.runtime.now < settleUntil) return false;
        retryAt = this.session.runtime.now + RETRY_SECONDS;
        if (!unreleasable) {
          unreleasable = true;
          this.session.log(
            `assist (lab, synthetic): ${this.where(thread, probe.fn)} ${gate.describe()} ` +
              `not released: no override of [${[...this.kinds].join(",")}] makes it true; reads: ${this.callList(probe)}` +
              this.writersNote(gate.describe(), probe.fn?.prototype?.lineDefined)
          );
        }
        return false;
      }
      const entry = {
        after_s: Math.round(waited),
        condition: gate.describe(),
        kinds: [...forced.touched].sort(),
        line: probe.fn?.prototype?.lineDefined,
        override: forced.mode.bool === false ? "false" : `true/${forced.mode.num}${forced.mode.frac !== Math.min(forced.mode.num, 1) ? ` frac ${forced.mode.frac}` : ""}`,
        script: thread.name,
        t: this.session.runtime.now,
      };
      // A cleared squad is cleared for every later read too (the plain `if` after the wait).
      const cleared = this.clearSquads(forced);
      entry.cleared = cleared;
      const occupied = this.reportMonitors(forced);
      entry.occupied = occupied;
      this.assists.push(entry);
      this.session.log(
        `${ASSIST_LOG_PREFIX} ${this.where(thread, probe.fn)} ${entry.condition} after ${entry.after_s}s ` +
          `[${entry.kinds.join(",")}=${entry.override}]` +
          (cleared.length > 0 ? ` (sidecar state: ${cleared.join(", ")} reported dead)` : "") +
          (occupied.length > 0 ? ` (sidecar state: ${occupied.join(", ")} reported occupied)` : "")
      );
      return true;
    };
  }

  // The squads (and named members) a released condition read at count 0 / not alive are reported
  // dead to the sidecar's own state, the way a client's squad report would: a body count, then the
  // loss in the tally, then 0 alive. Only squads the condition read; a squad the script places again
  // later is a new placement (the host's own bookkeeping starts its count from the bodies asked for).
  // Forcing a count above 0 stays a read override: nothing a client reports says "spawned" that the
  // script's own place() has not already said. Returns the names, for the log line.
  clearSquads(forced) {
    const names = [];
    const done = new Set();
    const r = this.session.runtime;
    for (const { method, self } of forced.reads) {
      for (const leaf of leavesOf(self)) {
        const row = leaf.row;
        if (!row) continue;
        if (method === "get_health_fraction") continue;
        const named = row.typeId === leaf.types.Actor;
        if ((method === "is_alive" || method === "is_bound") && !named) continue;
        // a wait for the member to stand (is_bound() true) is a read override only, never a death
        if (method === "is_bound" && forced.mode.bool !== false) continue;
        const target = named ? row : (leaf.rows.owningSquad(row) ?? row);
        const key = rowKey(target);
        if (done.has(key)) continue;
        done.add(key);
        let marks = marksOf.get(leaf.context);
        if (!marks) marksOf.set(leaf.context, (marks = new Map()));
        try {
          if (named) this.spendMember(r, marks, target);
          else this.clearSquad(r, marks, leaf, target);
          names.push(target.name ?? key);
        } catch (error) {
          this.session.log(`assist (lab, synthetic): could not report ${target.name ?? key} dead: ${error?.message ?? error}`);
        }
      }
    }
    return names;
  }

  // A released wait on a PlayerMonitor's count stands for a player in the volume, and a player stays
  // there while a script charges something over a loop of plain `if` reads: the count the condition was
  // released with is reported to the sidecar's own state, as the client's player_monitor report would.
  // Only a count above 0 is reported (0 is what an unreported monitor already reads). A later wait on
  // the same monitor released at 0 (the player left) drops the assist's own report, only if the record
  // still holds exactly what the assist wrote: a client's report since then stays. Returns "name=count"
  // for the log line.
  reportMonitors(forced) {
    const out = [];
    const done = new Set();
    const r = this.session.runtime;
    for (const self of forced.monitors) {
      const row = self.row;
      if (!row || done.has(rowKey(row))) continue;
      done.add(rowKey(row));
      const key = rowKey(row);
      if (forced.mode.num <= 0) {
        const wrote = this.monitorMarks.get(key);
        if (wrote !== undefined) {
          this.monitorMarks.delete(key);
          const record = r.world?.at?.(key);
          if (record && record.monitorCount === wrote) record.monitorCount = undefined;
        }
        continue;
      }
      try {
        r.reportPlayerMonitor({ bundle: row.bundle, typeIndex: row.typeIndex }, forced.mode.num);
        this.monitorMarks.set(key, forced.mode.num);
        out.push(`${row.name ?? self.path ?? rowKey(row)}=${forced.mode.num}`);
      } catch (error) {
        this.session.log(`assist (lab, synthetic): could not report ${row.name ?? rowKey(row)} occupied: ${error?.message ?? error}`);
      }
    }
    return out;
  }

  // A named member's own death edge (spent, flag7), keeping whatever flag8 the client reported.
  spendMember(r, marks, member) {
    const key = rowKey(member);
    const item = { bundle: member.bundle, typeIndex: member.typeIndex };
    const flag8 = r.world.at?.(key)?.actorBound?.flag8 ?? false;
    r.reportActorBound(item, true, flag8);
    const wrote = r.world.at(key).actorBound;
    marks.set(key, () => {
      marks.delete(key);
      const record = r.world.at?.(key);
      if (record?.actorBound === wrote) record.actorBound = undefined;
    });
  }

  // A squad's bodies lost: the alive report (the client's own if it sent one), the loss in the tally
  // (anonymous bodies only: a named member's death is its own edge, never the tally's), 0 alive.
  clearSquad(r, marks, leaf, squad) {
    const key = rowKey(squad);
    const item = { bundle: squad.bundle, typeIndex: squad.typeIndex };
    const read = () => Number(leaf.invoke({ args: [], method: "alive_count" })[0] ?? 0);
    const members = leaf.rows.namedMembers?.(squad) ?? [];
    const standing = members.filter((m) => r.world.at?.(rowKey(m))?.actorBound?.flag7 !== true);
    const record = r.world.at?.(key);
    const real = record?.squadAlive;
    const alive = read();
    // The client's own count when it has one (0 included: a real lower count wins), else what the
    // host answers; either way less the standing named members, whose deaths are their own edge.
    const known = typeof real === "number" && real >= 0;
    const anonymous = Math.max(0, (known ? real : alive) - standing.length) || (!known && members.length === 0 ? alive : 0);
    let wroteTally = false;
    if (anonymous > 0) {
      if (!known || real !== anonymous + standing.length) r.reportSquadAlive(item, anonymous);
      read(); // the host sees the report: the placement is no longer pending
      const previous = r.world.at(key).tally;
      const tally = previous?.length > 0 ? previous.map((v, i) => (i === 0 ? Math.max(0, v) + anonymous : v)) : [anonymous];
      r.reportSquadTally(item, tally);
      wroteTally = true;
    }
    r.reportSquadAlive(item, 0);
    for (const m of standing) this.spendMember(r, marks, m);
    const wrote = { alive: r.world.at(key).squadAlive, tally: r.world.at(key).tally };
    marks.set(key, () => {
      marks.delete(key);
      const now = r.world.at?.(key);
      // a real report since the assist's own stays; a tally the assist did not write is never cleared
      if (now && now.squadAlive === wrote.alive && (!wroteTally || now.tally === wrote.tally)) {
        now.squadAlive = undefined;
        if (wroteTally) now.tally = undefined;
      }
    });
  }

  // The condition's calls (host object:verb) the last real evaluation made, capped.
  callList(probe) {
    const all = [...probe.calls];
    return all.length === 0 ? "none" : all.slice(0, 12).join(", ") + (all.length > 12 ? `, +${all.length - 12} more` : "");
  }

  // A wait that reads only script variables is released by whatever thread assigns them. Names the
  // scripts that assign each variable the condition mentions and what their threads are doing
  // ("held back" is a thread whose bundle is not in the active set: the client never entered its
  // slice set, so no assist can reach it). "" when no variable has a writer.
  writersNote(condition, line) {
    const notes = this.writerStates(condition, line).map(
      (w) => `${w.variable} is written by ${w.threads.map((t) => t.text).join("; ")}`
    );
    return notes.length === 0 ? "" : `; ${notes.join("; ")}`;
  }

  // For each variable of the condition that some script assigns: the writer threads, as
  // { text, held } where `held` is the bundle (a number) keeping a thread from running, if any.
  writerStates(condition, line) {
    const out = [];
    const seen = new Set();
    let threads;
    const variables = [];
    const caller = this.callerFile(condition, line);
    for (const m of condition.matchAll(/([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)(\s*\()?/g)) {
      const parts = m[1].split(".");
      const name = parts[parts.length - 1];
      if (CONDITION_WORDS.has(name)) continue;
      const owner = parts.length > 1 ? parts[parts.length - 2] : undefined;
      if (m[2]) variables.push(...this.defReads(name, owner, 0, caller));
      else variables.push({ owner, variable: name });
    }
    for (const { owner, variable } of variables) {
      const key = `${owner ?? ""}.${variable}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const writers = this.writersOf(variable, owner);
      if (writers.length === 0) continue;
      threads ??= this.session.runtime.debugSnapshot().threads.filter((t) => t.state !== "dead");
      const active = this.session.activeBundles;
      const list = [];
      for (const w of writers.slice(0, 6)) {
        const live = threads.filter((t) => t.name.slice(t.name.lastIndexOf(".") + 1) === w.script);
        if (live.length === 0) {
          // A writer that never started is started by another script of its file (a startup script that
          // wakes it, usually through a chain): when that one is a thread the host never ran because its
          // bundle is not in the active set, the writer is held back with it.
          // Thread names are bare script names for a bundle's own scripts (an instance's are dotted), so the
          // starter must be a bare name of the writer file's script blocks, in that file's own @activity_bundle
          // (a file without one has no thread to match): one bundle at most, never another file's.
          const mine = this.scriptNames(w.path);
          const own = (this.session.scripts.files ?? []).find((f) => f.path === w.path)?.activityBundle;
          const starters = threads.filter((t) => {
            const bundle = t.bundle === undefined ? undefined : Number.parseInt(t.bundle, 16);
            return (
              active && own !== undefined && bundle === own >>> 0 && !active.has(bundle) && !t.waitingOn && !t.name.includes(".") && mine.has(t.name)
            );
          });
          if (starters.length === 0) {
            // A def has no thread of its own: it runs inside the script thread that calls it (oracle_done
            // called from sc_oracles). Said in the note only: no `held`, nothing is activated from it.
            const runners = w.def ? this.runnersOf(w, threads) : [];
            list.push({
              text:
                runners.length === 0
                  ? `${w.script} (${w.file}): no live thread`
                  : runners.map((t) => `${t.name} (${w.file}) runs ${w.script}: ${t.waitingOn ? `waits on ${t.waitingOn}` : t.state}`).join("; "),
            });
          }
          for (const t of starters.slice(0, 3)) {
            list.push({
              held: Number.parseInt(t.bundle, 16),
              text: `${w.script} (${w.file}): no live thread; ${t.name} of the same file is held back, bundle ${t.bundle} is not in active_bundles (${active.size} active)`,
            });
          }
        }
        for (const t of live.slice(0, 3)) {
          const bundle = t.bundle === undefined ? undefined : Number.parseInt(t.bundle, 16);
          if (active && bundle !== undefined && !active.has(bundle) && !t.waitingOn) {
            list.push({
              held: bundle,
              text: `${t.name} (${w.file}): held back, bundle ${t.bundle} is not in active_bundles (${active.size} active)`,
            });
          } else {
            list.push({ text: `${t.name} (${w.file}): ${t.waitingOn ? `waits on ${t.waitingOn}` : t.state}` });
          }
        }
      }
      out.push({ threads: list, variable });
    }
    return out;
  }

  // The live, non-dead threads (up to 3) of the script blocks that run def `w`, for the note only.
  runnersOf(w, threads) {
    const callers = this.callersOf(w.script, w.path);
    return threads.filter((t) => callers.has(t.name.slice(t.name.lastIndexOf(".") + 1))).slice(0, 3);
  }

  // The names of the blocks (scripts and defs) of the file at `path` that call def `name`, directly or
  // through other defs of that file (bare calls only: a def is never reached across files).
  callersOf(name, path) {
    const file = (this.session.scripts.files ?? []).find((f) => f.path === path);
    const bodies = new Map();
    let current;
    for (const line of String(file?.text ?? "").split(/\r?\n/)) {
      const head = /^(?:script|def)\s+(\w+)\s*\(/.exec(line);
      if (head) bodies.set((current = head[1]), []);
      else if (current) bodies.get(current).push(line.replace(/"[^"\n]*"/g, '""').replace(/#.*$/, ""));
    }
    const callers = new Set();
    const queue = [name];
    while (queue.length > 0) {
      const call = new RegExp(`(?<![\\w.])${queue.pop()}\\s*\\(`);
      for (const [caller, lines] of bodies) {
        if (caller === name || callers.has(caller) || !lines.some((l) => call.test(l))) continue;
        callers.add(caller);
        queue.push(caller);
      }
    }
    return callers;
  }

  // The names of the `script` blocks of the loaded file at `path`.
  scriptNames(path) {
    const file = (this.session.scripts.files ?? []).find((f) => f.path === path);
    const names = new Set();
    for (const line of String(file?.text ?? "").split(/\r?\n/)) {
      const m = /^script\s+(\w+)\s*\(/.exec(line);
      if (m) names.add(m[1]);
    }
    return names;
  }

  // The ScriptFile a blocked condition was written in: the file whose line `line` (the function's
  // lineDefined) holds the condition text, else the only file that holds it. Never guessed among
  // several: undefined then (a bare call is then not resolved).
  callerFile(condition, line) {
    const squash = (t) => t.replace(/\s+/g, "");
    const want = squash(condition);
    const files = this.session.scripts.files ?? [];
    const has = (f) => squash(String(f.text ?? "")).includes(want);
    const at = files.filter((f) => {
      const l = String(f.text ?? "").split(/\r?\n/)[line - 1];
      return l !== undefined && squash(l).includes(want);
    });
    if (at.length === 1) return at[0];
    const any = files.filter(has);
    return at.length === 0 && any.length === 1 ? any[0] : undefined;
  }

  // The script-defined `def name` bodies a call resolves to: [{ body, file, params }]. Never across
  // files: an instance-qualified call (`owner.name()`) resolves only in the file `owner` names (no
  // such file: not a def, so a native verb on a bound object is never taken for one); a bare call
  // only in `caller`, the file it is written in.
  findDefs(name, owner, caller) {
    const files = owner === undefined ? (caller ? [caller] : []) : (this.session.scripts.files ?? []).filter((f) => fileBase(f) === owner);
    const head = new RegExp(`^def\\s+${name}\\s*\\((.*?)\\)\\s*(?:->\\s*\\w+\\s*)?:(.*)$`);
    const found = [];
    for (const file of files) {
      const lines = String(file.text ?? "").split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const m = head.exec(lines[i]);
        if (!m) continue;
        const body = [m[2]];
        // the body runs to the next unindented code line: blank and comment-only lines belong to it
        for (let j = i + 1; j < lines.length && (/^\s/.test(lines[j]) || /^\s*(#.*)?$/.test(lines[j])); j++) body.push(lines[j]);
        const params = m[1].split(",").map((p) => /^\s*(?:[\w<>]+\s+)?(\w+)/.exec(p)?.[1]).filter(Boolean);
        found.push({ body: body.join("\n"), file, params });
      }
    }
    return found;
  }

  // The top-level variables of the def's own file that the def's body reads (bare calls of other
  // defs of that file followed to a small depth): [{ owner: file name, variable }]. Parameters and
  // names the body assigns before reading them are locals, and a name that is only written does not
  // count.
  defReads(name, owner, depth, caller) {
    const out = [];
    for (const { body, file, params } of this.findDefs(name, owner, caller)) {
      const base = fileBase(file);
      const lines = String(file.text ?? "").split(/\r?\n/);
      const locals = new Set(params);
      for (const line of body.split("\n")) {
        const text = line.replace(/"[^"\n]*"/g, '""').replace(/#.*$/, "");
        const target = /^\s*(?:[\w<>]+\s+)?(\w+)\s*=(?!=)/.exec(text)?.[1];
        const loop = /^\s*for\s+(\w+)\s+in\b/.exec(text)?.[1];
        const assigned = target ?? loop;
        for (const m of text.matchAll(/(\.\s*)?\b([A-Za-z_]\w*)(\s*\()?/g)) {
          if (m[1] || CONDITION_WORDS.has(m[2]) || m[2] === "return") continue;
          if (m[3]) {
            if (depth < 3) out.push(...this.defReads(m[2], undefined, depth + 1, file));
            continue;
          }
          if (m[2] === assigned && !locals.has(m[2])) {
            locals.add(m[2]); // first seen as a write: a local
            continue;
          }
          if (locals.has(m[2])) continue;
          const declares = new RegExp(`^(?!script |def |@|#)\\w[\\w<>, ]*\\s${m[2]}\\s*(?:=.*)?$`);
          if (lines.some((l) => declares.test(l))) out.push({ owner: base, variable: m[2] });
        }
      }
    }
    return out;
  }

  // True when every call in the condition resolves to a script-defined def (see findDefs).
  callsAreDefs(condition, line) {
    const caller = this.callerFile(condition, line);
    for (const m of condition.matchAll(/([A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*)\s*\(/g)) {
      const parts = m[1].split(".");
      const name = parts[parts.length - 1];
      if (CONDITION_WORDS.has(name)) continue;
      if (this.findDefs(name, parts.length > 1 ? parts[parts.length - 2] : undefined, caller).length === 0) return false;
    }
    return true;
  }

  // A wait on a script variable whose writer thread never started because its bundle is not in the
  // active set (the client never entered that slice set: the host's `active_bundles` follows the
  // client's own reports) is what a player walking there would end: the bundle is made active, once
  // per bundle, and the line says so. Part of the "trigger" kind (region entry); true when it did.
  activateHeldBack(thread, gate, probe, waited, mixed = false) {
    if (!this.kinds.has("trigger") || !this.session.activeBundles) return false;
    // only a pure read of script variables: no native call seen, and any call in the condition is of
    // a script def (whose variables are then the ones read), so nothing else could be what blocks
    // it (a condition like `x and not y.is_alive()` is left to the other kinds)
    // (a mixed wait, one the overrides alone could not release, keeps its native reads: they stay
    // overridden, and only the variables' held-back writers are activated)
    if (!mixed && (probe.calls.size > 0 || !this.callsAreDefs(gate.describe(), probe.fn?.prototype?.lineDefined))) return false;
    const held = new Set(
      this.writerStates(gate.describe(), probe.fn?.prototype?.lineDefined).flatMap((w) => w.threads.flatMap((t) => (t.held === undefined ? [] : [t.held])))
    );
    if (held.size === 0) return false;
    const bundles = [...held].sort((x, y) => x - y);
    for (const b of bundles) {
      this.extraBundles.add(b);
      this.session.activeBundles.add(b);
    }
    this.session.runtime.setActiveBundles(this.session.activeBundles);
    const names = bundles.map((b) => b.toString(16)).join(",");
    const entry = {
      after_s: Math.round(waited),
      condition: gate.describe(),
      kinds: ["trigger"],
      line: probe.fn?.prototype?.lineDefined,
      override: `bundle ${names} active`,
      script: thread.name,
      t: this.session.runtime.now,
    };
    this.assists.push(entry);
    this.session.log(
      `${ASSIST_LOG_PREFIX} ${this.where(thread, probe.fn)} ${entry.condition} after ${entry.after_s}s ` +
        `[trigger=${entry.override}: the client never entered the slice set of the thread that sets ${mixed ? "a variable it reads, its native reads stay overridden" : "it"}]`
    );
    return true;
  }

  // The script/def names whose bodies assign the top-level variable `name`, from the loaded
  // sources. Only files that declare it at top level count (a local of the same name in an
  // unrelated def is not a writer); `owner` (the instance path's last segment, e.g. the file
  // `dock_bundle` of `dock_bundle.area_clear`) narrows them to the file of that name
  // when one declares it.
  writersOf(name, owner) {
    const out = [];
    const assign = new RegExp(`^\\s+${name}\\s*=(?!=)`);
    const declares = new RegExp(`^(?!script |def |@|#)\\w[\\w<>, ]*\\s${name}\\s*(?:=.*)?$`);
    const base = (f) => f.path.slice(f.path.lastIndexOf("/") + 1).replace(/\.\w+$/, "");
    let files = (this.session.scripts.files ?? []).filter((f) =>
      String(f.text ?? "").split(/\r?\n/).some((l) => declares.test(l))
    );
    const owned = owner === undefined ? [] : files.filter((f) => base(f) === owner);
    if (owned.length > 0) files = owned;
    for (const file of files) {
      let current;
      let isDef = false;
      for (const line of String(file.text ?? "").split(/\r?\n/)) {
        const head = /^(?:script|def)\s+(\w+)\s*\(/.exec(line);
        if (head) {
          current = head[1];
          isDef = line.startsWith("def");
        } else if (current && assign.test(line) && !out.some((w) => w.script === current && w.path === file.path)) {
          out.push({ def: isDef, file: file.path.slice(file.path.lastIndexOf("/") + 1), path: file.path, script: current });
        }
      }
    }
    return out;
  }

  where(thread, fn) {
    return `${thread.name}:${fn?.prototype?.lineDefined ?? "?"}`;
  }

  // The first override that makes the condition true: { mode, touched }, or undefined.
  force(fn) {
    if (!fn) return undefined;
    for (const mode of MODES) {
      this.mode = mode;
      this.touched = new Set();
      this.reads = [];
      this.monitors = [];
      current = this;
      let results = [];
      try {
        results = this.session.runtime.vm.call(fn);
      } catch {
        results = [];
      } finally {
        current = undefined;
        this.mode = undefined;
      }
      if (this.touched.size > 0 && truthy(results[0])) {
        return { mode, monitors: this.monitors, reads: this.reads, touched: this.touched };
      }
    }
    return undefined;
  }
}

