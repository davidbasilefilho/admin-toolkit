import type { CapturedFrame, RGBA } from "@opentui/core";
import { testRender } from "@opentui/solid";
import type { JSX } from "solid-js";

import { App } from "./app.js";
import type { StartupResult } from "./launch.js";

const ready: StartupResult = {
  inspection: {
    elevated: true,
    hostname: "ESTACAO-001",
    membership: { kind: "domain", name: "origem.local" },
    nativePowerShell: true,
    windowsEdition: "Professional",
  },
  status: "ready",
};

await capture("tui-wide-ready.svg", () => <App startup={ready} />, 124, 25, [
  "KIT DE ADMINISTRAÇÃO",
  "Nome do computador",
  "Domínio do Active Directory",
  "Senha local",
  "Criar usuário local padrão",
]);

const modal = await testRender(() => <App startup={ready} />, testOptions(124, 25));
try {
  await settle(modal);
  modal.mockInput.pressArrow("down");
  await modal.flush();
  modal.mockInput.pressKey("e");
  await modal.flush();
  const frame = modal.captureCharFrame();
  process.stdout.write(`Captura tui-editor-modal.svg:\n${frame}\n`);
  assertContains(frame, [
    "EDITAR · DOMÍNIO DO ACTIVE DIRECTORY",
    "Domínio de destino",
    "Usuário do domínio atual",
    "Senha do domínio atual",
    "Salvar alterações",
    "[ ] Ativar operação",
    "KIT DE ADMINISTRAÇÃO",
  ]);
  await writeCapture("tui-editor-modal.svg", modal.captureSpans());

  await modal.mockMouse.click(25, 6);
  await modal.flush();
  assertContains(modal.captureCharFrame(), ["[x] Operação ativada"]);
  await modal.mockMouse.click(20, 21);
  await modal.flush();
  assertNotContains(modal.captureCharFrame(), ["EDITAR ·"]);
  assertContains(modal.captureCharFrame(), ["DESATIVADA"]);

  modal.mockInput.pressKey("e");
  await modal.flush();
  await modal.mockMouse.click(25, 6);
  await modal.flush();
  await modal.mockMouse.click(40, 21);
  await modal.flush();
  assertNotContains(modal.captureCharFrame(), ["EDITAR ·"]);
  assertContains(modal.captureCharFrame(), ["ATIVADA"]);
} finally {
  modal.renderer.destroy();
}

await capture("tui-narrow.svg", () => <App startup={ready} />, 76, 24, [
  "KIT ADM",
  "Nome do computador",
  "E edita",
]);

const loadingInspection = new Promise<never>(() => undefined);
await capture("tui-loading.svg", () => <App inspect={() => loadingInspection} />, 100, 20, [
  "Inspecionando o sistema...",
]);

await capture(
  "tui-blocked.svg",
  () => (
    <App
      startup={{
        message: "O Windows Terminal não foi encontrado para iniciar uma sessão elevada.",
        status: "blocked",
      }}
    />
  ),
  100,
  20,
  ["Falha na inspeção do sistema", "Windows Terminal", "FECHAR"],
);

async function capture(
  name: string,
  app: () => JSX.Element,
  width: number,
  height: number,
  expected: readonly string[],
): Promise<void> {
  const setup = await testRender(app, testOptions(width, height));
  try {
    await settle(setup);
    const frame = setup.captureCharFrame();
    process.stdout.write(`Captura ${name}:\n${frame}\n`);
    assertContains(frame, expected);
    await writeCapture(name, setup.captureSpans());
  } finally {
    setup.renderer.destroy();
  }
}

function testOptions(width: number, height: number) {
  return { autoFocus: true, enableMouseMovement: true, height, useMouse: true, width };
}

async function settle(setup: Awaited<ReturnType<typeof testRender>>): Promise<void> {
  await setup.flush();
  await Promise.resolve();
  await setup.flush();
}

function assertContains(frame: string, values: readonly string[]): void {
  for (const value of values) {
    if (!frame.includes(value)) throw new Error(`A captura não contém: ${value}`);
  }
}

function assertNotContains(frame: string, values: readonly string[]): void {
  for (const value of values) {
    if (frame.includes(value)) throw new Error(`A captura contém inesperadamente: ${value}`);
  }
}

async function writeCapture(name: string, frame: CapturedFrame): Promise<void> {
  const directory = process.env.TUI_CAPTURE_DIR;
  if (directory !== undefined) await Bun.write(`${directory}/${name}`, frameToSvg(frame));
}

function frameToSvg(frame: CapturedFrame): string {
  const cellWidth = 9;
  const lineHeight = 18;
  const body: string[] = [];
  for (const [row, line] of frame.lines.entries()) {
    let column = 0;
    for (const span of line.spans) {
      body.push(
        `<rect x="${column * cellWidth}" y="${row * lineHeight}" width="${span.width * cellWidth}" height="${lineHeight}" fill="${color(span.bg, "#1a1b26")}"/>`,
      );
      if (span.text.trim().length > 0)
        body.push(
          `<text x="${column * cellWidth}" y="${row * lineHeight + 14}" fill="${color(span.fg, "#c0caf5")}" xml:space="preserve">${escapeXml(span.text)}</text>`,
        );
      column += span.width;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${frame.cols * cellWidth}" height="${frame.rows * lineHeight}" viewBox="0 0 ${frame.cols * cellWidth} ${frame.rows * lineHeight}"><rect width="100%" height="100%" fill="#1a1b26"/><g font-family="Cascadia Mono, Consolas, monospace" font-size="14">${body.join("")}</g></svg>`;
}

function color(value: RGBA, fallback: string): string {
  const [red, green, blue, alpha] = value.toInts();
  return alpha === 0 ? fallback : `rgb(${red} ${green} ${blue})`;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
