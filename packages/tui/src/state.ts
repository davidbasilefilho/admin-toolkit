import {
  buildPlan,
  defaultConfiguration,
  type OperationId,
  type SystemInspection,
  type ToolkitConfiguration,
} from "@admin-toolkit/core";

export type OperationKey = "hostname" | "localPassword" | "membership" | "standardUser";

export type EditableField =
  | "hostname.name"
  | "localPassword.password"
  | "localPassword.username"
  | "membership.currentDomainCredential.password"
  | "membership.currentDomainCredential.username"
  | "membership.destinationCredential.password"
  | "membership.destinationCredential.username"
  | "membership.target.name"
  | "standardUser.fullName"
  | "standardUser.password"
  | "standardUser.username";

export interface AppState {
  readonly configuration: ToolkitConfiguration;
  readonly selectedOperation: OperationKey;
  readonly system?: SystemInspection;
}

export type StateAction =
  | { readonly type: "select-operation"; readonly operation: OperationKey }
  | { readonly type: "set-field"; readonly field: EditableField; readonly value: string }
  | { readonly type: "set-system"; readonly system: SystemInspection }
  | { readonly type: "toggle-operation"; readonly operation: OperationKey };

const operationKeys: readonly OperationKey[] = [
  "hostname",
  "membership",
  "localPassword",
  "standardUser",
];

/** Cria uma configuração nova sem compartilhar objetos que podem conter segredos. */
export function createConfiguration(): ToolkitConfiguration {
  return {
    hostname: { ...defaultConfiguration.hostname },
    localPassword: { ...defaultConfiguration.localPassword },
    membership: {
      ...defaultConfiguration.membership,
      target: { ...defaultConfiguration.membership.target },
    },
    standardUser: { ...defaultConfiguration.standardUser },
  };
}

/** Cria o estado inicial da interface. */
export function createInitialState(): AppState {
  return { configuration: createConfiguration(), selectedOperation: "hostname" };
}

/** Remove credenciais e valores editados após uma tentativa de aplicação. */
export function clearSensitiveState(state: AppState): AppState {
  const clean = createInitialState();
  return state.system === undefined
    ? clean
    : { ...clean, selectedOperation: state.selectedOperation, system: state.system };
}

/** Retorna se a operação precisa da credencial do domínio atual, conforme a regra do core. */
export function requiresCurrentDomainCredential(
  configuration: ToolkitConfiguration,
  system: SystemInspection | undefined,
): boolean {
  if (system?.membership.kind !== "domain") {
    return false;
  }

  const movingToAnotherDomain =
    configuration.membership.enabled &&
    configuration.membership.target.kind === "domain" &&
    configuration.membership.target.name.localeCompare(system.membership.name, undefined, {
      sensitivity: "accent",
    }) !== 0;

  return movingToAnotherDomain || configuration.hostname.enabled;
}

/** Aplica uma transição pura de formulário e conserva as credenciais apenas no estado da sessão. */
export function reduceState(state: AppState, action: StateAction): AppState {
  switch (action.type) {
    case "select-operation":
      return { ...state, selectedOperation: action.operation };
    case "set-system":
      return { ...state, system: action.system };
    case "toggle-operation":
      return {
        ...state,
        configuration: toggleOperation(state.configuration, action.operation),
      };
    case "set-field":
      return {
        ...state,
        configuration: setField(state.configuration, action.field, action.value),
      };
  }
}

/** Move a seleção de operações com retorno circular. */
export function moveOperation(current: OperationKey, direction: -1 | 1): OperationKey {
  const index = operationKeys.indexOf(current);
  const nextIndex = (index + direction + operationKeys.length) % operationKeys.length;
  return operationKeys[nextIndex] ?? current;
}

/** Retorna as etapas de visualização na ordem de execução do core. */
export function previewSteps(
  state: AppState,
): readonly { readonly id: OperationId; readonly label: string }[] {
  if (state.system === undefined) {
    return [];
  }
  const result = buildPlan(state.configuration, state.system);
  return result.status === "ready" ? result.plan.steps : [];
}

function toggleOperation(
  configuration: ToolkitConfiguration,
  operation: OperationKey,
): ToolkitConfiguration {
  switch (operation) {
    case "hostname":
      return {
        ...configuration,
        hostname: { ...configuration.hostname, enabled: !configuration.hostname.enabled },
      };
    case "membership":
      return {
        ...configuration,
        membership: { ...configuration.membership, enabled: !configuration.membership.enabled },
      };
    case "localPassword":
      return {
        ...configuration,
        localPassword: {
          ...configuration.localPassword,
          enabled: !configuration.localPassword.enabled,
        },
      };
    case "standardUser":
      return {
        ...configuration,
        standardUser: {
          ...configuration.standardUser,
          enabled: !configuration.standardUser.enabled,
        },
      };
  }
}

function setField(
  configuration: ToolkitConfiguration,
  field: EditableField,
  value: string,
): ToolkitConfiguration {
  switch (field) {
    case "hostname.name":
      return { ...configuration, hostname: { ...configuration.hostname, name: value } };
    case "localPassword.password":
      return {
        ...configuration,
        localPassword: { ...configuration.localPassword, password: value },
      };
    case "localPassword.username":
      return {
        ...configuration,
        localPassword: { ...configuration.localPassword, username: value },
      };
    case "membership.currentDomainCredential.password":
      return withMembershipCredential(configuration, "currentDomainCredential", "password", value);
    case "membership.currentDomainCredential.username":
      return withMembershipCredential(configuration, "currentDomainCredential", "username", value);
    case "membership.destinationCredential.password":
      return withMembershipCredential(configuration, "destinationCredential", "password", value);
    case "membership.destinationCredential.username":
      return withMembershipCredential(configuration, "destinationCredential", "username", value);
    case "membership.target.name":
      return {
        ...configuration,
        membership: {
          ...configuration.membership,
          target: { ...configuration.membership.target, name: value },
        },
      };
    case "standardUser.fullName":
      return { ...configuration, standardUser: { ...configuration.standardUser, fullName: value } };
    case "standardUser.password":
      return { ...configuration, standardUser: { ...configuration.standardUser, password: value } };
    case "standardUser.username":
      return { ...configuration, standardUser: { ...configuration.standardUser, username: value } };
  }
}

function withMembershipCredential(
  configuration: ToolkitConfiguration,
  credentialKey: "currentDomainCredential" | "destinationCredential",
  field: "password" | "username",
  value: string,
): ToolkitConfiguration {
  const credential = configuration.membership[credentialKey] ?? { password: "", username: "" };
  return {
    ...configuration,
    membership: {
      ...configuration.membership,
      [credentialKey]: { ...credential, [field]: value },
    },
  };
}
