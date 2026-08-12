import Image from "next/image";
import { Badge } from "@repo/ui/components/badge";
import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";

export default function Home() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-8 p-8">
      <main className="flex w-full max-w-3xl flex-col items-center gap-8">
        <Image
          src="/turborepo-dark.svg"
          alt="Turborepo logo"
          width={180}
          height={38}
          priority
          className="dark:hidden"
        />
        <Image
          src="/turborepo-light.svg"
          alt="Turborepo logo"
          width={180}
          height={38}
          priority
          className="hidden dark:block"
        />

        <div className="flex items-center gap-2">
          <Badge>Turborepo</Badge>
          <Badge variant="secondary">shadcn/ui</Badge>
          <Badge variant="outline">Tailwind CSS v4</Badge>
        </div>

        <Card className="w-full">
          <CardHeader>
            <CardTitle>Shared UI package</CardTitle>
            <CardDescription>
              These components are imported from{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                @repo/ui
              </code>{" "}
              and styled with Tailwind CSS v4 design tokens.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            <ol className="list-inside list-decimal space-y-2">
              <li>
                Get started by editing{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  apps/web/app/page.tsx
                </code>
              </li>
              <li>
                Add more components with{" "}
                <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">
                  pnpm dlx shadcn@latest add &lt;component&gt;
                </code>
              </li>
            </ol>
          </CardContent>
          <CardFooter className="gap-3">
            <Button asChild>
              <a
                href="https://turborepo.dev/docs"
                target="_blank"
                rel="noopener noreferrer"
              >
                Read the docs
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a
                href="https://ui.shadcn.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                Browse components
              </a>
            </Button>
          </CardFooter>
        </Card>
      </main>

      <footer className="flex gap-6 text-sm text-muted-foreground">
        <a
          href="https://vercel.com/templates?search=turborepo"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-foreground hover:underline"
        >
          Examples
        </a>
        <a
          href="https://turborepo.dev"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-foreground hover:underline"
        >
          Go to turborepo.dev →
        </a>
      </footer>
    </div>
  );
}
