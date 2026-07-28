import { describe, expect, it } from "vitest";

import {
  buildWindowsCommandLine,
  decideRelaunch,
  elevatedRelaunchSentinel,
  prepareStartup,
  type PowerShellRequest,
} from "./launch.js";

describe("relançamento no Windows Terminal", () => {
  it("reabre quando a sessão não é elevada ou não pertence ao Windows Terminal", () => {
    expect(decideRelaunch({ elevated: false, wtSession: "presente" })).toEqual({
      status: "relaunch",
    });
    expect(decideRelaunch({ elevated: true, wtSession: undefined })).toEqual({
      status: "relaunch",
    });
    expect(decideRelaunch({ elevated: true, wtSession: "presente" })).toEqual({
      status: "ready",
    });
  });

  it("não cria um ciclo após o sentinela privado", () => {
    expect(decideRelaunch({ elevated: false, sentinela: true, wtSession: undefined })).toEqual({
      status: "blocked",
    });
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
        localAppData: "C:\\Users\\teste\\AppData\\Local",
        platform: "win32",
        wtSession: undefined,
      },
      {
        fileExists: async () => true,
        inspect: async () => ({
          status: "success",
          system: {
            elevated: false,
            hostname: "ESTACAO-001",
            membership: { kind: "workgroup", name: "WORKGROUP" },
            nativePowerShell: true,
            windowsEdition: "Professional",
          },
        }),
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
