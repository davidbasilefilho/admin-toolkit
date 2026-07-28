import { describe, expect, it } from "vitest";

import {
  buildWindowsCommandLine,
  decideRelaunch,
  elevatedRelaunchSentinel,
  prepareStartup,
  type PowerShellRequest,
  type RelaunchSeams,
} from "./launch.js";

const system = {
  elevated: true,
  hostname: "ESTACAO-001",
  membership: { kind: "workgroup" as const, name: "WORKGROUP" },
  nativePowerShell: true,
  windowsEdition: "Professional",
};

describe("relançamento pelo terminal padrão do Windows", () => {
  it("solicita a elevação do próprio executável sem depender do Windows Terminal", async () => {
    let inspected = false;
    let request: PowerShellRequest | undefined;
    const result = await prepareStartup(
      {
        arguments: ["configuração com espaço.json"],
        executable: "C:\\Programa Arquivo\\admin-toolkit.exe",
        platform: "win32",
      },
      {
        inspect: async () => {
          inspected = true;
          return { status: "success", system };
        },
        spawnPowerShell: async (nextRequest) => {
          request = nextRequest;
          return { exitCode: 0, stderr: "" };
        },
      },
    );

    expect(result).toEqual({ status: "relaunched" });
    expect(inspected).toBe(false);
    expect(request?.executable).toBe("C:\\Programa Arquivo\\admin-toolkit.exe");
    expect(request?.argumentList).toBe('"configuração com espaço.json" --__elevated-relaunch');
    expect(request?.script).not.toContain("wt.exe");
    expect(request?.script).toContain("Start-Process -FilePath $env:ADMIN_TOOLKIT_EXECUTABLE");
  });

  it("inspeciona e continua somente no processo relançado com elevação", async () => {
    const result = await prepareStartup(
      {
        arguments: [elevatedRelaunchSentinel],
        executable: "C:\\admin-toolkit.exe",
        platform: "win32",
      },
      seamsForInspection(true),
    );

    expect(result).toEqual({ inspection: system, status: "ready" });
  });

  it("bloqueia um processo relançado que não recebeu elevação", async () => {
    const result = await prepareStartup(
      {
        arguments: [elevatedRelaunchSentinel],
        executable: "C:\\admin-toolkit.exe",
        platform: "win32",
      },
      seamsForInspection(false),
    );

    expect(result).toMatchObject({ status: "blocked" });
  });

  it("não cria um ciclo após o sentinela privado", () => {
    expect(decideRelaunch({ elevated: true, sentinela: true })).toEqual({ status: "ready" });
    expect(decideRelaunch({ elevated: false, sentinela: true })).toEqual({ status: "blocked" });
    expect(decideRelaunch({ elevated: true })).toEqual({ status: "relaunch" });
    expect(elevatedRelaunchSentinel).toBe("--__elevated-relaunch");
  });

  it("cota argumentos compatíveis com CommandLineToArgvW", () => {
    expect(
      buildWindowsCommandLine(["C:\\Programa Arquivo\\app.exe", "a b", 'x"y', "final\\"]),
    ).toBe('"C:\\Programa Arquivo\\app.exe" "a b" "x\\"y" final\\');
  });

  it("termina o script composto do PowerShell com uma linha em branco", async () => {
    let request: PowerShellRequest | undefined;
    const result = await prepareStartup(
      {
        arguments: [],
        executable: "C:\\Programa Arquivo\\admin-toolkit.exe",
        platform: "win32",
      },
      {
        inspect: async () => ({ status: "success", system }),
        spawnPowerShell: async (nextRequest) => {
          request = nextRequest;
          return { exitCode: 0, stderr: "" };
        },
      },
    );

    expect(result).toEqual({ status: "relaunched" });
    expect(request?.script.endsWith("\n\n")).toBe(true);
  });
});

function seamsForInspection(elevated: boolean): RelaunchSeams {
  return {
    inspect: async () => ({ status: "success", system: { ...system, elevated } }),
    spawnPowerShell: async () => {
      throw new Error("O processo relançado não deve solicitar outra elevação.");
    },
  };
}
