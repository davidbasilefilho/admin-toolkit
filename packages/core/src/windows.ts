import { systemInspectionSchema } from "./schemas.js";
import type {
  CommandOutcome,
  CommandRequest,
  CommandRuntime,
  InspectionResult,
  SystemAdapter,
} from "./types.js";

const powerShellArguments: readonly string[] = [
  "-NoLogo",
  "-NoProfile",
  "-NonInteractive",
  "-ExecutionPolicy",
  "Bypass",
  "-Command",
  "-",
];

const inspectionScript = String.raw`$ErrorActionPreference = 'Stop'
try {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = [Security.Principal.WindowsPrincipal]::new($identity)
  $computer = Get-CimInstance -ClassName Win32_ComputerSystem
  $edition = Get-ItemPropertyValue -Path 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion' -Name 'EditionID'
  $membership = if ($computer.PartOfDomain) {
    @{ kind = 'domain'; name = [string]$computer.Domain }
  } else {
    @{ kind = 'workgroup'; name = [string]$computer.Workgroup }
  }
  [PSCustomObject]@{
    elevated = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    hostname = [Environment]::MachineName
    membership = $membership
    nativePowerShell = $PSVersionTable.PSEdition -eq 'Desktop' -and [Environment]::Is64BitProcess
    windowsEdition = [string]$edition
  } | ConvertTo-Json -Compress
} catch {
  [Console]::Error.WriteLine('Falha ao inspecionar o sistema Windows.')
  exit 1
}`;

function inspectionFailure(): InspectionResult {
  return {
    error: {
      code: "inspection",
      message: "Não foi possível inspecionar o sistema Windows.",
    },
    status: "failed",
  };
}

/** Runtime Bun que envia scripts ao PowerShell nativo pela entrada padrão. */
export class BunPowerShellRuntime implements CommandRuntime {
  /** Executa o processo solicitado sem incluir a entrada padrão nos argumentos. */
  async execute(request: CommandRequest): Promise<CommandOutcome> {
    const command: [string, ...string[]] = [request.executable, ...request.args];
    const process = Bun.spawn({
      cmd: command,
      stderr: "pipe",
      stdin: new TextEncoder().encode(request.stdin),
      stdout: "pipe",
    });
    const [exitCode, stderr, stdout] = await Promise.all([
      process.exited,
      new Response(process.stderr).text(),
      new Response(process.stdout).text(),
    ]);

    return { exitCode, stderr, stdout };
  }
}

/** Adaptador padrão para inspeção e execução local no Windows. */
export class WindowsSystemAdapter implements SystemAdapter {
  constructor(private readonly runtime: CommandRuntime = new BunPowerShellRuntime()) {}

  /** Inspeciona privilégio, PowerShell, edição, nome e associação do computador. */
  async inspect(): Promise<InspectionResult> {
    try {
      const outcome = await this.runPowerShell(inspectionScript);
      if (outcome.exitCode !== 0) {
        return inspectionFailure();
      }

      const rawInspection: unknown = JSON.parse(outcome.stdout);
      const parsed = systemInspectionSchema.safeParse(rawInspection);
      if (!parsed.success) {
        return inspectionFailure();
      }

      return { status: "success", system: parsed.data };
    } catch {
      return inspectionFailure();
    }
  }

  /** Executa um script PowerShell recebido exclusivamente pela entrada padrão. */
  runPowerShell(script: string): Promise<CommandOutcome> {
    return this.runtime.execute({
      args: powerShellArguments,
      executable: "powershell.exe",
      stdin: `${script}\n\n`,
    });
  }
}

/** Cria o adaptador Windows com runtime substituível para testes. */
export function createWindowsAdapter(
  runtime: CommandRuntime = new BunPowerShellRuntime(),
): SystemAdapter {
  return new WindowsSystemAdapter(runtime);
}

/** Executa a inspeção com o adaptador fornecido ou com o adaptador Windows padrão. */
export async function inspectSystem(
  adapter: SystemAdapter = createWindowsAdapter(),
): Promise<InspectionResult> {
  try {
    return await adapter.inspect();
  } catch {
    return inspectionFailure();
  }
}
