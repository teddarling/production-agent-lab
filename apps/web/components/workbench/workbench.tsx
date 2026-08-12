"use client";

import { useReducer, useState } from "react";

import type { AgentRunRequest } from "@repo/contracts";
import { roofingDemoRun } from "@repo/demo-data";

import { BriefForm } from "@/components/workbench/brief-form";
import { ConfigPanel } from "@/components/workbench/config-panel";
import { DemoPanel } from "@/components/workbench/demo-panel";
import { ResultTabs } from "@/components/workbench/result-tabs";
import { SettingsDrawer } from "@/components/workbench/settings-drawer";
import { WorkbenchHeader } from "@/components/workbench/workbench-header";
import {
  configuredCount,
  emptyCredentials,
  toProviderCredentials,
} from "@/lib/credentials";
import type { CredentialsState } from "@/lib/credentials";
import { selectVisibleEvalSummary } from "@/lib/eval-view";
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
import { useDemoPlayback } from "@/lib/use-demo-playback";
import { selectVisibleTrace } from "@/lib/visible-trace";
import { workbenchContent } from "@/lib/workbench-content";

export function Workbench() {
  const [state, dispatch] = useReducer(runReducer, initialRunState);
  const [brief, setBrief] = useState("");
  const [selection, setSelection] = useState<StrategySelection>(
    initialStrategySelection,
  );

  const [credentials, setCredentials] =
    useState<CredentialsState>(emptyCredentials);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const isRunning = state.phase === "running";
  const evalSummary = selectVisibleEvalSummary(state, roofingDemoRun);

  const demo = useDemoPlayback(roofingDemoRun, {
    onFinished: (result) => {
      dispatch({ type: "RUN_RESOLVED", result });
    },
  });

  const handleTryDemo = () => {
    setBrief(roofingDemoRun.brief);
    dispatch({ type: "RUN_STARTED" });
    demo.start();
  };

  const handleRun = async () => {
    demo.reset();
    dispatch({ type: "RUN_STARTED" });

    // The only place credentials leave React state, and only inside the
    // request contract shape.
    const creds = toProviderCredentials(credentials);
    const request: AgentRunRequest = {
      brief,
      ...toRunConfig(selection),
      ...(creds === undefined ? {} : { credentials: creds }),
    };
    dispatch(await executeRun(request));
  };

  return (
    <div className="flex min-h-svh flex-col bg-background text-foreground">
      <WorkbenchHeader
        keyCount={configuredCount(credentials)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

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
            onTryDemo={handleTryDemo}
            onRun={() => {
              void handleRun();
            }}
            state={state}
          />
          <DemoPanel
            demo={demo.state}
            trace={roofingDemoRun.result.trace}
            onRunLive={() => setSettingsOpen(true)}
          />
          <ResultTabs
            result={selectLatestResult(state)}
            trace={selectVisibleTrace(
              state,
              demo.state,
              roofingDemoRun.result.trace,
            )}
            {...(evalSummary === undefined ? {} : { evalSummary })}
          />
        </main>
      </div>

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        credentials={credentials}
        onCredentialsChange={setCredentials}
      />
    </div>
  );
}
