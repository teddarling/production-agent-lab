import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Home, { metadata } from "@/app/page";
import { landingContent } from "@/lib/landing-content";

/**
 * Milestone A — AC1–AC14: the landing page rendered in jsdom.
 *
 * Exact copy is pinned in `lib/landing-content.test.ts` (AC15); this file
 * asserts that the page renders that content with the required structure.
 */

const REPO_URL = "https://github.com/teddarling/production-agent-lab";

const expectExternalLink = (link: HTMLElement): void => {
  expect(link).toHaveAttribute("href", REPO_URL);
  expect(link).toHaveAttribute("target", "_blank");
  const rel = link.getAttribute("rel") ?? "";
  expect(rel).toContain("noopener");
  expect(rel).toContain("noreferrer");
};

describe("AC1: page renders synchronously with landmark structure", () => {
  it("AC1: the default export is a synchronous function component", () => {
    expect(typeof Home).toBe("function");
    expect(Home.constructor.name).not.toBe("AsyncFunction");
  });

  it("AC1: rendering does not throw", () => {
    expect(() => render(<Home />)).not.toThrow();
  });

  it("AC1: renders exactly one banner, one main, and one contentinfo landmark", () => {
    render(<Home />);

    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getAllByRole("contentinfo")).toHaveLength(1);
  });
});

describe("AC2: title heading", () => {
  it("AC2: renders exactly one level-1 heading named 'Production Agent Lab'", () => {
    render(<Home />);

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveAccessibleName("Production Agent Lab");
  });
});

describe("AC3: tagline", () => {
  it("AC3: shows 'Build. Observe. Evaluate.' inside main", () => {
    render(<Home />);

    const main = screen.getByRole("main");
    expect(within(main).getByText(landingContent.tagline)).toBeVisible();
  });
});

describe("AC4: supporting line", () => {
  it("AC4: shows the supporting sentence inside main", () => {
    render(<Home />);

    const main = screen.getByRole("main");
    expect(within(main).getByText(landingContent.supportingLine)).toBeVisible();
  });
});

describe("AC5: eyebrow", () => {
  it("AC5: shows the eyebrow text inside main", () => {
    render(<Home />);

    const main = screen.getByRole("main");
    expect(within(main).getByText(landingContent.eyebrow)).toBeVisible();
  });
});

describe("AC6: workbench CTA", () => {
  it("AC6: renders a 'Launch Workbench' link to /workbench", () => {
    render(<Home />);

    const link = screen.getByRole("link", { name: "Launch Workbench" });
    expect(link).toHaveAttribute("href", "/workbench");
  });
});

describe("AC7: source CTA", () => {
  it("AC7: renders a 'View Source' link to the repo, opening safely in a new tab", () => {
    render(<Home />);

    expectExternalLink(screen.getByRole("link", { name: "View Source" }));
  });
});

describe("AC8: header", () => {
  it("AC8: the banner contains the wordmark text", () => {
    render(<Home />);

    const banner = screen.getByRole("banner");
    expect(within(banner).getByText("production-agent-lab")).toBeVisible();
  });

  it("AC8: the banner contains a GitHub link to the repo, opening safely in a new tab", () => {
    render(<Home />);

    const banner = screen.getByRole("banner");
    expectExternalLink(within(banner).getByRole("link", { name: "GitHub" }));
  });
});

describe("AC9: stack strip", () => {
  it("AC9: renders a level-2 heading named 'Stack'", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Stack" }),
    ).toBeVisible();
  });

  it("AC9: the 'Technology stack' list has the 8 stack items in order", () => {
    render(<Home />);

    const list = screen.getByRole("list", { name: "Technology stack" });
    const items = within(list).getAllByRole("listitem");

    expect(items).toHaveLength(8);
    expect(items.map((item) => item.textContent?.trim())).toEqual([
      ...landingContent.stack,
    ]);
  });
});

describe("AC10: capabilities section heading", () => {
  it("AC10: renders a level-2 heading named 'Capabilities'", () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { level: 2, name: "Capabilities" }),
    ).toBeVisible();
  });

  it("AC10: renders the section intro line", () => {
    render(<Home />);

    expect(
      screen.getByText("What the workbench demonstrates end to end."),
    ).toBeVisible();
  });
});

describe("AC11: capability cards", () => {
  it("AC11: the 'Capabilities' list has exactly 9 list items", () => {
    render(<Home />);

    const list = screen.getByRole("list", { name: "Capabilities" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(9);
  });

  it("AC11: each list item has a level-3 heading with the capability name, in order", () => {
    render(<Home />);

    const list = screen.getByRole("list", { name: "Capabilities" });
    const items = within(list).getAllByRole("listitem");

    landingContent.capabilities.forEach((capability, index) => {
      const item = items[index];
      expect(item).toBeDefined();
      const heading = within(item as HTMLElement).getByRole("heading", {
        level: 3,
      });
      expect(heading).toHaveAccessibleName(capability.name);
    });
  });
});

describe("AC12: capability card content", () => {
  it("AC12: each list item shows its description and zero-padded index", () => {
    render(<Home />);

    const list = screen.getByRole("list", { name: "Capabilities" });
    const items = within(list).getAllByRole("listitem");

    landingContent.capabilities.forEach((capability, index) => {
      const item = items[index];
      expect(item).toBeDefined();
      const scope = within(item as HTMLElement);
      expect(scope.getByText(capability.description)).toBeVisible();
      expect(scope.getByText(String(index + 1).padStart(2, "0"))).toBeVisible();
    });
  });
});

describe("AC13: footer", () => {
  it("AC13: the contentinfo landmark contains the portfolio framing line", () => {
    render(<Home />);

    expect(screen.getByRole("contentinfo")).toHaveTextContent(
      "Built as a public engineering portfolio project. No analytics, no persistence.",
    );
  });
});

describe("AC14: page metadata", () => {
  it("AC14: exports metadata with the landing title and supporting line", () => {
    expect(metadata.title).toBe("Production Agent Lab");
    expect(metadata.description).toBe(landingContent.supportingLine);
  });
});
