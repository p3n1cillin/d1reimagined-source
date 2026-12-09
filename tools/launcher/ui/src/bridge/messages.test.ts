// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
import { describe, expect, it } from "vitest";
import { parseHostMessage } from "./messages";

const update = {
  phase: "updating",
  step: "download",
  done: 50,
  total: 100,
  progressPct: 50,
  target: "0.1.10",
  failure: "",
  title: "Updating to 0.1.10...",
  detail: "Downloading the update...",
};

describe("parseHostMessage", () => {
  it("accepts the typed update and init messages", () => {
    expect(parseHostMessage({ type: "state/update", payload: update })).toEqual({ type: "state/update", payload: update });
    const init = { version: "0.1.9", releaseLabel: "Tester release 0.1.9", testerMode: true, serversMode: "hosted" };
    expect(parseHostMessage({ type: "init", payload: init })).toEqual({ type: "init", payload: init });
  });

  it("rejects malformed, unknown, and non-finite messages", () => {
    expect(parseHostMessage(null)).toBeNull();
    expect(parseHostMessage({ type: "state/home", payload: {} })).toBeNull();
    expect(parseHostMessage({ type: "state/update", payload: { ...update, phase: "idle" } })).toBeNull();
    expect(parseHostMessage({ type: "state/update", payload: { ...update, done: Number.NaN } })).toBeNull();
    expect(parseHostMessage({ type: "init", payload: { serversMode: "hosted" } })).toBeNull();
  });
});
