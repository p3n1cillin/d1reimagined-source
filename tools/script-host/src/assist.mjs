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
// What may be assisted (D1_AH_SCRIPTS_ASSIST_KINDS, default all five):
//   squad         Squad.alive_count() / current_in_combat_count(), and the kill tally a
//                 kill listener's get_count() reads
//   trigger       PlayerTrigger.is_triggered(), a trigger/volume's test_any_inside() /
//                 any_objects_are_inside(), a PlayerMonitor's get_count()
//   interactable  Object.is_active() (an interactable used since clear())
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
// and said so once. Reads of other kinds, and of kinds not in the filter, are never touched.

export const ASSIST_KINDS = Object.freeze(["squad", "trigger", "interactable", "cinematic", "ready"]);
export const ASSIST_LOG_PREFIX = "⚠ ASSIST (lab, synthetic):";

// What the counts and booleans are tried as, in order.
const COUNTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 16, 24, 32, 64];
const MODES = [
  ...COUNTS.map((n) => ({ bool: true, num: n })),
  { bool: false, num: 0 },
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
  let kinds = new Set(ASSIST_KINDS);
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
    case "is_triggered":
    case "test_any_inside":
    case "any_objects_are_inside":
      return { kind: "trigger", count: false };
    case "is_complete":
      // the native verb only answers (unknown) when the objective's own script did not load
      return /trigger_volume_objective$/.test(self.path ?? "") ? { kind: "trigger", count: false } : undefined;
    case "is_active":
      return typeId === types.Object ? { kind: "interactable", count: false } : undefined;
    case "is_done":
      return typeId === types.Cinematic ? { kind: "cinematic", count: false } : undefined;
    case "get_count": {
      if (typeId === types.PlayerMonitor) return { kind: "trigger", count: true };
      const watch = self.incident?.watch;
      if (watch) {
        // A listener bound by identifier counts interactions; any other counts kills.
        const interaction = !watch.squads && self.handle !== undefined;
        return { kind: interaction ? "interactable" : "squad", count: true };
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
          return [read.count ? forcing.mode.num : forcing.mode.bool];
        }
      }
    }
    return original.call(this, invocation);
  };
}

const truthy = (v) => v !== undefined && v !== null && v !== false;

export class Assist {
  // session: the ActivitySession; options: { seconds, kinds }
  constructor(session, options) {
    this.session = session;
    this.seconds = options.seconds;
    this.kinds = options.kinds;
    this.assists = [];
    this.gates = new WeakMap();
    this.mode = undefined;
    this.touched = new Set();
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
        if (waited >= this.seconds && !blindLogged) {
          blindLogged = true;
          this.session.log(
            `assist (lab, synthetic): ${this.where(thread, probe.fn)} ${gate.describe()} ` +
              `blocked ${Math.round(waited)}s and reads nothing assistable [${[...this.kinds].join(",")}]; reads: ${this.callList(probe)}`
          );
        }
        return false;
      }
      if (waited < this.seconds) return false;
      if (this.session.runtime.now < retryAt) return false;
      const forced = this.force(probe.fn);
      if (!forced) {
        retryAt = this.session.runtime.now + RETRY_SECONDS;
        if (!unreleasable) {
          unreleasable = true;
          this.session.log(
            `assist (lab, synthetic): ${this.where(thread, probe.fn)} ${gate.describe()} ` +
              `not released: no override of [${[...this.kinds].join(",")}] makes it true; reads: ${this.callList(probe)}`
          );
        }
        return false;
      }
      const entry = {
        after_s: Math.round(waited),
        condition: gate.describe(),
        kinds: [...forced.touched].sort(),
        line: probe.fn?.prototype?.lineDefined,
        override: forced.mode.bool === false ? "false" : `true/${forced.mode.num}`,
        script: thread.name,
        t: this.session.runtime.now,
      };
      this.assists.push(entry);
      this.session.log(
        `${ASSIST_LOG_PREFIX} ${this.where(thread, probe.fn)} ${entry.condition} after ${entry.after_s}s ` +
          `[${entry.kinds.join(",")}=${entry.override}]`
      );
      return true;
    };
  }

  // The condition's calls (host object:verb) the last real evaluation made, capped.
  callList(probe) {
    const all = [...probe.calls];
    return all.length === 0 ? "none" : all.slice(0, 12).join(", ") + (all.length > 12 ? `, +${all.length - 12} more` : "");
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
        return { mode, touched: this.touched };
      }
    }
    return undefined;
  }
}

