import { z } from "zod";

import { ProposedActionTypeSchema } from "@repo/contracts";

const boundedText = (maximum: number) => z.string().trim().min(1).max(maximum);

const ShortTextSchema = boundedText(100);
const CapabilityTextSchema = boundedText(200);
const DetailTextSchema = boundedText(1_000);

export const CapabilityRecordSchema = z
  .object({
    capability: CapabilityTextSchema,
    support: z.enum(["supported", "partial", "unsupported", "unknown"]),
    summary: DetailTextSchema,
    evidence: z.array(DetailTextSchema).max(20),
    limitations: z.array(DetailTextSchema).max(20),
  })
  .strict();

const CapabilityUnavailableShape = {
  status: z.literal("unavailable"),
  executionClass: z.literal("research"),
  code: z.literal("CAPABILITY_SOURCE_UNAVAILABLE"),
  message: z.literal("Capability research is unavailable."),
  requiresVerification: z.literal(true),
} as const;

export const SearchCrmCapabilitiesInputSchema = z
  .object({
    crm: ShortTextSchema,
    query: CapabilityTextSchema,
  })
  .strict();

const SearchCrmCapabilitiesSuccessSchema = z
  .object({
    status: z.literal("success"),
    executionClass: z.literal("research"),
    crm: ShortTextSchema,
    matches: z.array(CapabilityRecordSchema).max(10),
    requiresVerification: z.boolean(),
  })
  .strict();

const SearchCrmCapabilitiesUnavailableSchema = z
  .object({
    ...CapabilityUnavailableShape,
    crm: ShortTextSchema,
  })
  .strict();

export const SearchCrmCapabilitiesOutputSchema = z.discriminatedUnion(
  "status",
  [SearchCrmCapabilitiesSuccessSchema, SearchCrmCapabilitiesUnavailableSchema],
);

export const LookupPlatformCapabilityInputSchema = z
  .object({
    platform: ShortTextSchema,
    capability: CapabilityTextSchema,
  })
  .strict();

const LookupPlatformCapabilitySuccessSchema = z
  .object({
    status: z.literal("success"),
    executionClass: z.literal("research"),
    platform: ShortTextSchema,
    result: CapabilityRecordSchema,
    requiresVerification: z.boolean(),
  })
  .strict();

const LookupPlatformCapabilityUnavailableSchema = z
  .object({
    ...CapabilityUnavailableShape,
    platform: ShortTextSchema,
  })
  .strict();

export const LookupPlatformCapabilityOutputSchema = z.discriminatedUnion(
  "status",
  [
    LookupPlatformCapabilitySuccessSchema,
    LookupPlatformCapabilityUnavailableSchema,
  ],
);

const AutonomousActionSchema = z
  .object({
    class: z.literal("autonomous"),
    type: z.enum(["research", "analyze", "draft"]),
    description: DetailTextSchema,
  })
  .strict();

const ConsequentialActionSchema = z
  .object({
    class: z.literal("consequential"),
    type: ProposedActionTypeSchema,
    description: DetailTextSchema,
  })
  .strict();

export const CandidateActionSchema = z.discriminatedUnion("class", [
  AutonomousActionSchema,
  ConsequentialActionSchema,
]);

const ClassifiedAutonomousActionSchema = AutonomousActionSchema.omit({
  class: true,
});
const ClassifiedConsequentialActionSchema = ConsequentialActionSchema.omit({
  class: true,
});

export const InspectIntegrationRequirementsInputSchema = z
  .object({
    sourceSystem: ShortTextSchema,
    targetSystem: ShortTextSchema,
    dataObjects: z.array(ShortTextSchema).min(1).max(20),
    interaction: z.enum([
      "read_only",
      "event_driven",
      "write",
      "bidirectional",
    ]),
    candidateActions: z.array(CandidateActionSchema).max(20),
  })
  .strict();

export const RequirementCategorySchema = z.enum([
  "authentication",
  "authorization",
  "data_mapping",
  "event_delivery",
  "idempotency",
  "rate_limits",
  "auditability",
  "compliance",
]);

const IntegrationRequirementSchema = z
  .object({
    category: RequirementCategorySchema,
    description: DetailTextSchema,
  })
  .strict();

export const InspectIntegrationRequirementsOutputSchema = z
  .object({
    executionClass: z.literal("analysis"),
    requirements: z.array(IntegrationRequirementSchema).max(8),
    autonomousActions: z.array(ClassifiedAutonomousActionSchema).max(20),
    approvalCandidates: z.array(ClassifiedConsequentialActionSchema).max(20),
    unknowns: z.array(DetailTextSchema).max(20),
  })
  .strict();

export const EstimateAutomationComplexityInputSchema = z
  .object({
    trigger: boundedText(300),
    steps: z.array(CandidateActionSchema).min(1).max(30),
    integrationCount: z.number().int().min(0).max(20),
  })
  .strict();

const ComplexityFactorSchema = z
  .object({
    factor: ShortTextSchema,
    points: z.number().int().min(0).max(3),
    rationale: DetailTextSchema,
  })
  .strict();

export const EstimateAutomationComplexityOutputSchema = z
  .object({
    executionClass: z.literal("analysis"),
    score: z.number().int().min(1).max(10),
    level: z.enum(["low", "medium", "high"]),
    factors: z.array(ComplexityFactorSchema).min(3).max(5),
    autonomousSteps: z.array(ClassifiedAutonomousActionSchema).max(30),
    approvalCandidates: z.array(ClassifiedConsequentialActionSchema).max(30),
  })
  .strict()
  .superRefine(({ score, level, factors }, context) => {
    const factorTotal = factors.reduce(
      (total, factor) => total + factor.points,
      0,
    );
    if (score !== factorTotal) {
      context.addIssue({
        code: "custom",
        path: ["score"],
        message: "Score must equal the sum of factor points.",
      });
    }

    const expectedLevel = score <= 3 ? "low" : score <= 6 ? "medium" : "high";
    if (level !== expectedLevel) {
      context.addIssue({
        code: "custom",
        path: ["level"],
        message: "Level must match the score band.",
      });
    }
  });

export const CapabilityRecordsSchema = z.array(CapabilityRecordSchema);

export type CandidateAction = z.infer<typeof CandidateActionSchema>;
export type InspectIntegrationRequirementsInput = z.infer<
  typeof InspectIntegrationRequirementsInputSchema
>;
export type EstimateAutomationComplexityInput = z.infer<
  typeof EstimateAutomationComplexityInputSchema
>;
