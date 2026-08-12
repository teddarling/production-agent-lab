"use client";

import type { ModelStrategy } from "@repo/contracts";
import { Label } from "@repo/ai/components/label";
import { NativeSelect } from "@repo/ai/components/native-select";

import { workbenchContent } from "@/lib/workbench-content";

const { configuration, scenario, strategies } = workbenchContent;

export interface ConfigPanelProps {
  strategy: ModelStrategy;
  onStrategyChange: (strategy: ModelStrategy) => void;
  disabled: boolean;
}

export function ConfigPanel({
  strategy,
  onStrategyChange,
  disabled,
}: ConfigPanelProps) {
  return (
    <aside
      aria-label={configuration.heading}
      className="w-full border-b border-border p-4 lg:w-72 lg:shrink-0 lg:border-b-0 lg:border-r lg:p-5"
    >
      <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {configuration.heading}
      </h2>

      <div className="mt-4 space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="workbench-scenario" className="text-xs font-medium">
            {configuration.scenarioLabel}
          </Label>
          <NativeSelect
            id="workbench-scenario"
            defaultValue={scenario.id}
            className="h-8 w-full text-sm"
          >
            <option value={scenario.id}>{scenario.name}</option>
          </NativeSelect>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="workbench-strategy" className="text-xs font-medium">
            {configuration.strategyLabel}
          </Label>
          <NativeSelect
            id="workbench-strategy"
            value={strategy}
            disabled={disabled}
            onChange={(event) =>
              onStrategyChange(event.target.value as ModelStrategy)
            }
            className="h-8 w-full text-sm"
          >
            {strategies.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="workbench-provider" className="text-xs font-medium">
            {configuration.providerLabel}
          </Label>
          <NativeSelect
            id="workbench-provider"
            disabled
            defaultValue="auto"
            className="h-8 w-full text-sm"
          >
            <option value="auto">{configuration.autoOptionLabel}</option>
          </NativeSelect>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="workbench-model" className="text-xs font-medium">
            {configuration.modelLabel}
          </Label>
          <NativeSelect
            id="workbench-model"
            disabled
            defaultValue="auto"
            className="h-8 w-full text-sm"
          >
            <option value="auto">{configuration.autoOptionLabel}</option>
          </NativeSelect>
          <p className="text-xs text-muted-foreground">
            {configuration.overridesHint}
          </p>
        </div>
      </div>
    </aside>
  );
}
