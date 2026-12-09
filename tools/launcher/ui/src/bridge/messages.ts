// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later

export type UpdatePhase = "checking" | "updating" | "failed" | "restarting" | "done";
export type UpdateStep = "download" | "verify" | "unpack" | "install" | "restart";

export interface InitState {
  version: string;
  releaseLabel: string;
  testerMode: boolean;
  serversMode: "hosted" | "local";
}

export interface UpdateState {
  phase: UpdatePhase;
  step: UpdateStep;
  done: number;
  total: number;
  progressPct: number;
  target: string;
  failure: string;
  title: string;
  detail: string;
}

export type HostMessage =
  | { type: "init"; payload: InitState }
  | { type: "state/update"; payload: UpdateState };

export type ClientAction =
  | { type: "ui/ready" }
  | { type: "update/retry" }
  | { type: "window/close" }
  | { type: "open/external"; payload: { target: "discord" | "logs-folder" | "data-folder" } };

const phases = new Set<UpdatePhase>(["checking", "updating", "failed", "restarting", "done"]);
const steps = new Set<UpdateStep>(["download", "verify", "unpack", "install", "restart"]);
const stringFields = ["version", "releaseLabel"] as const;
const updateStrings = ["target", "failure", "title", "detail"] as const;
const updateNumbers = ["done", "total", "progressPct"] as const;

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function validStrings(value: Record<string, unknown>, fields: readonly string[]): boolean {
  return fields.every((field) => typeof value[field] === "string");
}

export function parseHostMessage(value: unknown): HostMessage | null {
  const message = record(value);
  const payload = record(message?.payload);
  if (!message || !payload || typeof message.type !== "string") return null;
  if (message.type === "init") {
    return validStrings(payload, stringFields) &&
      typeof payload.testerMode === "boolean" &&
      (payload.serversMode === "hosted" || payload.serversMode === "local")
      ? { type: "init", payload: payload as unknown as InitState }
      : null;
  }
  if (message.type === "state/update") {
    return phases.has(payload.phase as UpdatePhase) &&
      steps.has(payload.step as UpdateStep) &&
      validStrings(payload, updateStrings) &&
      updateNumbers.every((field) => typeof payload[field] === "number" && Number.isFinite(payload[field]))
      ? { type: "state/update", payload: payload as unknown as UpdateState }
      : null;
  }
  return null;
}
