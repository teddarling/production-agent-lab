/**
 * The static workflow topology and the pure derivation of per-node state from
 * a trace.
 *
 * No React, no IO: the graph is a *view* over `TraceEvent[]`, never a parallel
 * contract shape.
 */
import type { TraceEvent } from "@repo/contracts";

export type WorkflowNodeId =
  | "intake"
  | "ai-architect"
  | "automation-architect"
  | "integration-architect"
  | "synthesis"
  | "approval";

export interface WorkflowNode {
  readonly id: WorkflowNodeId;
  readonly name: string;
  readonly description: string;
}

export interface WorkflowStage {
  readonly id: string;
  readonly parallel: boolean;
  readonly nodes: ReadonlyArray<WorkflowNode>;
}

export const workflowStages: ReadonlyArray<WorkflowStage> = [
  {
    id: "stage-intake",
    parallel: false,
    nodes: [
      {
        id: "intake",
        name: "Intake",
        description: "Normalizes the client brief into structured requirements.",
      },
    ],
  },
  {
    id: "stage-architects",
    parallel: true,
    nodes: [
      {
        id: "ai-architect",
        name: "AI Architect",
        description: "Designs the agent and model workflow.",
      },
      {
        id: "automation-architect",
        name: "Automation Architect",
        description: "Designs the business process automations.",
      },
      {
        id: "integration-architect",
        name: "Integration Architect",
        description: "Plans integrations with existing systems.",
      },
    ],
  },
  {
    id: "stage-synthesis",
    parallel: false,
    nodes: [
      {
        id: "synthesis",
        name: "Synthesis",
        description: "Merges the three plans into one architecture.",
      },
    ],
  },
  {
    id: "stage-approval",
    parallel: false,
    nodes: [
      {
        id: "approval",
        name: "Approval Gate",
        description: "Human sign-off before the plan is delivered.",
      },
    ],
  },
];

const workflowNodeIds: ReadonlyArray<WorkflowNodeId> = workflowStages.flatMap(
  (stage) => stage.nodes.map((node) => node.id),
);

export type WorkflowNodeStatus =
  | "waiting"
  | "running"
  | "completed"
  | "failed"
  | "approval";

export interface WorkflowNodeState {
  readonly status: WorkflowNodeStatus;
  readonly durationMs?: number;
  readonly fallbackCount: number;
}

type NodeStates = Record<WorkflowNodeId, WorkflowNodeState>;

const isWorkflowNodeId = (node: string | undefined): node is WorkflowNodeId =>
  node !== undefined &&
  workflowNodeIds.includes(node as WorkflowNodeId);

/**
 * The live Mastra runner names two nodes differently from the topology; every
 * other id matches. Unknown ids stay unmapped and are ignored.
 */
const nodeAliases: Readonly<Record<string, WorkflowNodeId>> = {
  "intake-agent": "intake",
  "solution-architect": "synthesis",
};

const resolveNodeId = (node: string | undefined): WorkflowNodeId | undefined => {
  if (isWorkflowNodeId(node)) {
    return node;
  }

  return node === undefined ? undefined : nodeAliases[node];
};

const initialStates = (): NodeStates =>
  Object.fromEntries(
    workflowNodeIds.map((id) => [id, { status: "waiting", fallbackCount: 0 }]),
  ) as NodeStates;

/**
 * Folds a chronological trace into per-node state. Later events override
 * earlier ones; unknown or missing nodes are ignored. Always returns an entry
 * for every node id.
 */
export function deriveNodeStates(
  trace: ReadonlyArray<TraceEvent>,
): Readonly<NodeStates> {
  const states = initialStates();

  const patch = (
    id: WorkflowNodeId,
    next: Partial<WorkflowNodeState>,
  ): void => {
    states[id] = { ...states[id], ...next };
  };

  for (const event of trace) {
    const id = resolveNodeId(event.node);

    switch (event.type) {
      case "agent.started":
        if (id !== undefined) {
          patch(id, { status: "running" });
        }
        break;
      case "agent.completed":
        if (id !== undefined) {
          patch(id, { status: "completed", durationMs: event.durationMs });
        }
        break;
      case "approval.required":
        // The topology has exactly one gate, and the live runner tags this
        // event with the workflow id rather than the node.
        patch("approval", { status: "approval" });
        break;
      case "model.fallback":
        if (id !== undefined) {
          patch(id, { fallbackCount: states[id].fallbackCount + 1 });
        }
        break;
      case "run.completed":
        // The human approved: every pending gate clears.
        for (const nodeId of workflowNodeIds) {
          if (states[nodeId].status === "approval") {
            patch(nodeId, { status: "completed" });
          }
        }
        break;
      case "run.failed":
        if (id !== undefined) {
          patch(id, { status: "failed" });
        }
        break;
      // Ignored: none of these change a node's status. `model.error` in
      // particular may still be rescued by a fallback — only `run.failed` is
      // terminal.
      case "run.started":
      case "workflow.started":
      case "model.request":
      case "model.response":
      case "model.error":
      case "tool.started":
      case "tool.completed":
        break;
    }
  }

  return states;
}
