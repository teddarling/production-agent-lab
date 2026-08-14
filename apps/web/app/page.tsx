import type { Metadata } from "next";

import { CapabilitiesGrid } from "@/components/landing/capabilities-grid";
import { Hero } from "@/components/landing/hero";
import { StackStrip } from "@/components/landing/stack-strip";
import { landingContent } from "@/lib/landing-content";

export const metadata = {
  title: landingContent.title,
  description: landingContent.supportingLine,
} satisfies Metadata;

export default function Home() {
  return (
    <div className="min-h-svh bg-background text-foreground">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center justify-between px-6">
          <span className="font-mono text-sm text-foreground">
            production-agent-lab
          </span>
          <a
            href={landingContent.repoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            GitHub
          </a>
        </div>
      </header>

      <main>
        <Hero
          eyebrow={landingContent.eyebrow}
          title={landingContent.title}
          tagline={landingContent.tagline}
          supportingLine={landingContent.supportingLine}
          repoUrl={landingContent.repoUrl}
        />
        <StackStrip items={landingContent.stack} />
        <CapabilitiesGrid capabilities={landingContent.capabilities} />
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto w-full max-w-5xl px-6 py-8 font-mono text-xs text-muted-foreground">
          Built as a public engineering portfolio project. No analytics, no
          persistence.
        </div>
      </footer>
    </div>
  );
}
