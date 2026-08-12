import Link from "next/link";

import { Button } from "@repo/ui/components/button";

import { workbenchContent } from "@/lib/workbench-content";

export interface WorkbenchHeaderProps {
  /** Number of providers with a key entered; renders a count badge when > 0. */
  keyCount: number;
  onOpenSettings: () => void;
}

export function WorkbenchHeader({
  keyCount,
  onOpenSettings,
}: WorkbenchHeaderProps) {
  return (
    <header className="flex h-14 items-center gap-3 border-b border-border px-4 lg:px-6">
      <Link href="/" className="font-mono text-sm text-foreground">
        {workbenchContent.wordmark}
      </Link>
      <span aria-hidden="true" className="text-muted-foreground/50">
        /
      </span>
      <h1 className="text-sm font-medium">{workbenchContent.pageTitle}</h1>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onOpenSettings}
        className="ml-auto"
      >
        {workbenchContent.settings.triggerLabel}
        {keyCount > 0 ? (
          <span
            aria-hidden="true"
            className="inline-flex size-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-medium text-primary-foreground"
          >
            {String(keyCount)}
          </span>
        ) : null}
      </Button>
      <a
        href={workbenchContent.repoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        GitHub
      </a>
    </header>
  );
}
