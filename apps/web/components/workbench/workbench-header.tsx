import Link from "next/link";

import { workbenchContent } from "@/lib/workbench-content";

export function WorkbenchHeader() {
  return (
    <header className="flex h-14 items-center gap-3 border-b border-border px-4 lg:px-6">
      <Link href="/" className="font-mono text-sm text-foreground">
        {workbenchContent.wordmark}
      </Link>
      <span aria-hidden="true" className="text-muted-foreground/50">
        /
      </span>
      <h1 className="text-sm font-medium">{workbenchContent.pageTitle}</h1>
      <a
        href={workbenchContent.repoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="ml-auto text-sm text-muted-foreground hover:text-foreground"
      >
        GitHub
      </a>
    </header>
  );
}
