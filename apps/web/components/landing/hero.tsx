import Link from "next/link";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";

export interface HeroProps {
  readonly eyebrow: string;
  readonly title: string;
  readonly tagline: string;
  readonly supportingLine: string;
  readonly repoUrl: string;
}

export function Hero({
  eyebrow,
  title,
  tagline,
  supportingLine,
  repoUrl,
}: HeroProps) {
  return (
    <section className="mx-auto w-full max-w-5xl px-6 pt-20 pb-16 md:pt-28 md:pb-20">
      <Badge
        variant="outline"
        className="font-mono text-xs tracking-widest text-muted-foreground uppercase"
      >
        {eyebrow}
      </Badge>

      <h1 className="mt-5 text-4xl font-semibold tracking-tight text-balance md:text-6xl">
        {title}
      </h1>

      <p className="mt-3 text-xl font-medium text-muted-foreground md:text-2xl">
        {tagline}
      </p>

      <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground">
        {supportingLine}
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button asChild size="lg">
          <Link href="/workbench">Launch Workbench</Link>
        </Button>
        <Button asChild variant="outline" size="lg">
          <a href={repoUrl} target="_blank" rel="noopener noreferrer">
            View Source
          </a>
        </Button>
      </div>
    </section>
  );
}
