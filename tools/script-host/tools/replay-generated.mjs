#!/usr/bin/env node
// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// Batch offline replay of the generated base scripts (ps4/scripts/56578/generated/<world>): every
// world is loaded as an overlay on D1_SCRIPTS_DIR, run from phase 0 on its content export with
// the lab assist (D1_AH_SCRIPTS_ASSIST semantics, synthetic) releasing the waits that need a
// player, and reported as one row: phases, compile errors, whether it reached activity_complete,
// script seconds, and the first wait still blocking if not. Offline, synthetic: not in-game.
//
//   D1_SCRIPTS_DIR=<scripts> D1_BUNDLES_DIR=<exports> node tools/replay-generated.mjs GENERATED_DIR
//       [--seconds 3600] [--assist 20] [--only a,b] [--kinds squad,trigger,...] [--md out.md] [--json out.json]
//
// Names and counts only leave this tool; no script text.

import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { ScriptSet } from "../src/scripts.mjs";
import { ActivitySession, bundlesPathFor, readBundlesFile } from "../src/session.mjs";

export const DEFAULT_KINDS = "squad,trigger,interactable,cinematic,ready";

export async function replayWorld({ bs, baseDir, genDir, world, bundlesDir, seconds = 3600, assistSeconds = 20, kinds = DEFAULT_KINDS, incidents }) {
  const row = {
    world,
    phases: 0,
    phases_reached: 0,
    compile_errors: 0,
    first_errors: [],
    complete: false,
    ended: false,
    seconds: 0,
    blocked: "",
  };
  let scripts;
  try {
    scripts = overlaySet(bs.api, baseDir, join(genDir, world));
  } catch (error) {
    row.compile_errors = 1;
    row.first_errors.push(`load: ${error.message}`.slice(0, 200));
    return row;
  }
  const bundlesPath = bundlesPathFor(world, { D1_BUNDLES_DIR: bundlesDir });
  if (!bundlesPath) {
    row.blocked = "no content export";
    return row;
  }
  const activity = scripts.activity(world);
  if (!activity) {
    row.blocked = "no script starts the activity";
    return row;
  }
  row.phases = activity.phases.length;
  const opts = {
    activity: world,
    assist: assistSeconds > 0 ? { seconds: assistSeconds, kinds: new Set(kinds.split(",")) } : undefined,
    bs,
    bundles: readBundlesFile(bundlesPath),
    emit: () => undefined,
    incidents,
    phaseIndex: 0,
    scripts,
  };
  let session;
  try {
    session = await ActivitySession.create(opts);
  } catch (error) {
    row.blocked = `create: ${error.message}`.slice(0, 200);
    return row;
  }
  const loaded = session.loaded();
  // Errors in any generated file, not only those the activity's closure reaches.
  const own = [...scripts.errorsByPath].filter(([path]) => path.includes("/generated/")).flatMap(([path, list]) => list.map((e) => `${path}:${e}`));
  const errors = [...new Set([...loaded.compile_errors, ...own])];
  row.compile_errors = errors.length;
  row.first_errors = errors.slice(0, 3).map((e) => e.replace(/^.*\/generated\//, ""));
  const seen = (msgs) => {
    for (const m of msgs) {
      if (m.type === "phase") row.phases_reached = Math.max(row.phases_reached, m.index + 1);
      else if (m.type === "activity_complete") row.complete = true;
      else if (m.type === "ended") row.ended = true;
    }
  };
  seen(session.handle({ type: "start" }));
  seen(session.handle({ key: "0", type: "player_spawned" }));
  const ticks = Math.round(seconds * session.tickHz);
  for (let t = 1; t <= ticks && !row.complete; t++) {
    seen(session.handle({ now: t, type: "tick" }));
  }
  row.seconds = Math.round(session.runtime.now);
  if (!row.complete) {
    const waits = session.runtime
      .debugSnapshot()
      .threads.filter((t) => t.state !== "dead" && t.waitingOn)
      .map((t) => `${t.name} :: ${String(t.waitingOn).replace(/\s+/g, " ")}`);
    row.blocked = (waits[0] ?? "no live thread").slice(0, 160);
  }
  return row;
}

// The generated folder on top of the restored one, in memory only (nothing is copied anywhere): a
// restored file that starts an activity the generated folder starts is dropped, so the base stands
// in for the stub. The shared binders and utilities come from the restored folder.
let baseCache;
export function overlaySet(api, baseDir, genWorldDir) {
  baseCache ??= api.loadScriptFolder(baseDir).files;
  const gen = api.loadScriptFolder(genWorldDir).files;
  const claimed = new Set(gen.flatMap((f) => f.activityStart?.activities ?? []));
  const base = baseCache.filter((f) => !(f.activityStart?.activities ?? []).some((a) => claimed.has(a)));
  return new ScriptSet(api, [...base, ...gen], { dir: genWorldDir });
}

export function worldsIn(genDir) {
  return readdirSync(genDir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(genDir, e.name, "es")))
    .map((e) => e.name)
    .sort();
}

export function table(rows) {
  const lines = [
    "| world | phases | reached | compile errors | activity_complete | script s | first blocking wait |",
    "|---|---:|---:|---:|---|---:|---|",
  ];
  for (const r of rows) {
    lines.push(
      `| ${r.world} | ${r.phases} | ${r.phases_reached} | ${r.compile_errors} | ${r.complete ? "yes" : "no"} | ${r.seconds} | ${r.complete ? "" : r.blocked.replaceAll("|", "/")} |`
    );
  }
  const clean = rows.filter((r) => r.compile_errors === 0).length;
  const done = rows.filter((r) => r.complete).length;
  lines.push("", `${rows.length} worlds, ${clean} compile-clean, ${done} reached activity_complete.`);
  return lines.join("\n") + "\n";
}

const self = process.argv[1]?.replaceAll("\\", "/");
if (self && import.meta.url.endsWith(self.slice(self.lastIndexOf("/")))) {
  const argv = process.argv.slice(2);
  const opt = (k, d) => {
    const i = argv.indexOf(k);
    return i < 0 ? d : argv[i + 1];
  };
  const genDir = argv[0];
  const baseDir = process.env.D1_SCRIPTS_DIR;
  const bundlesDir = process.env.D1_BUNDLES_DIR;
  if (!genDir || !baseDir || !bundlesDir) {
    console.error("usage: D1_SCRIPTS_DIR=<scripts> D1_BUNDLES_DIR=<exports> replay-generated.mjs GENERATED_DIR [--seconds N] [--assist N] [--only a,b] [--md FILE] [--json FILE]");
    process.exit(2);
  }
  const only = opt("--only")?.split(",");
  const bs = await loadBullshcript();
  const incidents = IncidentTable.load();
  const rows = [];
  for (const world of worldsIn(genDir)) {
    if (only && !only.includes(world)) continue;
    const row = await replayWorld({
      assistSeconds: Number(opt("--assist", 20)),
      baseDir,
      bs,
      bundlesDir,
      genDir,
      incidents,
      kinds: opt("--kinds", DEFAULT_KINDS),
      seconds: Number(opt("--seconds", 3600)),
      world,
    });
    rows.push(row);
    console.error(`${world}: errors ${row.compile_errors}, phases ${row.phases_reached}/${row.phases}, complete ${row.complete}, ${row.seconds}s`);
  }
  const md = table(rows);
  if (opt("--md")) writeFileSync(opt("--md"), md);
  if (opt("--json")) writeFileSync(opt("--json"), JSON.stringify(rows, null, 1));
  process.stdout.write(md);
}
