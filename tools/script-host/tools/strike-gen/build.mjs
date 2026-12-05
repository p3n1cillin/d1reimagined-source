// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import fs from "node:fs";
import path from "node:path";
import { CARRY_CLASS, Enc, HDR, HELPERS, OUT, Phase, World, classKey, classSuffix, comment, objectiveClass, write } from "./lib.mjs";

const ind = (text, n = 4) => text.split("\n").map((l) => (l ? " ".repeat(n) + l : l)).join("\n");

const rg = (r) => (/^0x/i.test(r) ? r : `"${r}"`); // a region whose name was not found is its hash

// spec: see the world files
export function build(spec) {
  const world = new World(spec.world);
  const base = path.join(OUT, spec.world, "es");
  const root = path.join(base, spec.world);
  const sub = path.join(root, spec.world);
  const classes = new Map(); // suffix -> text
  const stats = { phases: spec.phases.length, bundles: spec.encounters.length, rows: {} };

  // encounters first (their decls are registered while their text is built)
  for (const e of spec.encounters) {
    const enc = new Enc(world, e.id ?? e.bundle);
    const body = e.body(enc);
    const header = `${HDR.trim()}\n#\n# es\\${spec.world}\\${spec.world}\\${e.bundle}.es\n#\n${comment(e.header)}\n`;
    const text = `${header}\n@activity_bundle(${e.id === undefined ? `"${e.bundle}"` : `0x${(e.id >>> 0).toString(16).padStart(8, "0")}`})\n${enc.emitDecls(e.extraDecls ?? [])}\n\n${HELPERS}\n\n${body.trim()}\n`;
    write(path.join(sub, `${e.bundle}.es`), text);
    stats.rows[e.bundle] = enc.rows.rows.length;
    stats.decls ??= {};
    stats.decls[e.bundle] = enc.decls.length;
  }

  // phases
  spec.phases.forEach((p, i) => {
    const ph = new Phase(world, spec.phaseBundle, p.name);
    if (!ph.rows.byName.has(p.name)) throw new Error(`no phase row ${p.name}`);
    const lines = [];
    for (const o of p.objectives ?? []) {
      const f = ph.flags(o);
      if (!ph.has(`${o}._player_objective`)) throw new Error(`${p.name}: no objective ${o}`);
      const { cls, text } = objectiveClass(spec.world, f);
      classes.set(cls, text);
      lines.push(`${cls} ${o}`);
      if (f.trig && !f.vol) {
        const area = p.areas?.[o];
        if (!area) throw new Error(`${p.name}: ${o} needs an area`);
        p.userImport = [...(p.userImport ?? []), `${o}.bind_area(${area})`];
      }
    }
    for (const b of p.bare ?? []) {
      if (!ph.has(b)) throw new Error(`${p.name}: no row ${b}`);
      lines.push(`player_objective ${b}`);
    }
    for (const [type, n] of p.decls ?? []) {
      if (!ph.has(n)) throw new Error(`${p.name}: no row ${n}`);
      lines.push(`${type} ${n}`);
    }
    for (const [cls, n] of p.instances ?? []) {
      lines.push(`${cls} ${n}`);
    }
    for (const e of p.encs ?? []) lines.push(`encounter_handle ${e}`);
    const trigLines = [];
    for (const pt of p.trigs ?? []) {
      const tv = pt.replace(/^pt_/, "tv_");
      if (!ph.has(pt) || !ph.has(tv)) throw new Error(`${p.name}: no ${pt} / ${tv}`);
      trigLines.push(`trigger_volume ${tv}`, `player_trigger ${pt} bind(${tv})`);
    }
    for (const m of p.monitors ?? []) {
      if (!ph.has(m)) throw new Error(`${p.name}: no ${m}`);
      trigLines.push(`player_monitor ${m}`);
    }
    for (const s of p.seqs ?? []) {
      if (!ph.has(s)) throw new Error(`${p.name}: no sequence ${s}`);
      trigLines.push(`sequence ${s}`);
    }
    const head = `${HDR.trim()}\n#\n# es\\${spec.world}\\${spec.world}\\${spec.world}_mission${i + 1}.esp\n#\n${comment(`Phase ${i + 1}, ${p.name}: ${p.comment}`)}\n`;
    const ui = p.userImport?.length ? `\ndef user_import():\n${ind(p.userImport.join("\n"))}\n` : "";
    const text = `${head}\n${[...lines, ...trigLines].join("\n")}\n\nscript init(): pass\n\n${p.outro ? "script complete():\n    c_lifetime_script_utilities.get_lifetime_sensor().end_game(30)  # the #506 scripts' usage (e.g. cosmo_portal_2), unverified; the restored scripts were not read" : "script complete(): pass"}\n${ui}${p.defs ? `\n${p.defs.trim()}\n` : ""}\nscript main():\n${ind(p.body.trim())}\n`;
    write(path.join(sub, `${spec.world}_mission${i + 1}.esp`), text);
  });

  for (const [cls, text] of classes) write(path.join(root, `${cls}.esu`), text);
  for (const [cls, text] of spec.extraClasses ?? []) write(path.join(root, `${cls}.esu`), text);
  if (spec.carry) write(path.join(root, `${spec.world}_carry.esu`), CARRY_CLASS(spec.world, spec.carry));

  // root
  const rootText = `${HDR.trim()}
#
# es\\${spec.world}\\${spec.world}.es
#
${comment(spec.rootComment)}
#
${spec.phases.map((p, i) => `#   ${spec.world}_mission${i + 1}.esp  ${p.name.padEnd(spec.pad ?? 28)} ${p.short}`).join("\n")}
#
${comment(spec.encountersComment ?? `The encounters are the strike's own bundles, each in the file named for its bundle (the FNV-1 of the file name is the bundle's group id; the export's bundle names were recovered that way).`)}

@activity_bundle("${spec.phaseBundle}")
${comment(spec.regionsComment)}
${spec.sliceNote ? `${spec.sliceNote}\n` : ""}@activity("${spec.world}")
@start_slice(${rg(spec.start[0])}, "${spec.start[1]}")
${spec.phases.map((p) => `@phase("${p.name}", ${rg(p.region)})`).join("\n")}

${spec.phases.map((p, i) => `${spec.world}_mission${i + 1} ${p.name}`).join("\n")}

@startup()
script ss_${spec.world}():
    print("script startup")
    c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.pregame)
`;
  write(path.join(root, `${spec.world}.es`), rootText);
  return stats;
}

export const READY = `sleep_until(c_player_script_utilities.all_players_are_ready())
c_lifetime_script_utilities.get_lifetime_sensor().set_state(e_activity_lifetime_state.active)`;

