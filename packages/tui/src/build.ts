import solidPlugin from "@opentui/solid/bun-plugin";

const compile = Bun.argv.includes("--compile");

const buildOptions = {
  entrypoints: ["./src/index.tsx"],
  plugins: [solidPlugin],
};

const results = compile
  ? [
      await Bun.build({
        ...buildOptions,
        compile: { outfile: "./dist/admin-toolkit.exe", target: "bun-windows-x64" },
      }),
      await Bun.build({
        ...buildOptions,
        compile: {
          outfile: "./dist/admin-toolkit-baseline.exe",
          target: "bun-windows-x64-baseline",
        },
      }),
    ]
  : [await Bun.build({ ...buildOptions, outdir: "./dist", target: "bun" })];

for (const result of results) {
  if (!result.success) {
    for (const log of result.logs) {
      console.error(log);
    }
    process.exitCode = 1;
  }
}
