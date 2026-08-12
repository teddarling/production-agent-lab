import type { Capability } from "@/lib/landing-content";

export interface CapabilitiesGridProps {
  readonly capabilities: readonly Capability[];
}

export function CapabilitiesGrid({ capabilities }: CapabilitiesGridProps) {
  return (
    <section className="border-t border-border">
      <div className="mx-auto w-full max-w-5xl px-6 py-16 md:py-20">
        <h2 className="text-2xl font-semibold tracking-tight">Capabilities</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          What the workbench demonstrates end to end.
        </p>

        <ul
          aria-label="Capabilities"
          className="mt-8 grid gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 lg:grid-cols-3"
        >
          {capabilities.map((capability, index) => (
            <li
              key={capability.name}
              className="flex flex-col gap-2 bg-card p-6"
            >
              <span className="font-mono text-xs text-muted-foreground">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3 className="text-sm font-medium">{capability.name}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {capability.description}
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
