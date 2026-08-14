export type CapabilitySupport =
  | "supported"
  | "partial"
  | "unsupported"
  | "unknown";

export interface CapabilityRecord {
  readonly capability: string;
  readonly support: CapabilitySupport;
  readonly summary: string;
  readonly evidence: readonly string[];
  readonly limitations: readonly string[];
}

export interface CapabilityResearchService {
  readonly searchCapabilities: (input: {
    readonly platform: string;
    readonly query: string;
  }) => Promise<readonly CapabilityRecord[]>;
  readonly lookupCapability: (input: {
    readonly platform: string;
    readonly capability: string;
  }) => Promise<CapabilityRecord | undefined>;
}

export interface SolutionArchitectToolDependencies {
  readonly capabilityResearch: CapabilityResearchService;
}
