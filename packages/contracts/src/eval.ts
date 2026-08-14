import { z } from "zod";

const NonEmptyTextSchema = z.string().trim().min(1);
const ScoreSchema = z.number().finite().min(0).max(1);

export const EvalFailureSchema = z
  .object({
    caseId: NonEmptyTextSchema,
    reason: NonEmptyTextSchema,
  })
  .strict();

export type EvalFailure = z.infer<typeof EvalFailureSchema>;

export const EvalSummarySchema = z
  .object({
    dataset: NonEmptyTextSchema,
    cases: z.number().int().nonnegative(),
    scores: z.record(NonEmptyTextSchema, ScoreSchema),
    overallScore: ScoreSchema,
    baselineScore: ScoreSchema.optional(),
    failures: z.array(EvalFailureSchema),
  })
  .strict()
  .superRefine((summary, context) => {
    if (summary.failures.length > summary.cases) {
      context.addIssue({
        code: "custom",
        message: "failures cannot exceed the number of cases",
        path: ["failures"],
      });
    }
  });

export type EvalSummary = z.infer<typeof EvalSummarySchema>;
