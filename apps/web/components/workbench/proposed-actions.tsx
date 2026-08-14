"use client";

import type { ProposedAction } from "@repo/contracts";

import { workbenchContent } from "@/lib/workbench-content";

const { approval: approvalCopy } = workbenchContent;

const countLabel = (count: number): string =>
  `${String(count)} proposed action${count === 1 ? "" : "s"}`;

export interface ProposedActionsPanelProps {
  actions: ReadonlyArray<ProposedAction>;
}

/**
 * Read-only approval surface: what the run would do next, if a human says so.
 * A designed pause rather than an error, so it uses the sky "approval" accent
 * instead of the destructive palette. v0.1 ships no approve/reject workflow.
 */
export function ProposedActionsPanel({ actions }: ProposedActionsPanelProps) {
  return (
    <section
      aria-label={approvalCopy.regionLabel}
      className="mt-4 rounded-lg border border-sky-500/40 bg-sky-500/5 p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-600 dark:text-sky-400">
          {approvalCopy.heading}
        </h3>
        <span className="font-mono text-xs tabular-nums text-muted-foreground">
          {countLabel(actions.length)}
        </span>
      </div>

      <p className="mt-1 text-sm text-muted-foreground">
        {approvalCopy.description}
      </p>

      <ul
        aria-label={approvalCopy.listLabel}
        className="mt-3 divide-y divide-border"
      >
        {actions.map((action) => (
          <li
            key={action.id}
            className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2"
          >
            <span className="rounded-sm border border-border bg-muted px-1 font-mono text-[11px] text-muted-foreground">
              {action.type}
            </span>
            <span className="text-sm text-foreground">
              {action.description}
            </span>
            {action.integration === undefined ? null : (
              <span className="text-xs text-muted-foreground">
                {`${approvalCopy.integrationPrefix} ${action.integration}`}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
