// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
export const OUT = process.env.D1_STRIKE_GEN_OUT ?? resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../ps4/scripts/56578");
export const HDR = "# SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project\n# SPDX-License-Identifier: GPL-2.0-or-later\n";
export function loadWorld(w) {
  const j = JSON.parse(readFileSync(join(process.env.D1_BUNDLES_DIR ?? ".", `${w}.json`), "utf8"));
  const by = new Map(j.bundles.map((b) => [b.bundle >>> 0, b]));
  return { j, by };
}
export function write(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text.replace(/\n+$/, "\n"));
}
export function wrapComment(text, width = 96) {
  const out = [];
  for (const para of text.split("\n\n")) {
    let line = "#";
    for (const word of para.replace(/\n/g, " ").split(/\s+/)) {
      if ((line + " " + word).length > width) { out.push(line); line = "# " + word; } else line += " " + word;
    }
    out.push(line);
    out.push("#");
  }
  out.pop();
  return out.join("\n") + "\n";
}
export class Bundle {
  constructor(world, hex) {
    this.b = world.by.get(hex >>> 0);
    if (!this.b) throw new Error("no bundle " + hex.toString(16));
    this.rows = this.b.rows;
    this.used = new Set();
    this.byName = new Map(this.rows.map((r) => [r.name, r]));
  }
  pick(type, ...pats) {
    const res = pats.map((p) => new RegExp("^" + p + "$"));
    const out = this.rows.filter((r) => r.typeId === type && !r.name.includes(".") && res.some((re) => re.test(r.name))).map((r) => r.name);
    if (!out.length) throw new Error("nothing matches " + pats.join("|"));
    for (const o of out) this.used.add(o);
    return out;
  }
  sq(...pats) { return this.pick(1, ...pats); }
  obj(...pats) { return this.pick(4, ...pats); }
  one(name) {
    if (!this.byName.has(name)) throw new Error("no row " + name);
    this.used.add(name);
    return name;
  }
  decls() {
    const lines = [];
    const arrays = new Set();
    const T = { 1: "squad", 2: "squad_member", 4: "object" };
    for (const r of this.rows) {
      if (!this.used.has(r.name)) continue;
      const m = /^(.*)\[(\d+)\]$/.exec(r.name);
      if (m) {
        if (arrays.has(m[1])) continue;
        arrays.add(m[1]);
        const n = this.rows.filter((x) => x.typeId === r.typeId && x.name.startsWith(m[1] + "[") && /^\[\d+\]$/.test(x.name.slice(m[1].length))).length;
        lines.push(`static_array<${T[r.typeId]}, ${n}> ${m[1]}`);
        continue;
      }
      if (r.typeId === 29) {
        const tv = "tv_" + r.name.replace(/^pt_/, "");
        if (!(r.name.startsWith("pt_") && this.byName.get(tv)?.typeId === 58)) throw new Error("no volume for " + r.name);
        lines.push(`trigger_volume ${tv}`, `player_trigger ${r.name} bind(${tv})`);
        continue;
      }
      if (!T[r.typeId]) throw new Error("type " + r.typeId + " " + r.name);
      lines.push(`${T[r.typeId]} ${r.name}`);
    }
    return lines.join("\n") + "\n";
  }
}
export const L = (xs) => "[" + xs.join(", ") + "]";
export const HELPERS = `def place_group(squads):
    for sq in squads:
        sq.place()

def group_dead(squads):
    for sq in squads:
        if sq.alive_count() > 0:
            return false
    return true

# Place a group and wait for it to be dead.
def fight(squads):
    place_group(squads)
    sleep_until(group_dead(squads))
`;
export const WAIT_FALL = `
# A boss killed before it is seen standing must not hang the phase: wait
# briefly for it to stand, then for it to fall.
def wait_fall(boss):
    sleep_until_timeout(boss.is_alive(), 30)  # open value: ours
    sleep_until(not boss.is_alive())
`;
