import { describe, expect, it } from "vitest";

import {
  applyConfiguration,
  buildPlan,
  configurationSchema,
  createWindowsAdapter,
  defaultConfiguration,
  systemInspectionSchema,
} from "../src/index.js";
import type {
  CommandOutcome,
  CommandRequest,
  CommandRuntime,
  InspectionResult,
  SystemAdapter,
  ToolkitConfiguration,
} from "../src/index.js";

const successfulOutcome: CommandOutcome = { exitCode: 0, stderr: "", stdout: "" };

const domainSystem = systemInspectionSchema.parse({
  elevated: true,
  hostname: "PC-ANTIGO",
  membership: { kind: "domain", name: "origem.local" },
  nativePowerShell: true,
  windowsEdition: "Professional",
});

const workgroupSystem = systemInspectionSchema.parse({
  elevated: true,
  hostname: "PC-ANTIGO",
  membership: { kind: "workgroup", name: "WORKGROUP" },
  nativePowerShell: true,
  windowsEdition: "Professional",
});

class FakeAdapter implements SystemAdapter {
  readonly scripts: string[] = [];

  constructor(
    private readonly system: InspectionResult = { status: "success", system: domainSystem },
    private readonly outcomes: readonly CommandOutcome[] = [],
  ) {}

  async inspect(): Promise<InspectionResult> {
    return this.system;
  }

  async runPowerShell(script: string): Promise<CommandOutcome> {
    this.scripts.push(script);
    return this.outcomes.at(this.scripts.length - 1) ?? successfulOutcome;
  }
}

function completeConfiguration(): ToolkitConfiguration {
  return {
    hostname: { enabled: true, name: "PC-NOVO" },
    localPassword: { enabled: true, password: "SenhaLocal#1", username: "operador" },
    membership: {
      currentDomainCredential: { password: "SenhaOrigem#1", username: "origem\\admin" },
      destinationCredential: { password: "SenhaDestino#1", username: "destino\\admin" },
      enabled: true,
      target: { kind: "domain", name: "destino.local" },
    },
    standardUser: {
      enabled: true,
      fullName: "Usuário Padrão",
      password: "SenhaUsuario#1",
      username: "padrao",
    },
  };
}

describe("esquemas e planejamento", () => {
  it("aplica a configuração padrão com itu.local", () => {
    const parsed = configurationSchema.parse({});

    expect(parsed).toEqual(defaultConfiguration);
    expect(parsed.membership.target).toEqual({ kind: "domain", name: "itu.local" });
  });

  it("rejeita nomes de computador incompatíveis com o limite do Windows", () => {
    expect(
      configurationSchema.safeParse({ hostname: { enabled: true, name: "ESTACAO-COM-NOME-LONGO" } })
        .success,
    ).toBe(false);
    expect(
      configurationSchema.safeParse({ hostname: { enabled: true, name: "-INVALIDO" } }).success,
    ).toBe(false);
  });

  it("mantém a ordem fixa quando todas as operações estão habilitadas", () => {
    const result = buildPlan(completeConfiguration(), domainSystem);

    expect(result).toMatchObject({
      plan: {
        steps: [
          { id: "rename-computer" },
          { id: "change-membership" },
          { id: "set-local-password" },
          { id: "create-standard-user" },
        ],
      },
      status: "ready",
    });
  });

  it("exige a credencial atual ao mover entre domínios", () => {
    const complete = completeConfiguration();
    const configuration = {
      ...complete,
      membership: { ...complete.membership, currentDomainCredential: undefined },
    };

    const result = buildPlan(configuration, domainSystem);

    expect(result).toMatchObject({
      error: { code: "validation" },
      status: "failed",
    });
  });

  it("aceita entrada em grupo de trabalho apenas com a credencial de destino", () => {
    const configuration = {
      ...defaultConfiguration,
      membership: {
        destinationCredential: { password: "SenhaDestino#1", username: ".\\administrador" },
        enabled: true,
        target: { kind: "workgroup", name: "OFICINA" },
      },
    };

    expect(buildPlan(configuration, domainSystem).status).toBe("ready");
  });

  it("ignora nome e domínio que já correspondem ao estado atual", () => {
    const configuration = {
      ...defaultConfiguration,
      hostname: { enabled: true, name: workgroupSystem.hostname },
      membership: {
        destinationCredential: { password: "SenhaDestino#1", username: ".\\administrador" },
        enabled: true,
        target: workgroupSystem.membership,
      },
    };

    const result = buildPlan(configuration, workgroupSystem);

    expect(result).toMatchObject({ plan: { steps: [] }, status: "ready" });
  });

  it("não exige credencial de domínio ao ignorar um nome já aplicado", () => {
    const configuration = {
      ...defaultConfiguration,
      hostname: { enabled: true, name: domainSystem.hostname },
    };

    expect(buildPlan(configuration, domainSystem)).toMatchObject({
      plan: { steps: [] },
      status: "ready",
    });
  });

  it("bloqueia associação a domínio em edições domésticas do Windows", () => {
    const homeSystem = { ...workgroupSystem, windowsEdition: "Core" };
    const configuration = {
      ...defaultConfiguration,
      membership: {
        destinationCredential: { password: "SenhaDestino#1", username: "itu\\administrador" },
        enabled: true,
        target: { kind: "domain" as const, name: "itu.local" },
      },
    };

    expect(buildPlan(configuration, homeSystem)).toMatchObject({
      error: { code: "preflight" },
      status: "failed",
    });
  });
});

describe("execução segura", () => {
  it("termina a inspeção do PowerShell com uma linha em branco", async () => {
    const runtime: CommandRuntime = {
      async execute(request: CommandRequest): Promise<CommandOutcome> {
        return request.stdin.endsWith("\n\n")
          ? { exitCode: 0, stderr: "", stdout: JSON.stringify(workgroupSystem) }
          : successfulOutcome;
      },
    };

    await expect(createWindowsAdapter(runtime).inspect()).resolves.toEqual({
      status: "success",
      system: workgroupSystem,
    });
  });

  it("consulta a edição do Windows no caminho de Registro válido", async () => {
    const calls: CommandRequest[] = [];
    const runtime: CommandRuntime = {
      async execute(request: CommandRequest): Promise<CommandOutcome> {
        calls.push(request);
        return { exitCode: 0, stderr: "", stdout: JSON.stringify(workgroupSystem) };
      },
    };

    await createWindowsAdapter(runtime).inspect();

    expect(calls[0]?.stdin).toContain("HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion");
  });

  it("cria usuário padrão sem incluí-lo em administradores", async () => {
    const adapter = new FakeAdapter({ status: "success", system: workgroupSystem });
    const configuration = {
      ...defaultConfiguration,
      standardUser: { enabled: true, password: "SenhaUsuario#1", username: "padrao" },
    };

    const result = await applyConfiguration(configuration, { adapter });

    expect(result.status).toBe("completed");
    expect(adapter.scripts).toHaveLength(1);
    expect(adapter.scripts[0]).toContain("New-LocalUser");
    expect(adapter.scripts[0]).not.toContain("Add-LocalGroupMember");
    expect(result).toMatchObject({ restartRequired: false });
  });

  it("interrompe na primeira falha sem executar as operações posteriores", async () => {
    const adapter = new FakeAdapter({ status: "success", system: domainSystem }, [
      successfulOutcome,
      { exitCode: 1, stderr: "falhou", stdout: "" },
    ]);

    const result = await applyConfiguration(completeConfiguration(), { adapter });

    expect(result).toMatchObject({
      error: { code: "execution", operation: "change-membership" },
      executed: ["rename-computer"],
      status: "failed",
    });
    expect(adapter.scripts).toHaveLength(2);
  });

  it("usa as duas credenciais somente ao mover entre domínios", async () => {
    const domainAdapter = new FakeAdapter({ status: "success", system: domainSystem });
    await applyConfiguration(completeConfiguration(), { adapter: domainAdapter });

    expect(domainAdapter.scripts[1]).toContain("UnjoinDomainCredential");

    const workgroupAdapter = new FakeAdapter({ status: "success", system: domainSystem });
    const configuration = {
      ...defaultConfiguration,
      membership: {
        destinationCredential: { password: "SenhaDestino#1", username: ".\\administrador" },
        enabled: true,
        target: { kind: "workgroup", name: "OFICINA" },
      },
    };
    await applyConfiguration(configuration, { adapter: workgroupAdapter });

    expect(workgroupAdapter.scripts[0]).not.toContain("UnjoinDomainCredential");
    expect(workgroupAdapter.scripts[0]).toContain("Add-Computer -WorkgroupName");
  });

  it("envia credenciais somente pela entrada padrão e não as devolve", async () => {
    const calls: CommandRequest[] = [];
    const runtime: CommandRuntime = {
      async execute(request: CommandRequest): Promise<CommandOutcome> {
        calls.push(request);
        if (request.stdin.includes("Get-CimInstance")) {
          return { exitCode: 0, stderr: "", stdout: JSON.stringify(workgroupSystem) };
        }
        return successfulOutcome;
      },
    };
    const secret = "SegredoMuitoPrivado#1";
    const configuration = {
      ...defaultConfiguration,
      localPassword: { enabled: true, password: secret, username: "operador" },
    };

    const result = await applyConfiguration(configuration, {
      adapter: createWindowsAdapter(runtime),
    });

    expect(calls).toHaveLength(2);
    expect(calls.every((call) => !call.args.join(" ").includes(secret))).toBe(true);
    expect(JSON.stringify(result)).not.toContain(secret);
  });

  it("codifica entradas para impedir injeção e nunca gera reinicialização", async () => {
    const adapter = new FakeAdapter({ status: "success", system: domainSystem });
    const injectedPassword = "senha'); Restart-Computer -Force; #";
    const complete = completeConfiguration();
    const configuration = {
      ...complete,
      localPassword: { ...complete.localPassword, password: injectedPassword },
    };

    await applyConfiguration(configuration, { adapter });

    expect(adapter.scripts).toHaveLength(4);
    expect(adapter.scripts.join("\n")).not.toContain(injectedPassword);
    expect(adapter.scripts.join("\n")).not.toMatch(/Restart-Computer|-Restart/);
    expect(adapter.scripts.join("\n")).toContain("Options'] = 'JoinWithNewName'");
    expect(adapter.scripts.join("\n")).not.toContain("ConvertFrom-Json -AsHashtable");
  });
});
