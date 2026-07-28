import { join } from "node:path";

import { inspectSystem, type InspectionResult, type SystemInspection } from "@admin-toolkit/core";

export const elevatedRelaunchSentinel = "--__elevated-relaunch";

export type RelaunchDecision = { readonly status: "blocked" | "ready" | "relaunch" };

export type StartupResult =
  | { readonly inspection: SystemInspection; readonly status: "ready" }
  | { readonly details?: string; readonly message: string; readonly status: "blocked" }
  | { readonly status: "relaunched" };

export interface LaunchEnvironment {
  readonly arguments: readonly string[];
  readonly executable: string;
  readonly localAppData: string | undefined;
  readonly platform: NodeJS.Platform;
  readonly wtSession: string | undefined;
}

export interface RelaunchSeams {
  readonly fileExists: (path: string) => Promise<boolean>;
  readonly inspect: () => Promise<InspectionResult>;
  readonly spawnPowerShell: (
    request: PowerShellRequest,
  ) => Promise<{ readonly exitCode: number; readonly stderr: string }>;
}

export interface PowerShellRequest {
  readonly argumentList: string;
  readonly script: string;
  readonly windowsTerminalPath: string;
}

/** Decide se o processo atual precisa ser hospedado em um Windows Terminal elevado. */
export function decideRelaunch(input: {
  readonly elevated: boolean;
  readonly sentinela?: boolean;
  readonly wtSession: string | undefined;
}): RelaunchDecision {
  if (input.sentinela) {
    return input.elevated && input.wtSession !== undefined
      ? { status: "ready" }
      : { status: "blocked" };
  }
  return input.elevated && input.wtSession !== undefined
    ? { status: "ready" }
    : { status: "relaunch" };
}

/** Constrói uma linha de comando com a regra de escape aceita por CommandLineToArgvW. */
export function buildWindowsCommandLine(argumentsList: readonly string[]): string {
  return argumentsList.map(quoteWindowsArgument).join(" ");
}

/** Inspeciona o sistema e relança o aplicativo em uma guia elevada quando necessário. */
export async function prepareStartup(
  environment: LaunchEnvironment = currentEnvironment(),
  seams: RelaunchSeams = defaultSeams,
): Promise<StartupResult> {
  if (environment.platform !== "win32") {
    return { message: "Este aplicativo é compatível somente com o Windows.", status: "blocked" };
  }

  let inspection: InspectionResult;
  try {
    inspection = await seams.inspect();
  } catch (error: unknown) {
    return {
      details: errorMessage(error),
      message: "Não foi possível inspecionar o sistema.",
      status: "blocked",
    };
  }

  if (inspection.status === "failed") {
    return {
      details: inspection.error.message,
      message: "Não foi possível inspecionar o sistema.",
      status: "blocked",
    };
  }

  const decision = decideRelaunch({
    elevated: inspection.system.elevated,
    sentinela: environment.arguments.includes(elevatedRelaunchSentinel),
    wtSession: environment.wtSession,
  });
  if (decision.status === "ready") {
    return { inspection: inspection.system, status: "ready" };
  }
  if (decision.status === "blocked") {
    return {
      message:
        "O relançamento elevado não foi concluído. Feche esta janela e execute novamente pelo Windows Terminal como administrador.",
      status: "blocked",
    };
  }
  if (environment.localAppData === undefined) {
    return {
      message: "Não foi possível localizar o Windows Terminal para iniciar uma sessão elevada.",
      status: "blocked",
    };
  }

  const windowsTerminalPath = join(environment.localAppData, "Microsoft", "WindowsApps", "wt.exe");
  if (!(await seams.fileExists(windowsTerminalPath))) {
    return {
      message: "O Windows Terminal não foi encontrado para iniciar uma sessão elevada.",
      status: "blocked",
    };
  }

  const argumentList = buildWindowsCommandLine([
    "-w",
    "new",
    "new-tab",
    "--",
    environment.executable,
    ...environment.arguments,
    elevatedRelaunchSentinel,
  ]);
  try {
    const result = await seams.spawnPowerShell({
      argumentList,
      script: startProcessScript,
      windowsTerminalPath,
    });
    if (result.exitCode === 0) {
      return { status: "relaunched" };
    }
    return result.stderr.length === 0
      ? {
          message: "O Windows recusou o relançamento elevado. A interface permanece bloqueada.",
          status: "blocked",
        }
      : {
          details: result.stderr,
          message: "O Windows recusou o relançamento elevado. A interface permanece bloqueada.",
          status: "blocked",
        };
  } catch (error: unknown) {
    return {
      details: errorMessage(error),
      message:
        "Não foi possível solicitar a elevação pelo Windows Terminal. A interface permanece bloqueada.",
      status: "blocked",
    };
  }
}

const startProcessScript =
  [
    "$ErrorActionPreference = 'Stop'",
    "try {",
    "  Start-Process -FilePath $env:ADMIN_TOOLKIT_WT_PATH -Verb RunAs -ArgumentList $env:ADMIN_TOOLKIT_WT_ARGUMENTS -ErrorAction Stop",
    "  exit 0",
    "} catch {",
    "  [Console]::Error.WriteLine($_.Exception.Message)",
    "  exit 1",
    "}",
  ].join("\n") + "\n\n";

const defaultSeams: RelaunchSeams = {
  fileExists: async (path) => Bun.file(path).exists(),
  inspect: inspectSystem,
  spawnPowerShell: async (request) => {
    const subprocess = Bun.spawn(
      ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", "-"],
      {
        env: {
          ...process.env,
          ADMIN_TOOLKIT_WT_ARGUMENTS: request.argumentList,
          ADMIN_TOOLKIT_WT_PATH: request.windowsTerminalPath,
        },
        stderr: "pipe",
        stdin: "pipe",
        stdout: "ignore",
      },
    );
    void subprocess.stdin.write(request.script);
    void subprocess.stdin.end();
    const [exitCode, stderr] = await Promise.all([
      subprocess.exited,
      new Response(subprocess.stderr).text(),
    ]);
    return { exitCode, stderr };
  },
};

function currentEnvironment(): LaunchEnvironment {
  return {
    arguments: process.argv.slice(1),
    executable: process.execPath,
    localAppData: process.env.LOCALAPPDATA,
    platform: process.platform,
    wtSession: process.env.WT_SESSION,
  };
}

function quoteWindowsArgument(value: string): string {
  if (value.length > 0 && !/[\s"]/u.test(value)) {
    return value;
  }
  let quoted = '"';
  let backslashes = 0;
  for (const character of value) {
    if (character === "\\") {
      backslashes += 1;
    } else if (character === '"') {
      quoted += "\\".repeat(backslashes * 2 + 1);
      quoted += '"';
      backslashes = 0;
    } else {
      quoted += "\\".repeat(backslashes);
      quoted += character;
      backslashes = 0;
    }
  }
  return `${quoted}${"\\".repeat(backslashes * 2)}"`;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
