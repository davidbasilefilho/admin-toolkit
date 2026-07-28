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
  readonly platform: NodeJS.Platform;
}

export interface RelaunchSeams {
  readonly inspect: () => Promise<InspectionResult>;
  readonly spawnPowerShell: (
    request: PowerShellRequest,
  ) => Promise<{ readonly exitCode: number; readonly stderr: string }>;
}

export interface PowerShellRequest {
  readonly argumentList: string;
  readonly executable: string;
  readonly script: string;
}

/** Decide se o processo deve ser relançado ou pode continuar após a elevação. */
export function decideRelaunch(input: {
  readonly elevated: boolean;
  readonly sentinela?: boolean;
}): RelaunchDecision {
  if (input.sentinela) {
    return input.elevated ? { status: "ready" } : { status: "blocked" };
  }
  return { status: "relaunch" };
}

/** Constrói uma linha de comando com a regra de escape aceita por CommandLineToArgvW. */
export function buildWindowsCommandLine(argumentsList: readonly string[]): string {
  return argumentsList.map(quoteWindowsArgument).join(" ");
}

/** Relança o aplicativo pelo terminal padrão do Windows e inspeciona o processo elevado. */
export async function prepareStartup(
  environment: LaunchEnvironment = currentEnvironment(),
  seams: RelaunchSeams = defaultSeams,
): Promise<StartupResult> {
  if (environment.platform !== "win32") {
    return { message: "Este aplicativo é compatível somente com o Windows.", status: "blocked" };
  }

  const sentinela = environment.arguments.includes(elevatedRelaunchSentinel);
  if (!sentinela) {
    return relaunchElevated(environment, seams);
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
    sentinela,
  });
  if (decision.status === "ready") {
    return { inspection: inspection.system, status: "ready" };
  }
  if (decision.status === "blocked") {
    return {
      message:
        "O relançamento não obteve privilégios de administrador. Feche esta janela e execute novamente.",
      status: "blocked",
    };
  }
  return { inspection: inspection.system, status: "ready" };
}

async function relaunchElevated(
  environment: LaunchEnvironment,
  seams: RelaunchSeams,
): Promise<StartupResult> {
  const argumentList = buildWindowsCommandLine([
    ...environment.arguments,
    elevatedRelaunchSentinel,
  ]);
  try {
    const result = await seams.spawnPowerShell({
      argumentList,
      executable: environment.executable,
      script: startProcessScript,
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
      message: "Não foi possível solicitar a elevação ao Windows. A interface permanece bloqueada.",
      status: "blocked",
    };
  }
}

const startProcessScript =
  [
    "$ErrorActionPreference = 'Stop'",
    "try {",
    "  Start-Process -FilePath $env:ADMIN_TOOLKIT_EXECUTABLE -Verb RunAs -ArgumentList $env:ADMIN_TOOLKIT_ARGUMENTS -ErrorAction Stop",
    "  exit 0",
    "} catch {",
    "  [Console]::Error.WriteLine($_.Exception.Message)",
    "  exit 1",
    "}",
  ].join("\n") + "\n\n";

const defaultSeams: RelaunchSeams = {
  inspect: inspectSystem,
  spawnPowerShell: async (request) => {
    const subprocess = Bun.spawn(
      ["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", "-"],
      {
        env: {
          ...process.env,
          ADMIN_TOOLKIT_ARGUMENTS: request.argumentList,
          ADMIN_TOOLKIT_EXECUTABLE: request.executable,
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
    platform: process.platform,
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
