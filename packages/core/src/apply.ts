import { buildPlan } from "./plan.js";
import { configurationSchema } from "./schemas.js";
import { createOperationScript } from "./scripts.js";
import type { ApplyOptions, ApplyResult, OperationId } from "./types.js";
import { createWindowsAdapter, inspectSystem } from "./windows.js";

function failed(
  executed: readonly OperationId[],
  code: "execution" | "inspection" | "preflight" | "validation",
  message: string,
  operation?: Parameters<typeof createOperationScript>[0],
): ApplyResult {
  const error = operation === undefined ? { code, message } : { code, message, operation };

  return {
    error,
    executed,
    status: "failed",
  };
}

/** Aplica as operações habilitadas em ordem determinística e interrompe na primeira falha. */
export async function applyConfiguration(
  input: unknown,
  options: ApplyOptions = {},
): Promise<ApplyResult> {
  const parsedConfiguration = configurationSchema.safeParse(input);
  if (!parsedConfiguration.success) {
    return failed([], "validation", "A configuração informada é inválida.");
  }

  const adapter = options.adapter ?? createWindowsAdapter();
  const inspected = await inspectSystem(adapter);
  if (inspected.status === "failed") {
    return failed([], inspected.error.code, inspected.error.message);
  }

  const planResult = buildPlan(parsedConfiguration.data, inspected.system);
  if (planResult.status === "failed") {
    return failed([], planResult.error.code, planResult.error.message);
  }

  const executed: OperationId[] = [];
  for (const step of planResult.plan.steps) {
    try {
      const outcome = await adapter.runPowerShell(
        createOperationScript(step.id, parsedConfiguration.data),
      );
      if (outcome.exitCode !== 0) {
        return failed(executed, "execution", "A operação administrativa falhou.", step.id);
      }
    } catch {
      return failed(executed, "execution", "A operação administrativa falhou.", step.id);
    }
    executed.push(step.id);
  }

  const restartRequired = executed.some(
    (operation) => operation === "rename-computer" || operation === "change-membership",
  );

  return { executed, restartRequired, status: "completed" };
}
