// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
import { AlertCircle, Check, Download, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { ClientAction } from "@/bridge/messages";
import type { UpdateState } from "@/bridge/messages";

interface UpdateScreenProps {
  state: UpdateState;
  releaseLabel: string;
  onAction: (action: ClientAction) => void;
}

export function UpdateScreen({ state, releaseLabel, onAction }: UpdateScreenProps) {
  const failed = state.phase === "failed";
  const progress = state.progressPct >= 0 ? state.progressPct : null;
  const Icon = failed ? AlertCircle : state.phase === "done" ? Check : Download;

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-8 text-foreground">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(215,181,109,0.10),transparent_42%)]" />
      <div className="relative w-full max-w-xl">
        <div className="mb-10 text-center font-display text-sm font-semibold tracking-[0.32em] text-accent">
          D1 REIMAGINED
        </div>
        <Card>
          <CardHeader className="items-center text-center">
            <div className="mb-2 rounded-full border border-border bg-white/5 p-4 text-accent" aria-hidden="true">
              <Icon size={28} strokeWidth={1.6} />
            </div>
            <CardTitle>{state.title}</CardTitle>
            <CardDescription role="status" aria-live="polite">{state.detail}</CardDescription>
          </CardHeader>
          <CardContent>
            {progress !== null ? (
              <div className="space-y-2">
                <Progress value={progress} aria-label="Update progress" />
                <div className="flex justify-between text-xs text-muted">
                  <span>{state.step}</span>
                  <span>{progress}%</span>
                </div>
              </div>
            ) : !failed ? (
              <div className="h-2 overflow-hidden rounded-full bg-white/10" aria-label="Working">
                <div className="h-full w-1/3 animate-pulse rounded-full bg-accent" />
              </div>
            ) : null}
          </CardContent>
          {failed ? (
            <CardFooter>
              <Button variant="outline" onClick={() => onAction({ type: "window/close" })}>
                <X size={16} /> Close
              </Button>
              <Button onClick={() => onAction({ type: "update/retry" })}>
                <RotateCcw size={16} /> Try again
              </Button>
            </CardFooter>
          ) : null}
        </Card>
        <p className="mt-5 text-center text-xs text-muted">{releaseLabel}</p>
      </div>
    </main>
  );
}
