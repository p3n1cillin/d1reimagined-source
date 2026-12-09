// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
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

  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="w-full max-w-lg">
        <div className="mb-5 text-sm font-semibold">D1 Reimagined</div>
        <Card className="rounded-lg shadow-none">
          <CardHeader>
            <CardTitle className="font-sans text-xl">{state.title}</CardTitle>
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
                Close
              </Button>
              <Button onClick={() => onAction({ type: "update/retry" })}>
                Try again
              </Button>
            </CardFooter>
          ) : null}
        </Card>
        <p className="mt-4 text-xs text-muted">{releaseLabel}</p>
      </div>
    </main>
  );
}
