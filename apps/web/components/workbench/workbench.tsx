"use client";

import { useReducer, useState } from "react";

import type { AgentRunRequest } from "@repo/contracts";

import { BriefForm } from "@/components/workbench/brief-form";
import { ConfigPanel } from "@/components/workbench/config-panel";
import { ResultTabs } from "@/components/workbench/result-tabs";
import { WorkbenchHeader } from "@/components/workbench/workbench-header";
import {
  initialStrategySelection,
  toRunConfig,
} from "@/lib/provider-config";
import type { StrategySelection } from "@/lib/provider-config";
import { executeRun } from "@/lib/run-client";
import {
  initialRunState,
  runReducer,
  selectLatestResult,
} from "@/lib/run-machine";
import { workbenchContent } from "@/lib/workbench-content";

export function Workbench() {
  const [state, dispatch] = useReducer(runReducer, initialRunState);
  const [brief, setBrief] = useState("");
  const [selection, setSelection] = useState<StrategySelection>(
    initialStrategySelection,
  );

  const isRunning = state.phase === "running";

  const handleRun = async () => {
    dispatch({ type: "RUN_STARTED" });

    const request: AgentRunRequest = { brief, ...toRunConfig(selection) };
    dispatch(await executeRun(request));
  };

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <WorkbenchHeader />

      <div className="flex flex-1 flex-col lg:flex-row">
        <ConfigPanel
          selection={selection}
          onSelectionChange={setSelection}
          disabled={isRunning}
        />

        <main className="flex flex-1 flex-col">
          <BriefForm
            brief={brief}
            onBriefChange={setBrief}
            onUseExample={() => setBrief(workbenchContent.scenario.exampleBrief)}
            onRun={() => {
              void handleRun();
            }}
            state={state}
          />
          <ResultTabs result={selectLatestResult(state)} />
        </main>
      </div>
    </div>
  );
}
