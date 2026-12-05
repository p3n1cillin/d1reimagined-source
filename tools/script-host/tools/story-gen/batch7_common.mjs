// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// What the seventh batch of story missions shares: the builder and the plain objective class (from the sixth batch) and a small
// description of an encounter bundle's squad flow. An encounter is written as named sections; a section is a list of steps in the
// order one run of the live capture shows the squads change, and the script runs it on its own thread:
//   { p: [squads] }   place the squads (a squad is a row name, an element name[i], an array's base name or a RegExp over row names)
//   { w: [squads] }   wait until the squads are dead
//   { pw: [squads] }  place them and wait until they are dead
//   { g: "trigger" }  wait until the (declared) player trigger has fired
//   { c: [objects] }  create the objects
// Each section becomes begin_<name>() (starts the thread) and <name>_cleared() (true once the section's last step is done).
import { buildBatch6, plainObjective } from "./batch6_common.mjs";

export { buildBatch6 as buildBatch7, plainObjective };

// Every element of an array row of the bundle, as name[i] strings.
export const all = (e, base) => {
  e.sq(base);
  return Array.from({ length: e.rows.arrays.get(base) }, (_, i) => `${base}[${i}]`);
};

// The elements i of an array row.
export const el = (e, base, ...i) => {
  e.sq(base);
  return i.map((n) => `${base}[${n}]`);
};

// A list of squads as the two list arguments of the helpers: the single squads and the arrays (an array given by its base name).
function lists(e, items) {
  const singles = [];
  const arrays = [];
  for (const it of items) {
    if (it instanceof RegExp) {
      const r = e.sq(it);
      singles.push(...r.singles);
      arrays.push(...r.arrays);
      continue;
    }
    const m = /^(.+)\[(\d+)\]$/.exec(it);
    if (m) {
      e.sq(m[1]);
      singles.push(it);
      continue;
    }
    const r = e.sq(it);
    singles.push(...r.singles);
    arrays.push(...r.arrays);
  }
  return `[${singles.join(", ")}], [${arrays.join(", ")}]`;
}

// The text of an encounter's sections (see the head of this file).
export function sections(e, secs) {
  const out = [];
  for (const [name, steps] of Object.entries(secs)) {
    e.bools.push(`${name}_done = false`);
    const lines = [];
    for (const s of steps) {
      if (s.g) lines.push(`sleep_until(${s.g}.is_triggered())`);
      if (s.p) lines.push(`place_squads(${lists(e, s.p)})`);
      if (s.w) lines.push(`sleep_until(squads_dead(${lists(e, s.w)}))`);
      if (s.pw) lines.push(`place_squads(${lists(e, s.pw)})`, `sleep_until(squads_dead(${lists(e, s.pw)}))`);
      if (s.c) {
        e.obj(...s.c);
        for (const o of s.c) lines.push(`${o}.create()`);
      }
    }
    out.push(`def begin_${name}():
    sc_${name}.wake()

script sc_${name}():
${lines.map((l) => `    ${l}`).join("\n")}
    ${name}_done = true

def ${name}_cleared():
    return ${name}_done`);
  }
  return out.join("\n\n");
}
