import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import solidPlugin from "@opentui/solid/bun-plugin";

const compile = Bun.argv.includes("--compile");
const internalBaselineCompile = Bun.argv.includes("--internal-baseline-compile");

const buildOptions = {
  entrypoints: ["./src/index.tsx"],
  plugins: [solidPlugin],
};

const results = internalBaselineCompile
  ? [
      await Bun.build({
        ...buildOptions,
        compile: { outfile: "./dist/admin-toolkit-baseline.exe" },
      }),
    ]
  : compile
    ? [await Bun.build({ ...buildOptions, compile: { outfile: "./dist/admin-toolkit.exe" } })]
    : [await Bun.build({ ...buildOptions, outdir: "./dist", target: "bun" })];

for (const result of results) {
  if (!result.success) {
    for (const log of result.logs) {
      console.error(log);
    }
    process.exitCode = 1;
  }
}

if (compile && !internalBaselineCompile && results.every((result) => result.success)) {
  await buildBaselineExecutable();
}

async function buildBaselineExecutable() {
  const temporaryDirectory = await mkdtemp(join(tmpdir(), "admin-toolkit-bun-"));
  const archiveName = "bun-windows-x64-baseline.zip";
  const archivePath = join(temporaryDirectory, archiveName);
  const baselineBunPath = join(temporaryDirectory, "bun-windows-x64-baseline", "bun.exe");

  try {
    if (process.platform !== "win32") {
      throw new Error("A compilação baseline exige o Windows.");
    }

    const systemRoot = process.env.SystemRoot;
    if (!systemRoot) {
      throw new Error("A variável de ambiente SystemRoot não está definida.");
    }

    const windowsTarPath = join(systemRoot, "System32", "tar.exe");
    if (!(await Bun.file(windowsTarPath).exists())) {
      throw new Error("O executável tar.exe integrado ao Windows não foi encontrado.");
    }

    const response = await fetch(
      `https://github.com/oven-sh/bun/releases/download/bun-v${Bun.version}/bun-windows-x64-baseline.zip`,
    );

    if (!response.ok) {
      throw new Error(`Falha ao baixar o Bun baseline: ${response.status} ${response.statusText}`);
    }

    await Bun.write(archivePath, response);
    await runCommand([windowsTarPath, "-xf", archiveName], temporaryDirectory);

    if (!(await Bun.file(baselineBunPath).exists())) {
      throw new Error("O executável Bun baseline não foi encontrado após a extração.");
    }

    await runCommand([
      baselineBunPath,
      fileURLToPath(import.meta.url),
      "--compile",
      "--internal-baseline-compile",
    ]);
  } finally {
    await rm(temporaryDirectory, { force: true, recursive: true });
  }
}

async function runCommand(command: string[], cwd?: string) {
  let subprocessError: string | undefined;
  const subprocess = Bun.spawn(command, {
    ...(cwd === undefined ? {} : { cwd }),
    onExit(_subprocess, _exitCode, _signalCode, error) {
      subprocessError = error?.message;
    },
    stderr: "inherit",
    stdout: "inherit",
  });
  const exitCode = await subprocess.exited;

  if (subprocessError) {
    throw new Error(`Falha ao executar ${command[0]}: ${subprocessError}`);
  }

  if (exitCode !== 0) {
    throw new Error(`O comando ${command[0]} terminou com código ${exitCode}.`);
  }
}
