// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
import type { ClientAction, HostMessage } from "./messages";

interface WebViewBridge {
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
  removeEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
  postMessage(message: ClientAction): void;
}

declare global {
  interface Window { chrome?: { webview?: WebViewBridge } }
}

export function listenToHost(listener: (message: unknown) => void): () => void {
  const bridge = window.chrome?.webview;
  if (!bridge) return () => undefined;
  const eventListener = (event: MessageEvent<unknown>) => listener(event.data);
  bridge.addEventListener("message", eventListener);
  return () => bridge.removeEventListener("message", eventListener);
}

export function postClientAction(action: ClientAction): void {
  window.chrome?.webview?.postMessage(action);
}

export type { HostMessage };
