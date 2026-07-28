import type { InspectionResult } from "@admin-toolkit/core";
import type { CapturedFrame, RGBA } from "@opentui/core";
import { testRender } from "@opentui/solid";

import { App } from "./app.js";

const inspection: InspectionResult = {
  status: "success",
  system: {
    elevated: true,
    hostname: "ESTACAO-001",
    membership: { kind: "domain", name: "origem.local" },
    nativePowerShell: true,
    windowsEdition: "Professional",
  },
};

const inspect = async (): Promise<InspectionResult> => inspection;

const wide = await testRender(() => <App inspect={inspect} />, {
  autoFocus: true,
  enableMouseMovement: true,
  height: 30,
  useMouse: true,
  width: 140,
});

try {
  await settle(wide);
  const wideFrame = wide.captureCharFrame();
  await writeCapture("tui-wide.svg", wide.captureSpans());
  process.stdout.write(`Captura larga:\n${wideFrame}\n`);
  assertContains(wideFrame, [
    "#",
    "ATIVA",
    "OPERAÇÃO",
    "CAMPO",
    "VALOR ATUAL",
    "NOVO VALOR",
    "ESTADO",
    "PC: ESTACAO-001",
    "SESSÃO: ADMINISTRADOR",
    "REINÍCIO MANUAL",
    "ORDEM DE APLICAÇÃO",
  ]);

  await wide.mockMouse.click(5, 4);
  await wide.flush();
  const toggledFrame = wide.captureCharFrame();
  assertContains(toggledFrame, ["[x]"]);
  if (toggledFrame.includes("EDITANDO")) {
    throw new Error("O clique em Ativa selecionou a linha em vez de apenas alternar a operação.");
  }

  await wide.mockMouse.click(70, 4);
  await wide.flush();
  assertContains(wide.captureCharFrame(), ["EDITANDO"]);
  await writeCapture("tui-wide-selected.svg", wide.captureSpans());
} finally {
  wide.renderer.destroy();
}

const narrow = await testRender(() => <App inspect={inspect} />, {
  autoFocus: true,
  enableMouseMovement: true,
  height: 24,
  useMouse: true,
  width: 76,
});

try {
  await settle(narrow);
  const narrowFrame = narrow.captureCharFrame();
  await writeCapture("tui-narrow.svg", narrow.captureSpans());
  assertContains(narrowFrame, ["#", "ATIVA", "CAMPO", "NOVO VALOR", "ESTADO"]);
  if (narrowFrame.includes("VALOR ATUAL")) {
    throw new Error("A tabela estreita exibiu a coluna Valor atual.");
  }

  process.stdout.write(`Captura estreita:\n${narrowFrame}\n`);
} finally {
  narrow.renderer.destroy();
}

const scrollProbe = await testRender(() => <App inspect={inspect} />, {
  autoFocus: true,
  enableMouseMovement: true,
  height: 14,
  useMouse: true,
  width: 76,
});

try {
  await settle(scrollProbe);
  const beforeScroll = scrollProbe.captureCharFrame();
  await scrollProbe.mockMouse.scroll(40, 8, "down");
  await scrollProbe.flush();
  const afterScroll = scrollProbe.captureCharFrame();
  if (afterScroll === beforeScroll) {
    throw new Error("A roda do mouse não rolou a tabela real da aplicação.");
  }
} finally {
  scrollProbe.renderer.destroy();
}

const blockedInspection: InspectionResult = {
  status: "success",
  system: { ...inspection.system, elevated: false },
};
const blocked = await testRender(
  () => <App inspect={async (): Promise<InspectionResult> => blockedInspection} />,
  {
    autoFocus: true,
    enableMouseMovement: true,
    height: 20,
    useMouse: true,
    width: 100,
  },
);

try {
  await settle(blocked);
  const blockedFrame = blocked.captureCharFrame();
  await writeCapture("tui-admin-dialog.svg", blocked.captureSpans());
  assertContains(blockedFrame, [
    "Privilégios de administrador necessários",
    "Este aplicativo precisa ser executado como administrador.",
    "FECHAR",
  ]);
  await blocked.mockMouse.click(5, 4);
  await blocked.flush();
  if (blocked.captureCharFrame().includes("[x]")) {
    throw new Error("A tabela permaneceu interativa sem privilégios de administrador.");
  }
} finally {
  blocked.renderer.destroy();
}

async function settle(setup: Awaited<ReturnType<typeof testRender>>): Promise<void> {
  await setup.flush();
  await Promise.resolve();
  await setup.flush();
}

function assertContains(frame: string, values: readonly string[]): void {
  for (const value of values) {
    if (!frame.includes(value)) {
      throw new Error(`A captura não contém: ${value}`);
    }
  }
}

async function writeCapture(name: string, frame: CapturedFrame): Promise<void> {
  const directory = process.env.TUI_CAPTURE_DIR;
  if (directory === undefined) {
    return;
  }
  await Bun.write(`${directory}/${name}`, frameToSvg(frame));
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
      if (span.text.trim().length > 0) {
        body.push(
          `<text x="${column * cellWidth}" y="${row * lineHeight + 14}" fill="${color(span.fg, "#c0caf5")}" xml:space="preserve">${escapeXml(span.text)}</text>`,
        );
      }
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
