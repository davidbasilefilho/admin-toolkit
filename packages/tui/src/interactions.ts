import type { SystemInspection, ToolkitConfiguration } from "@admin-toolkit/core";

import { type EditableField, type OperationKey, requiresCurrentDomainCredential } from "./state.js";

interface PasswordKey {
  readonly ctrl: boolean;
  readonly meta: boolean;
  readonly name: string;
  readonly sequence: string;
}

export interface TableField {
  readonly field: EditableField;
  readonly operation: OperationKey;
}

export interface OperationRow {
  readonly currentValue: string;
  readonly operation: OperationKey;
  readonly summary: string;
}

/** Cria as quatro linhas selecionáveis da tela inicial, sem expor segredos. */
export function operationRows(
  configuration: ToolkitConfiguration,
  system: SystemInspection | undefined,
): readonly OperationRow[] {
  return [
    {
      currentValue: system?.hostname ?? "—",
      operation: "hostname",
      summary: configuration.hostname.name || system?.hostname || "Defina o novo nome",
    },
    {
      currentValue: system?.membership.name ?? "—",
      operation: "membership",
      summary: configuration.membership.target.name || "Defina o domínio de destino",
    },
    {
      currentValue: configuration.localPassword.username || "—",
      operation: "localPassword",
      summary: configuration.localPassword.username || "Selecione a conta local",
    },
    {
      currentValue: configuration.standardUser.username || "—",
      operation: "standardUser",
      summary:
        configuration.standardUser.fullName ||
        configuration.standardUser.username ||
        "Configure a conta padrão",
    },
  ];
}

/** Lista todos os campos editáveis que devem aparecer na tabela atual. */
export function fieldsForTable(
  configuration: ToolkitConfiguration,
  system: SystemInspection | undefined,
): readonly TableField[] {
  const currentDomainFields: readonly TableField[] = requiresCurrentDomainCredential(
    configuration,
    system,
  )
    ? [
        { field: "membership.currentDomainCredential.username", operation: "membership" },
        { field: "membership.currentDomainCredential.password", operation: "membership" },
      ]
    : [];

  return [
    { field: "hostname.name", operation: "hostname" },
    { field: "membership.target.name", operation: "membership" },
    { field: "membership.destinationCredential.username", operation: "membership" },
    { field: "membership.destinationCredential.password", operation: "membership" },
    ...currentDomainFields,
    { field: "localPassword.username", operation: "localPassword" },
    { field: "localPassword.password", operation: "localPassword" },
    { field: "standardUser.fullName", operation: "standardUser" },
    { field: "standardUser.username", operation: "standardUser" },
    { field: "standardUser.password", operation: "standardUser" },
  ];
}

/** Lista os campos ativos para navegação por Tab na operação selecionada. */
export function fieldsForOperation(
  operation: OperationKey,
  configuration: ToolkitConfiguration,
  system: SystemInspection | undefined,
): readonly EditableField[] {
  switch (operation) {
    case "hostname":
      return system?.membership.kind === "domain"
        ? [
            "hostname.name",
            "membership.currentDomainCredential.username",
            "membership.currentDomainCredential.password",
          ]
        : ["hostname.name"];
    case "membership":
      const currentDomainFields: readonly EditableField[] = requiresCurrentDomainCredential(
        {
          ...configuration,
          membership: { ...configuration.membership, enabled: true },
        },
        system,
      )
        ? [
            "membership.currentDomainCredential.username",
            "membership.currentDomainCredential.password",
          ]
        : [];
      return [
        "membership.target.name",
        "membership.destinationCredential.username",
        "membership.destinationCredential.password",
        ...currentDomainFields,
      ];
    case "localPassword":
      return ["localPassword.username", "localPassword.password"];
    case "standardUser":
      return ["standardUser.fullName", "standardUser.username", "standardUser.password"];
  }
}

/** Move o foco de formulário em ordem circular. */
export function nextField(
  fields: readonly EditableField[],
  current: EditableField | undefined,
  direction: -1 | 1,
): EditableField | undefined {
  const initial = fields[0];
  if (initial === undefined || current === undefined) {
    return initial;
  }
  const index = fields.indexOf(current);
  if (index === -1) {
    return initial;
  }
  return fields[(index + direction + fields.length) % fields.length] ?? initial;
}

/** Atualiza uma senha mascarada a partir de eventos de teclado seguros. */
export function reducePasswordInput(value: string, key: PasswordKey): string {
  if (key.name === "backspace") {
    return Array.from(value).slice(0, -1).join("");
  }
  if (key.name === "delete") {
    return "";
  }
  if (key.ctrl || key.meta || Array.from(key.sequence).length !== 1) {
    return value;
  }
  return `${value}${key.sequence}`;
}
