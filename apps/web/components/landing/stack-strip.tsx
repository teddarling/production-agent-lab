import { Badge } from "@repo/ai/components/badge";

export interface StackStripProps {
  readonly items: readonly string[];
}

export function StackStrip({ items }: StackStripProps) {
  return (
    <section className="border-t border-border">
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <h2 className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
          Stack
        </h2>
        <ul aria-label="Technology stack" className="mt-4 flex flex-wrap gap-2">
          {items.map((item) => (
            <li key={item}>
              <Badge variant="outline" className="font-mono text-xs">
                {item}
              </Badge>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
