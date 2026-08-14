import type { SolutionArchitecture } from "@repo/contracts";

import type { SolutionArchitectEvalCase } from "./schemas.js";

type Concept =
  SolutionArchitectEvalCase["expectations"]["requirementConcepts"][number];
type OutputSection =
  SolutionArchitectEvalCase["expectations"]["requiredOutputSections"][number];

export const normalizeForMatching = (value: string): string =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

const containsCompleteTokenSequence = (
  atomicItem: string,
  candidate: string,
): boolean => {
  const normalizedItem = normalizeForMatching(atomicItem);
  const normalizedCandidate = normalizeForMatching(candidate);
  if (normalizedItem.length === 0 || normalizedCandidate.length === 0)
    return false;

  return ` ${normalizedItem} `.includes(` ${normalizedCandidate} `);
};

export const matchesConcept = (
  atomicItems: readonly string[],
  concept: Concept,
): boolean =>
  atomicItems.some((item) =>
    concept.anyOf.some((candidate) =>
      containsCompleteTokenSequence(item, candidate),
    ),
  );

export const implementationAtoms = (output: SolutionArchitecture): string[] =>
  output.implementationPlan.flatMap(({ phase, deliverables }) => [
    phase,
    ...deliverables,
  ]);

export const sectionAtoms = (
  output: SolutionArchitecture,
  section: OutputSection,
): string[] => {
  switch (section) {
    case "businessRequirements":
      return output.businessRequirements;
    case "architecture.backend":
      return output.architecture.backend ?? [];
    case "architecture.data":
      return output.architecture.data ?? [];
    case "agents":
      return output.agents.map(
        ({ name, responsibility }) => `${name} ${responsibility}`,
      );
    case "automations":
      return output.automations;
    case "integrations":
      return output.integrations;
    case "humanApprovalPoints":
      return output.humanApprovalPoints;
    case "risks":
      return output.risks;
    case "implementationPlan":
      return implementationAtoms(output);
  }
};
