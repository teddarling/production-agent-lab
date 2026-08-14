import type {
  CapabilityRecord,
  CapabilityResearchService,
} from "../tool-dependencies.js";

type DemoCatalogEntry = CapabilityRecord & {
  readonly platform: string;
  readonly keywords: readonly string[];
};

const DEMO_CAPABILITY_CATALOG: readonly DemoCatalogEntry[] = [
  {
    platform: "GoHighLevel",
    capability: "Webhooks",
    support: "partial",
    summary:
      "Demo catalog entry indicating that webhook support may be available for selected events.",
    evidence: [
      "Demo catalog only; no live platform documentation was queried.",
    ],
    limitations: [
      "Verify current event coverage, account permissions, and delivery behavior.",
    ],
    keywords: ["webhook", "webhooks", "event", "events"],
  },
  {
    platform: "GoHighLevel",
    capability: "Custom fields",
    support: "unknown",
    summary:
      "The demo catalog does not establish the required custom-field behavior.",
    evidence: ["Demo catalog only; no live capability lookup was performed."],
    limitations: ["Verify field APIs, scopes, types, and write permissions."],
    keywords: ["custom", "field", "fields"],
  },
  {
    platform: "HubSpot",
    capability: "Webhooks",
    support: "partial",
    summary:
      "Demo catalog entry indicating that webhook support depends on the event and account configuration.",
    evidence: [
      "Demo catalog only; no live platform documentation was queried.",
    ],
    limitations: ["Verify subscriptions, scopes, and current event coverage."],
    keywords: ["webhook", "webhooks", "event", "events"],
  },
] as const;

const normalize = (value: string) => value.trim().toLocaleLowerCase();

const toCapabilityRecord = ({
  capability,
  support,
  summary,
  evidence,
  limitations,
}: DemoCatalogEntry): CapabilityRecord => ({
  capability,
  support,
  summary,
  evidence,
  limitations,
});

export const demoCapabilityResearchService: CapabilityResearchService = {
  searchCapabilities: async ({ platform, query }) => {
    const normalizedPlatform = normalize(platform);
    const queryTokens = normalize(query).split(/\s+/u);

    return DEMO_CAPABILITY_CATALOG.filter(
      (entry) =>
        normalize(entry.platform) === normalizedPlatform &&
        queryTokens.some((token) =>
          [entry.capability, ...entry.keywords].some((value) =>
            normalize(value).includes(token),
          ),
        ),
    ).map(toCapabilityRecord);
  },
  lookupCapability: async ({ platform, capability }) => {
    const entry = DEMO_CAPABILITY_CATALOG.find(
      (candidate) =>
        normalize(candidate.platform) === normalize(platform) &&
        normalize(candidate.capability) === normalize(capability),
    );

    return entry === undefined ? undefined : toCapabilityRecord(entry);
  },
};
