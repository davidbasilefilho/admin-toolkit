import type { SystemInspection } from "@admin-toolkit/core";
import { describe, expect, it } from "vitest";

import {
  fieldsForOperation,
  fieldsForTable,
  nextField,
  operationRows,
  reducePasswordInput,
} from "./interactions.js";
import { getLayoutMode } from "./layout.js";
import { messages } from "./messages.js";
import {
  clearSensitiveState,
  createInitialState,
  moveOperation,
  previewSteps,
  reduceState,
  requiresCurrentDomainCredential,
} from "./state.js";

const workgroupSystem: SystemInspection = {
  elevated: true,
  hostname: "ESTACAO-001",
  membership: { kind: "workgroup", name: "WORKGROUP" },
  nativePowerShell: true,
  windowsEdition: "Professional",
};

const domainSystem: SystemInspection = {
  ...workgroupSystem,
  membership: { kind: "domain", name: "origem.local" },
};

describe("layout", () => {
  it("mantém uma única coluna abaixo da largura ampla", () => {
    expect(getLayoutMode(60)).toBe("narrow");
    expect(getLayoutMode(72)).toBe("medium");
    expect(getLayoutMode(108)).toBe("wide");
  });
});

describe("catálogo em português", () => {
  it("centraliza rótulos e avisos exibidos", () => {
    expect(messages.actions.apply).toBe("Aplicar alterações");
    expect(messages.actions.close).toBe("FECHAR");
    expect(messages.app.administratorRequired).toContain("administrador");
    expect(messages.app.restartNotice).toContain("Reinicie manualmente");
  });
});

describe("estado de operações", () => {
  it("alterna uma operação sem alterar as demais", () => {
    const state = createInitialState();
    const next = reduceState(state, { operation: "hostname", type: "toggle-operation" });
    expect(next.configuration.hostname.enabled).toBe(true);
    expect(next.configuration.membership.enabled).toBe(false);
  });

  it("preserva a ordem de visualização produzida pelo core", () => {
    let state = reduceState(createInitialState(), { system: workgroupSystem, type: "set-system" });
    state = reduceState(state, { operation: "hostname", type: "toggle-operation" });
    state = reduceState(state, { field: "hostname.name", type: "set-field", value: "ESTACAO-002" });
    state = reduceState(state, { operation: "membership", type: "toggle-operation" });
    state = reduceState(state, {
      field: "membership.destinationCredential.username",
      type: "set-field",
      value: "itu\\administrador",
    });
    state = reduceState(state, {
      field: "membership.destinationCredential.password",
      type: "set-field",
      value: "segredo",
    });
    state = reduceState(state, { operation: "localPassword", type: "toggle-operation" });
    state = reduceState(state, {
      field: "localPassword.username",
      type: "set-field",
      value: "suporte",
    });
    state = reduceState(state, {
      field: "localPassword.password",
      type: "set-field",
      value: "segredo",
    });
    state = reduceState(state, { operation: "standardUser", type: "toggle-operation" });
    state = reduceState(state, {
      field: "standardUser.username",
      type: "set-field",
      value: "usuario",
    });
    state = reduceState(state, {
      field: "standardUser.password",
      type: "set-field",
      value: "segredo",
    });

    expect(previewSteps(state).map((step) => step.id)).toEqual([
      "rename-computer",
      "change-membership",
      "set-local-password",
      "create-standard-user",
    ]);
  });

  it("remove senhas e valores editados depois da aplicação", () => {
    let state = reduceState(createInitialState(), { system: workgroupSystem, type: "set-system" });
    state = reduceState(state, { operation: "localPassword", type: "toggle-operation" });
    state = reduceState(state, {
      field: "localPassword.password",
      type: "set-field",
      value: "segredo",
    });

    const clean = clearSensitiveState(state);

    expect(clean.configuration).toEqual(createInitialState().configuration);
    expect(clean.system).toEqual(workgroupSystem);
  });
});

describe("credencial do domínio atual", () => {
  it("é exigida ao mover um computador já associado a outro domínio", () => {
    let state = reduceState(createInitialState(), { system: domainSystem, type: "set-system" });
    state = reduceState(state, { operation: "membership", type: "toggle-operation" });
    expect(requiresCurrentDomainCredential(state.configuration, state.system)).toBe(true);
    expect(fieldsForOperation("membership", state.configuration, state.system)).toContain(
      "membership.currentDomainCredential.password",
    );
  });
});

describe("interações de entrada", () => {
  it("expõe exatamente quatro operações navegáveis e seus resumos", () => {
    const state = createInitialState();
    const rows = operationRows(state.configuration, workgroupSystem);

    expect(rows.map((row) => row.operation)).toEqual([
      "hostname",
      "membership",
      "localPassword",
      "standardUser",
    ]);
    expect(rows).toHaveLength(4);
    expect(moveOperation("hostname", -1)).toBe("standardUser");
    expect(rows[0]?.summary).toContain("ESTACAO");
  });

  it("mapeia os campos do editor conforme a operação selecionada", () => {
    const state = createInitialState();

    expect(fieldsForOperation("hostname", state.configuration, workgroupSystem)).toEqual([
      "hostname.name",
    ]);
    expect(fieldsForOperation("standardUser", state.configuration, workgroupSystem)).toEqual([
      "standardUser.fullName",
      "standardUser.username",
      "standardUser.password",
    ]);
    expect(fieldsForOperation("membership", state.configuration, domainSystem)).toEqual([
      "membership.target.name",
      "membership.destinationCredential.username",
      "membership.destinationCredential.password",
      "membership.currentDomainCredential.username",
      "membership.currentDomainCredential.password",
    ]);
  });

  it("lista cada campo aplicável em uma linha da tabela", () => {
    const fields = fieldsForTable(createInitialState().configuration, workgroupSystem);

    expect(fields.map((row) => row.field)).toEqual([
      "hostname.name",
      "membership.target.name",
      "membership.destinationCredential.username",
      "membership.destinationCredential.password",
      "localPassword.username",
      "localPassword.password",
      "standardUser.fullName",
      "standardUser.username",
      "standardUser.password",
    ]);
  });

  it("mascara a senha e permite apagar caracteres", () => {
    const typed = reducePasswordInput("", { ctrl: false, meta: false, name: "a", sequence: "a" });
    expect(typed).toBe("a");
    expect(
      reducePasswordInput(typed, { ctrl: false, meta: false, name: "backspace", sequence: "" }),
    ).toBe("");
  });

  it("navega pelos campos de forma circular", () => {
    const fields: readonly ("hostname.name" | "localPassword.username")[] = [
      "hostname.name",
      "localPassword.username",
    ];
    expect(nextField(fields, "localPassword.username", 1)).toBe("hostname.name");
  });
});
