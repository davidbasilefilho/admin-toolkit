import { configurationSchema, systemInspectionSchema } from "./schemas.js";
import type { OperationPlan, OperationStep, PlanResult, ToolkitError } from "./types.js";

const operationSteps: Record<OperationStep["id"], OperationStep> = {
  "change-membership": {
    id: "change-membership",
    label: "Alterar associação de domínio ou grupo de trabalho",
  },
  "create-standard-user": { id: "create-standard-user", label: "Criar usuário local padrão" },
  "rename-computer": { id: "rename-computer", label: "Renomear computador" },
  "set-local-password": { id: "set-local-password", label: "Alterar senha de usuário local" },
};

function failed(error: ToolkitError): PlanResult {
  return { error, status: "failed" };
}

function hasDifferentName(left: string, right: string): boolean {
  return left.localeCompare(right, undefined, { sensitivity: "accent" }) !== 0;
}

function supportsDomainOperations(edition: string): boolean {
  return /^(?:Enterprise|Education|Professional)/i.test(edition);
}

/** Valida a configuração e monta a ordem determinística das operações habilitadas. */
export function buildPlan(configuration: unknown, inspectedSystem: unknown): PlanResult {
  const parsedConfiguration = configurationSchema.safeParse(configuration);
  if (!parsedConfiguration.success) {
    return failed({ code: "validation", message: "A configuração informada é inválida." });
  }

  const parsedSystem = systemInspectionSchema.safeParse(inspectedSystem);
  if (!parsedSystem.success) {
    return failed({ code: "inspection", message: "A inspeção do sistema é inválida." });
  }

  const config = parsedConfiguration.data;
  const system = parsedSystem.data;
  if (!system.elevated) {
    return failed({
      code: "preflight",
      message: "Execute o aplicativo com privilégios de administrador.",
    });
  }

  if (!system.nativePowerShell) {
    return failed({ code: "preflight", message: "O PowerShell nativo do Windows é obrigatório." });
  }

  if (config.membership.enabled && !supportsDomainOperations(system.windowsEdition)) {
    return failed({
      code: "preflight",
      message: "Esta edição do Windows não oferece suporte à associação a domínio.",
    });
  }

  const changingDomain =
    config.membership.enabled &&
    config.membership.target.kind === "domain" &&
    system.membership.kind === "domain" &&
    hasDifferentName(config.membership.target.name, system.membership.name);
  const renamingDomainComputer =
    config.hostname.enabled &&
    hasDifferentName(config.hostname.name ?? "", system.hostname) &&
    system.membership.kind === "domain";

  if (
    (changingDomain || renamingDomainComputer) &&
    config.membership.currentDomainCredential === undefined
  ) {
    return failed({
      code: "validation",
      message: "Informe a credencial do domínio atual para concluir a operação.",
    });
  }

  const steps: OperationStep[] = [];
  if (config.hostname.enabled && hasDifferentName(config.hostname.name ?? "", system.hostname)) {
    steps.push(operationSteps["rename-computer"]);
  }
  const membershipAlreadyMatches =
    config.membership.target.kind === system.membership.kind &&
    !hasDifferentName(config.membership.target.name, system.membership.name);
  if (config.membership.enabled && !membershipAlreadyMatches) {
    steps.push(operationSteps["change-membership"]);
  }
  if (config.localPassword.enabled) {
    steps.push(operationSteps["set-local-password"]);
  }
  if (config.standardUser.enabled) {
    steps.push(operationSteps["create-standard-user"]);
  }

  const plan: OperationPlan = { steps };
  return { plan, status: "ready" };
}
