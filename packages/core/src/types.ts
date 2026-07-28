import type { SystemInspection } from "./schemas.js";

export type OperationId =
  | "create-standard-user"
  | "set-local-password"
  | "rename-computer"
  | "change-membership";

export type ErrorCode = "execution" | "inspection" | "preflight" | "validation";

export interface ToolkitError {
  readonly code: ErrorCode;
  readonly message: string;
  readonly operation?: OperationId;
}

export interface OperationStep {
  readonly id: OperationId;
  readonly label: string;
}

export interface OperationPlan {
  readonly steps: readonly OperationStep[];
}

export type PlanResult =
  | { readonly error: ToolkitError; readonly status: "failed" }
  | { readonly plan: OperationPlan; readonly status: "ready" };

export type InspectionResult =
  | { readonly error: ToolkitError; readonly status: "failed" }
  | { readonly status: "success"; readonly system: SystemInspection };

export type ApplyResult =
  | {
      readonly executed: readonly OperationId[];
      readonly restartRequired: boolean;
      readonly status: "completed";
    }
  | {
      readonly error: ToolkitError;
      readonly executed: readonly OperationId[];
      readonly status: "failed";
    };

export interface CommandRequest {
  readonly args: readonly string[];
  readonly executable: string;
  readonly stdin: string;
}

export interface CommandOutcome {
  readonly exitCode: number;
  readonly stderr: string;
  readonly stdout: string;
}

export interface CommandRuntime {
  /** Executa um processo sem registrar o comando ou a entrada padrão. */
  execute(request: CommandRequest): Promise<CommandOutcome>;
}

export interface SystemAdapter {
  /** Inspeciona o sistema Windows antes de aplicar alterações. */
  inspect(): Promise<InspectionResult>;

  /** Executa um script PowerShell recebido exclusivamente pela entrada padrão. */
  runPowerShell(script: string): Promise<CommandOutcome>;
}

export interface ApplyOptions {
  readonly adapter?: SystemAdapter;
}
