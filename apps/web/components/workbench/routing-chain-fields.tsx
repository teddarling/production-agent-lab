"use client";

import type { ProviderId } from "@repo/contracts";
import { NativeSelect } from "@repo/ai/components/native-select";

import {
  CHAIN_SLOTS,
  MODELS,
  PROVIDERS,
  resolveChain,
  setSlotModel,
  setSlotProvider,
} from "@/lib/provider-config";
import type { StrategySelection } from "@/lib/provider-config";
import { workbenchContent } from "@/lib/workbench-content";

const { configuration } = workbenchContent;

export interface RoutingChainFieldsProps {
  selection: StrategySelection;
  onSelectionChange: (selection: StrategySelection) => void;
  /** True while a run is in flight. */
  disabled: boolean;
}

/**
 * The Primary / Fallback 1 / Fallback 2 routing rows. Under a preset strategy
 * the rows display the resolved chain read-only; Custom mode makes them
 * editable.
 */
export function RoutingChainFields({
  selection,
  onSelectionChange,
  disabled,
}: RoutingChainFieldsProps) {
  const chain = resolveChain(selection);
  const isCustom = selection.mode === "custom";
  const fieldsDisabled = disabled || !isCustom;

  return (
    <fieldset className="space-y-3">
      <legend className="text-xs font-medium">
        {configuration.routingHeading}
      </legend>

      {CHAIN_SLOTS.map((slot, index) => {
        const ref = chain[slot.id];

        return (
          <div
            key={slot.id}
            className={
              index === 0
                ? "space-y-1.5"
                : "space-y-1.5 border-t border-border/60 pt-3"
            }
          >
            <p className="text-xs font-medium text-muted-foreground">
              {slot.label}
            </p>
            <NativeSelect
              aria-label={slot.providerSelectLabel}
              value={ref.provider}
              disabled={fieldsDisabled}
              onChange={(event) =>
                onSelectionChange(
                  setSlotProvider(
                    selection,
                    slot.id,
                    event.target.value as ProviderId,
                  ),
                )
              }
              className="h-8 w-full text-sm"
            >
              {PROVIDERS.map((provider) => (
                <option key={provider.id} value={provider.id}>
                  {provider.label}
                </option>
              ))}
            </NativeSelect>
            <NativeSelect
              aria-label={slot.modelSelectLabel}
              value={ref.model}
              disabled={fieldsDisabled}
              onChange={(event) =>
                onSelectionChange(
                  setSlotModel(selection, slot.id, event.target.value),
                )
              }
              className="h-8 w-full text-sm"
            >
              {MODELS[ref.provider].map((model) => (
                <option key={model.id} value={model.id}>
                  {model.label}
                </option>
              ))}
            </NativeSelect>
          </div>
        );
      })}

      <p className="text-xs leading-relaxed text-muted-foreground">
        {isCustom ? configuration.chainCustomHint : configuration.chainPresetHint}
      </p>
    </fieldset>
  );
}
