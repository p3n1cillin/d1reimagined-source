// SPDX-FileCopyrightText: Copyright 2026 D1 Reimagined contributors
// SPDX-License-Identifier: GPL-2.0-or-later
import { useEffect, useState } from "react";
import { listenToHost, postClientAction } from "@/bridge/host";
import { parseHostMessage, type InitState, type UpdateState } from "@/bridge/messages";
import { UpdateScreen } from "@/screens/UpdateScreen";

const initialUpdate: UpdateState = {
  phase: "checking",
  step: "download",
  done: 0,
  total: 0,
  progressPct: -1,
  target: "",
  failure: "",
  title: "Checking for updates...",
  detail: "Seeing if a newer release is available.",
};

export default function App() {
  const [init, setInit] = useState<InitState>({
    version: "",
    releaseLabel: "D1 Reimagined",
    testerMode: true,
    serversMode: "hosted",
  });
  const [update, setUpdate] = useState<UpdateState>(initialUpdate);

  useEffect(() => listenToHost((raw) => {
    const message = parseHostMessage(raw);
    if (message?.type === "init") setInit(message.payload);
    if (message?.type === "state/update") setUpdate(message.payload);
  }), []);

  useEffect(() => { postClientAction({ type: "ui/ready" }); }, []);
  return <UpdateScreen state={update} releaseLabel={init.releaseLabel} onAction={postClientAction} />;
}
