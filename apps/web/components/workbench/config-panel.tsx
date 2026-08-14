"use client";

import { Label } from "@repo/ui/components/label";
import { NativeSelect } from "@repo/ui/components/native-select";
import { SegmentedControl } from "@repo/ui/components/segmented-control";

import { RoutingChainFields } from "@/components/workbench/routing-chain-fields";
import { STRATEGY_OPTIONS, selectStrategyOption } from "@/lib/provider-config";
import type { StrategyOptionId, StrategySelection } from "@/lib/provider-config";
import { workbenchContent } from "@/lib/workbench-content";

const { configuration, scenario } = workbenchContent;

const strategyOptions = STRATEGY_OPTIONS.map((option) => ({
  value: option.id,
  label: option.label,
}));

export interface ConfigPanelProps {
  selection: StrategySelection;
  onSelectionChange: (selection: StrategySelection) => void;
  /** True while a run is in flight. */
  disabled: boolean;
}

export function ConfigPanel({
  selection,
  onSelectionChange,
  disabled,
}: ConfigPanelProps) {
  const strategyValue: StrategyOptionId =
    selection.mode === "custom" ? "custom" : selection.strategy;

  return (
    <aside
      aria-label={configuration.heading}
      className="w-full border-b border-border p-4 lg:w-80 lg:shrink-0 lg:border-b-0 lg:border-r lg:p-5"
    >
      <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {configuration.heading}
      </h2>

      <div className="mt-4 space-y-6">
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
          <p className="text-xs font-medium">{configuration.strategyLabel}</p>
          <SegmentedControl
            label={configuration.strategyLabel}
            name="workbench-strategy"
            value={strategyValue}
            options={strategyOptions}
            disabled={disabled}
            onValueChange={(option) =>
              onSelectionChange(selectStrategyOption(selection, option))
            }
          />
        </div>

        <RoutingChainFields
          selection={selection}
          onSelectionChange={onSelectionChange}
          disabled={disabled}
        />
      </div>
    </aside>
  );
}
