import type { SolutionArchitectAgentId } from "./constants.js";

export type MastraRuntimeErrorCode =
  | "INVALID_INPUT"
  | "AGENT_EXECUTION_FAILED"
  | "INVALID_AGENT_OUTPUT"
  | "WORKFLOW_EXECUTION_FAILED"
  | "UNEXPECTED_WORKFLOW_STATUS";

const ERROR_MESSAGES = {
  INVALID_INPUT: "Solution architect input is invalid.",
  AGENT_EXECUTION_FAILED: "An agent could not complete its step.",
  INVALID_AGENT_OUTPUT: "An agent returned invalid structured output.",
  WORKFLOW_EXECUTION_FAILED: "The solution architect workflow failed.",
  UNEXPECTED_WORKFLOW_STATUS:
    "The solution architect workflow did not complete.",
} as const satisfies Record<MastraRuntimeErrorCode, string>;

export interface MastraRuntimeErrorContext {
  readonly agentId?: SolutionArchitectAgentId;
  readonly workflowId?: string;
  readonly runId?: string;
}

export interface SerializedMastraRuntimeError {
  readonly name: "MastraRuntimeError";
  readonly code: MastraRuntimeErrorCode;
  readonly message: string;
  readonly agentId?: SolutionArchitectAgentId;
  readonly workflowId?: string;
  readonly runId?: string;
}

export class MastraRuntimeError extends Error {
  readonly code: MastraRuntimeErrorCode;
  readonly agentId?: SolutionArchitectAgentId;
  readonly workflowId?: string;
  readonly runId?: string;

  constructor(
    code: MastraRuntimeErrorCode,
    context: MastraRuntimeErrorContext = {},
  ) {
    super(ERROR_MESSAGES[code]);
    this.name = "MastraRuntimeError";
    this.code = code;
    this.agentId = context.agentId;
    this.workflowId = context.workflowId;
    this.runId = context.runId;
  }

  toJSON(): SerializedMastraRuntimeError {
    return {
      name: "MastraRuntimeError",
      code: this.code,
      message: this.message,
      ...(this.agentId === undefined ? {} : { agentId: this.agentId }),
      ...(this.workflowId === undefined ? {} : { workflowId: this.workflowId }),
      ...(this.runId === undefined ? {} : { runId: this.runId }),
    };
  }
}

export const isMastraRuntimeError = (
  error: unknown,
): error is MastraRuntimeError => error instanceof MastraRuntimeError;
