// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { UpdateScreen } from "./UpdateScreen";
import type { UpdateState } from "@/bridge/messages";

const base: UpdateState = {
  phase: "updating",
  step: "download",
  done: 5,
  total: 10,
  progressPct: 50,
  target: "0.1.10",
  failure: "",
  title: "Updating to 0.1.10...",
  detail: "Downloading the update...",
};

describe("UpdateScreen", () => {
  it("renders host-owned progress text", () => {
    render(<UpdateScreen state={base} releaseLabel="Tester release 0.1.9" onAction={vi.fn()} />);
    expect(screen.getByRole("heading").textContent).toBe(base.title);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("50");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("sends only retry and close actions on failure", () => {
    const onAction = vi.fn();
    render(<UpdateScreen state={{ ...base, phase: "failed", title: "Update failed" }} releaseLabel="" onAction={onAction} />);
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));
    fireEvent.click(screen.getByRole("button", { name: /close/i }));
    expect(onAction.mock.calls.map(([action]) => action.type)).toEqual(["update/retry", "window/close"]);
  });
});
