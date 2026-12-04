// SPDX-FileCopyrightText: Copyright 2026 Destiny 1 Preservation Project
// SPDX-License-Identifier: GPL-2.0-or-later
//
// The generated base scripts (tools/ps4_setup/d1-script-base.py): the generator on a synthetic
// export (needs only python), and one real small world generated and replayed offline with the lab
// assist (needs the private export, the 56578 scripts and BullShcript; skips with the reason).

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { findBullshcript, loadBullshcript } from "../src/bullshcript.mjs";
import { IncidentTable } from "../src/incidents.mjs";
import { replayWorld } from "../tools/replay-generated.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const GENERATOR = resolve(HERE, "../../ps4_setup/d1-script-base.py");
const python = ["python3", "python"].find((p) => spawnSync(p, ["--version"]).status === 0);
const row = (name, typeId, typeIndex) => ({ name, nameHash: 0, typeId, typeIndex });

function generate(exports, out, ...extra) {
  const r = spawnSync(python, [GENERATOR, "--exports", exports, "--out", out, ...extra], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout;
}

describe("the generator on a synthetic export", { skip: python ? false : "no python on PATH" }, () => {
  it("writes a root, one phase file per phase row and an encounter, all headed as generated", () => {
    const dir = mkdtempSync(join(tmpdir(), "d1-base-"));
    try {
      const exports = join(dir, "in");
      const out = join(dir, "out");
      spawnSync(python, ["-c", `import os;os.makedirs(r'${exports}')`]);
      writeFileSync(
        join(exports, "w_syn.json"),
        JSON.stringify({
          world: "w_syn",
          slices: [{ slice_set: 0, region_hash: 1, state_hash: 2, valid: true, bundles: [] }],
          bundles: [
            { bundle: 100, tag: 1, rows: [row("p_one", 60, 0), row("p_two", 60, 1), row("p_one.sq_a", 1, 2), row("p_two.pt_x", 29, 3)] },
            { bundle: 200, tag: 2, rows: [row("sq_e1", 1, 0), row("sq_e2", 1, 1), row("pt_e", 29, 2)] },
          ],
        })
      );
      const list = generate(exports, out);
      assert.match(list, /include\tw_syn\tno restored script/);
      const folder = join(out, "w_syn", "es", "generated", "w_syn");
      const files = readdirSync(folder).sort();
      assert.deepEqual(files, ["gen_000000c8.es", "w_syn.es", "w_syn_mission1.esp", "w_syn_mission2.esp"]);
      for (const f of files) {
        const text = readFileSync(join(folder, f), "utf8");
        assert.match(text, /GENERATED BASE, not Bungie's script/);
        assert.match(text, /d1-script-base\.py v\d+/);
        assert.match(text, /from the content export of the world "w_syn"/);
        assert.match(text, /flow inferred from row order|Flow inferred from row order|row order/i);
      }
      const root = readFileSync(join(folder, "w_syn.es"), "utf8");
      assert.match(root, /@activity_bundle\(0x00000064\)/);
      assert.match(readFileSync(join(folder, "w_syn_mission2.esp"), "utf8"), /set_activity_complete\(\)/);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});

const realSkip = !python
  ? "no python on PATH"
  : !findBullshcript()
    ? "no built BullShcript checkout (set D1_BULLSHCRIPT_DIR)"
    : !process.env.D1_SCRIPTS_DIR || !process.env.D1_BUNDLES_DIR || !existsSync(join(process.env.D1_BUNDLES_DIR, "quest_nitrogen.json"))
      ? "needs D1_SCRIPTS_DIR (56578 scripts) and D1_BUNDLES_DIR (the private export with quest_nitrogen.json)"
      : false;

describe("a generated base on a real export", { skip: realSkip }, () => {
  it("compiles clean and reaches activity_complete offline under the assist", { timeout: 300000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "d1-base-"));
    try {
      generate(process.env.D1_BUNDLES_DIR, dir, "--world", "quest_nitrogen", "--restored", process.env.D1_SCRIPTS_DIR);
      const bs = await loadBullshcript();
      const result = await replayWorld({
        baseDir: process.env.D1_SCRIPTS_DIR,
        bs,
        bundlesDir: process.env.D1_BUNDLES_DIR,
        genDir: dir,
        incidents: IncidentTable.load(),
        seconds: 600,
        world: "quest_nitrogen",
      });
      assert.equal(result.compile_errors, 0, result.first_errors.join("\n"));
      assert.ok(result.phases > 0 && result.phases_reached === result.phases, `phases ${result.phases_reached}/${result.phases}`);
      assert.equal(result.complete, true, `blocked: ${result.blocked}`);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});
