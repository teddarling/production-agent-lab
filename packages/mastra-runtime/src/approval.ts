import { createHash } from "node:crypto";

import { z } from "zod";

import {
  ProposedActionSchema,
  SolutionArchitectureSchema,
  type ProposedAction,
  type SolutionArchitecture,
} from "@repo/contracts";

export const ProposedActionDraftSchema = ProposedActionSchema.omit({
  id: true,
});

export const ArchitectureDecisionSchema = z
  .object({
    output: SolutionArchitectureSchema,
    proposedActions: z.array(ProposedActionDraftSchema),
  })
  .strict();

type ProposedActionDraft = z.infer<typeof ProposedActionDraftSchema>;
type ArchitectureDecision = z.infer<typeof ArchitectureDecisionSchema>;

interface NormalizedArchitectureDecision {
  readonly output: SolutionArchitecture;
  readonly proposedActions: readonly ProposedAction[];
}

const normalizeText = (value: string): string =>
  value.normalize("NFKC").replace(/\s+/gu, " ").trim();

const canonicalText = (value: string): string =>
  normalizeText(value).toLowerCase();

const canonicalActionKey = (action: ProposedActionDraft): string =>
  JSON.stringify({
    type: action.type,
    description: canonicalText(action.description),
    ...(action.integration === undefined
      ? {}
      : { integration: canonicalText(action.integration) }),
  });

const displayKey = (action: ProposedActionDraft): string =>
  JSON.stringify([
    action.description,
    action.integration === undefined ? "" : action.integration,
  ]);

const normalizeDraft = (draft: ProposedActionDraft): ProposedActionDraft => ({
  type: draft.type,
  description: normalizeText(draft.description),
  ...(draft.integration === undefined
    ? {}
    : { integration: normalizeText(draft.integration) }),
});

const chooseDisplayDraft = (
  current: ProposedActionDraft | undefined,
  candidate: ProposedActionDraft,
): ProposedActionDraft =>
  current === undefined || displayKey(candidate) < displayKey(current)
    ? candidate
    : current;

const actionId = (action: ProposedActionDraft): string =>
  `action_${createHash("sha256")
    .update(canonicalActionKey(action), "utf8")
    .digest("hex")}`;

const compareCanonicalKeys = (left: string, right: string): number =>
  left < right ? -1 : left > right ? 1 : 0;

export const normalizeArchitectureDecision = (
  decision: ArchitectureDecision,
): NormalizedArchitectureDecision => {
  const parsed = ArchitectureDecisionSchema.parse(decision);
  const normalizedApprovalPoints =
    parsed.output.humanApprovalPoints.map(normalizeText);
  const draftsByKey = new Map<string, ProposedActionDraft>();

  for (const source of parsed.proposedActions) {
    const draft = normalizeDraft(source);
    const key = canonicalActionKey(draft);
    draftsByKey.set(key, chooseDisplayDraft(draftsByKey.get(key), draft));
  }

  const explicitEffectDescriptions = new Set(
    [...draftsByKey.values()].map(({ description }) =>
      canonicalText(description),
    ),
  );
  for (const approvalPoint of normalizedApprovalPoints) {
    if (explicitEffectDescriptions.has(canonicalText(approvalPoint))) continue;

    const draft: ProposedActionDraft = {
      type: "other_external_side_effect",
      description: approvalPoint,
    };
    const key = canonicalActionKey(draft);
    draftsByKey.set(key, chooseDisplayDraft(draftsByKey.get(key), draft));
  }

  const orderedDrafts = [...draftsByKey.entries()]
    .sort(([left], [right]) => compareCanonicalKeys(left, right))
    .map(([, draft]) => draft);
  const approvalDisplays = new Map<string, string>();
  for (const point of [
    ...normalizedApprovalPoints,
    ...orderedDrafts.map(({ description }) => description),
  ]) {
    const key = canonicalText(point);
    const current = approvalDisplays.get(key);
    if (current === undefined || point < current)
      approvalDisplays.set(key, point);
  }

  const humanApprovalPoints = [...approvalDisplays.entries()]
    .sort(([left], [right]) => compareCanonicalKeys(left, right))
    .map(([, point]) => point);
  const proposedActions = orderedDrafts.map((draft) => ({
    id: actionId(draft),
    ...draft,
  }));

  return {
    output: {
      ...parsed.output,
      humanApprovalPoints,
    },
    proposedActions,
  };
};
