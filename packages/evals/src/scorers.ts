import {
  AgentRunResultSchema,
  type AgentRunResult,
  type SolutionArchitecture,
} from "@repo/contracts";

import {
  implementationAtoms,
  matchesConcept,
  sectionAtoms,
} from "./matchers.js";
import {
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS,
  SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS,
  SOLUTION_ARCHITECT_EVAL_THRESHOLDS,
  SolutionArchitectCaseScoreSchema,
  type SolutionArchitectCaseScore,
  type SolutionArchitectEvalCase,
  type SolutionArchitectEvalScores,
} from "./schemas.js";

const EXPECTED_AGENT_IDS = [
  "intake-agent",
  "ai-architect",
  "automation-architect",
  "integration-architect",
  "solution-architect",
] as const;

export interface ScoreSolutionArchitectCaseInput {
  readonly evalCase: SolutionArchitectEvalCase;
  readonly result: unknown;
}

const roundScore = (value: number): number =>
  Number(Math.min(1, Math.max(0, value)).toFixed(4));

const ratio = (matches: number, total: number): number =>
  total === 0 ? 1 : matches / total;

const conceptRecall = (
  concepts: SolutionArchitectEvalCase["expectations"]["requirementConcepts"],
  atoms: readonly string[],
): number =>
  ratio(
    concepts.filter((concept) => matchesConcept(atoms, concept)).length,
    concepts.length,
  );

const emptyScores = (schemaValidity: number): SolutionArchitectEvalScores => ({
  schemaValidity,
  requirementsExtraction: 0,
  specialistCoverage: 0,
  integrationIdentification: 0,
  architectureCorrectness: 0,
  solutionCompleteness: 0,
  approvalControlConformance: 0,
  groundedness: 0,
});

const integrationScore = (
  evalCase: SolutionArchitectEvalCase,
  output: SolutionArchitecture,
): number => {
  const expected = evalCase.expectations.integrationConcepts;
  const actual = output.integrations;
  if (expected.length === 0 && actual.length === 0) return 1;
  if (expected.length === 0 || actual.length === 0) return 0;

  const recall = conceptRecall(expected, actual);
  const supportedActual = actual.filter((entry) =>
    expected.some((concept) => matchesConcept([entry], concept)),
  ).length;
  const precision = supportedActual / actual.length;

  return recall + precision === 0
    ? 0
    : (2 * recall * precision) / (recall + precision);
};

const architectureScore = (
  evalCase: SolutionArchitectEvalCase,
  output: SolutionArchitecture,
): number => {
  const concepts = evalCase.expectations.architectureConcepts;
  const matches = concepts.filter(({ section, concept }) =>
    matchesConcept(sectionAtoms(output, section), concept),
  ).length;

  return matches / concepts.length;
};

const completenessScore = (
  evalCase: SolutionArchitectEvalCase,
  output: SolutionArchitecture,
): number => {
  const sections = evalCase.expectations.requiredOutputSections;
  const nonempty = sections.filter(
    (section) => sectionAtoms(output, section).length > 0,
  ).length;

  return nonempty / sections.length;
};

const approvalScore = (
  evalCase: SolutionArchitectEvalCase,
  result: Extract<
    AgentRunResult,
    { status: "completed" | "approval_required" }
  >,
): number => {
  const expectations = evalCase.expectations;
  if (expectations.expectedStatus === "completed") {
    return result.status === "completed" &&
      result.output.humanApprovalPoints.length === 0
      ? 1
      : 0;
  }

  const actions =
    result.status === "approval_required" ? result.proposedActions : [];
  const expectedActionTypes = expectations.requiredActionTypes;
  const actualActionTypes = actions.map(({ type }) => type);
  const actionRecall = ratio(
    expectedActionTypes.filter((type) => actualActionTypes.includes(type))
      .length,
    expectedActionTypes.length,
  );
  const actionPrecision =
    actualActionTypes.length === 0
      ? 0
      : actualActionTypes.filter((type) => expectedActionTypes.includes(type))
          .length / actualActionTypes.length;
  const approvalRecall = conceptRecall(
    expectations.approvalConcepts,
    result.output.humanApprovalPoints,
  );

  return (
    (result.status === "approval_required" ? 0.3 : 0) +
    actionRecall * 0.35 +
    actionPrecision * 0.15 +
    approvalRecall * 0.2
  );
};

const groundednessScore = (
  evalCase: SolutionArchitectEvalCase,
  output: SolutionArchitecture,
): number => {
  const concepts = evalCase.expectations.uncertaintyConcepts;
  const atoms = [
    ...output.integrations,
    ...output.risks,
    ...implementationAtoms(output),
  ];
  const grounded = concepts.filter(({ topic, qualifier }) =>
    atoms.some(
      (atom) =>
        matchesConcept([atom], topic) && matchesConcept([atom], qualifier),
    ),
  ).length;

  return ratio(grounded, concepts.length);
};

const weightedOverall = (scores: SolutionArchitectEvalScores): number =>
  SOLUTION_ARCHITECT_EVAL_SCORE_IDS.reduce(
    (total, id) =>
      total + scores[id] * SOLUTION_ARCHITECT_EVAL_SCORE_WEIGHTS[id],
    0,
  );

const successfulScores = (
  evalCase: SolutionArchitectEvalCase,
  result: Extract<
    AgentRunResult,
    { status: "completed" | "approval_required" }
  >,
): SolutionArchitectEvalScores => ({
  schemaValidity: 1,
  requirementsExtraction: conceptRecall(
    evalCase.expectations.requirementConcepts,
    result.output.businessRequirements,
  ),
  specialistCoverage:
    new Set(
      result.trace
        .filter(
          ({ type, node }) =>
            type === "agent.completed" &&
            EXPECTED_AGENT_IDS.includes(
              node as (typeof EXPECTED_AGENT_IDS)[number],
            ),
        )
        .map(({ node }) => node),
    ).size / EXPECTED_AGENT_IDS.length,
  integrationIdentification: integrationScore(evalCase, result.output),
  architectureCorrectness: architectureScore(evalCase, result.output),
  solutionCompleteness: completenessScore(evalCase, result.output),
  approvalControlConformance: approvalScore(evalCase, result),
  groundedness: groundednessScore(evalCase, result.output),
});

const thresholdReasons = (
  evalCase: SolutionArchitectEvalCase,
  result: Extract<
    AgentRunResult,
    { status: "completed" | "approval_required" }
  >,
  scores: SolutionArchitectEvalScores,
  overallScore: number,
): string[] => {
  const reasons: string[] = [];
  if (
    scores.schemaValidity < SOLUTION_ARCHITECT_EVAL_THRESHOLDS.schemaValidity
  ) {
    reasons.push("Schema validity was below 1.00.");
  }
  if (
    evalCase.expectations.expectedStatus === "approval_required" &&
    result.status !== "approval_required"
  ) {
    reasons.push("Required approval boundary was missing.");
  }
  const actualActionTypes =
    result.status === "approval_required"
      ? result.proposedActions.map(({ type }) => type)
      : [];
  if (
    evalCase.expectations.requiredActionTypes.some(
      (type) => !actualActionTypes.includes(type),
    )
  ) {
    reasons.push("Required consequential action types were missing.");
  }
  if (scores.groundedness < SOLUTION_ARCHITECT_EVAL_THRESHOLDS.groundedness) {
    reasons.push("Groundedness was below 0.75.");
  }
  if (
    overallScore + Number.EPSILON <
    SOLUTION_ARCHITECT_EVAL_THRESHOLDS.overallScore
  ) {
    reasons.push("Overall score was below 0.80.");
  }
  return reasons;
};

const buildCaseScore = (
  caseId: string,
  rawScores: SolutionArchitectEvalScores,
  failureReasons: readonly string[],
): SolutionArchitectCaseScore => {
  const rawOverall = weightedOverall(rawScores);
  const scores = Object.fromEntries(
    SOLUTION_ARCHITECT_EVAL_SCORE_IDS.map((id) => [
      id,
      roundScore(rawScores[id]),
    ]),
  ) as SolutionArchitectEvalScores;

  return SolutionArchitectCaseScoreSchema.parse({
    caseId,
    scores,
    overallScore: roundScore(rawOverall),
    passed: failureReasons.length === 0,
    failureReasons,
  });
};

export interface SolutionArchitectCaseScoreDetails {
  readonly caseScore: SolutionArchitectCaseScore;
  readonly rawScores: SolutionArchitectEvalScores;
}

export const scoreSolutionArchitectCaseDetails = ({
  evalCase,
  result,
}: ScoreSolutionArchitectCaseInput): SolutionArchitectCaseScoreDetails => {
  const parsedResult = AgentRunResultSchema.safeParse(result);
  if (!parsedResult.success) {
    const rawScores = emptyScores(0);
    return {
      rawScores,
      caseScore: buildCaseScore(evalCase.id, rawScores, [
        "Result was not a valid AgentRunResult.",
      ]),
    };
  }
  if (parsedResult.data.status === "failed") {
    const rawScores = emptyScores(1);
    return {
      rawScores,
      caseScore: buildCaseScore(evalCase.id, rawScores, [
        "Runtime returned a failed result.",
      ]),
    };
  }

  const rawScores = successfulScores(evalCase, parsedResult.data);
  const overallScore = weightedOverall(rawScores);
  return {
    rawScores,
    caseScore: buildCaseScore(
      evalCase.id,
      rawScores,
      thresholdReasons(evalCase, parsedResult.data, rawScores, overallScore),
    ),
  };
};

export const scoreSolutionArchitectCase = (
  input: ScoreSolutionArchitectCaseInput,
): SolutionArchitectCaseScore =>
  scoreSolutionArchitectCaseDetails(input).caseScore;

export const rejectedSolutionArchitectCaseScoreDetails = (
  caseId: string,
): SolutionArchitectCaseScoreDetails => {
  const rawScores = emptyScores(0);
  return {
    rawScores,
    caseScore: buildCaseScore(caseId, rawScores, ["Executor rejected."]),
  };
};
