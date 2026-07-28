import {
  applyConfiguration,
  buildPlan,
  inspectSystem,
  type ApplyResult,
  type InspectionResult,
  type SystemInspection,
} from "@admin-toolkit/core";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/solid";
import "opentui-spinner/solid";
import { createSignal, onMount, Show } from "solid-js";

import {
  ConfirmDialog,
  EditorDialog,
  HelpDialog,
  PreviewDialog,
  ResultDialog,
  StartupDialog,
} from "./components/dialogs.js";
import { FieldTable } from "./components/field-table.js";
import { TuiButton } from "./components/primitives.js";
import { type StartupResult } from "./launch.js";
import { getLayoutMode } from "./layout.js";
import { messages } from "./messages.js";
import {
  clearSensitiveState,
  createInitialState,
  moveOperation,
  previewSteps,
  reduceState,
  type OperationKey,
} from "./state.js";
import { theme } from "./theme.js";

type Overlay = "confirm" | "editor" | "help" | "preview" | "results" | undefined;
type StartupStatus = "blocked" | "loading" | "ready";

interface AppProps {
  readonly apply?: typeof applyConfiguration;
  readonly inspect?: () => Promise<InspectionResult>;
  readonly startup?: StartupResult;
}

/** Superfície administrativa OpenTUI com inspeção e relançamento preparados antes da renderização. */
export function App(props: AppProps = {}) {
  const renderer = useRenderer();
  const dimensions = useTerminalDimensions();
  const [state, setState] = createSignal(createInitialState());
  const [overlay, setOverlay] = createSignal<Overlay>();
  const [result, setResult] = createSignal<ApplyResult>();
  const [feedback, setFeedback] = createSignal<string>();
  const [applying, setApplying] = createSignal(false);
  const [startupStatus, setStartupStatus] = createSignal<StartupStatus>(
    startupState(props.startup),
  );
  const [startupError, setStartupError] = createSignal(startupMessage(props.startup));

  const selected = () => state().selectedOperation;
  const compact = () => getLayoutMode(dimensions().width) !== "wide";
  const interactive = () => startupStatus() === "ready" && !applying();
  const inspectedHostname = () => state().system?.hostname ?? messages.app.inspectionLoading;

  onMount(() => {
    const startup = props.startup;
    if (startup !== undefined) {
      if (startup.status === "ready") {
        setState((current) =>
          reduceState(current, { system: startup.inspection, type: "set-system" }),
        );
      }
      return;
    }
    void (props.inspect ?? inspectSystem)().then(handleInspection, () =>
      block(messages.app.inspectionFailed),
    );
  });

  useKeyboard((key) => {
    if (startupStatus() !== "ready") {
      if (startupStatus() === "blocked" && key.name === "return") renderer.destroy();
      return;
    }
    if (applying()) return;

    const activeOverlay = overlay();
    if (key.name === "escape" && activeOverlay !== undefined) {
      setOverlay(undefined);
      return;
    }
    if (activeOverlay !== undefined) {
      if (key.name === "return" || key.name === "space") {
        if (activeOverlay === "preview") setOverlay("confirm");
        if (activeOverlay === "confirm") apply();
        if (activeOverlay === "help" || activeOverlay === "results") setOverlay(undefined);
      }
      return;
    }
    if (key.name === "up") {
      selectOperation(moveOperation(selected(), -1));
      return;
    }
    if (key.name === "down") {
      selectOperation(moveOperation(selected(), 1));
      return;
    }
    if (key.name === "e") {
      setOverlay("editor");
      return;
    }
    if (key.name === "a") {
      openPreview();
      return;
    }
    if (key.name === "h") {
      setOverlay("help");
      return;
    }
    if (key.name === "q" || key.name === "escape") renderer.destroy();
  });

  function handleInspection(inspection: InspectionResult): void {
    if (inspection.status === "failed") {
      block(messages.app.inspectionFailed);
      return;
    }
    setState((current) => reduceState(current, { system: inspection.system, type: "set-system" }));
    if (!inspection.system.elevated) {
      block(messages.app.administratorRequired);
      return;
    }
    setStartupStatus("ready");
  }

  function block(message: string): void {
    setStartupError(message);
    setStartupStatus("blocked");
  }

  function selectOperation(operation: OperationKey): void {
    if (interactive())
      setState((current) => reduceState(current, { operation, type: "select-operation" }));
  }

  function openPreview(): void {
    if (!interactive()) return;
    const inspected = state().system;
    if (inspected === undefined) {
      setFeedback(messages.app.inspectionUnavailable);
      return;
    }
    const plan = buildPlan(state().configuration, inspected);
    if (plan.status === "failed") {
      setFeedback(plan.error.message);
      return;
    }
    if (plan.plan.steps.length === 0) {
      setFeedback(messages.errors.noChanges);
      return;
    }
    setFeedback(undefined);
    setOverlay("preview");
  }

  function apply(): void {
    if (!interactive()) return;
    setApplying(true);
    void (props.apply ?? applyConfiguration)(state().configuration).then((nextResult) => {
      setApplying(false);
      setResult(nextResult);
      setState(clearSensitiveState);
      setOverlay("results");
    });
  }

  return (
    <box backgroundColor={theme.background} flexDirection="column" height="100%" width="100%">
      <box
        alignItems="center"
        backgroundColor={theme.panelDark}
        border={["bottom"]}
        borderColor={theme.border}
        flexDirection="row"
        height={2}
        paddingLeft={1}
        paddingRight={1}
      >
        <box flexGrow={1}>
          <text fg={theme.cyan}>{compact() ? messages.app.shortTitle : messages.app.title}</text>
        </box>
        <text fg={startupStatus() === "ready" ? theme.success : theme.warning}>
          {systemStatus(state().system, inspectedHostname(), compact())}
        </text>
      </box>
      <box flexDirection="column" flexGrow={1} overflow="hidden" width="100%">
        <Show when={startupStatus() === "loading"}>
          <box alignItems="center" flexDirection="row" gap={1} padding={1}>
            <spinner color={theme.cyan} name="dots" />
            <text fg={theme.foreground}>{messages.app.inspectionLoading}</text>
          </box>
        </Show>
        <FieldTable
          configuration={state().configuration}
          interactive={interactive()}
          onSelect={selectOperation}
          selectedOperation={selected()}
          system={state().system}
        />
        <Show when={feedback() !== undefined}>
          <box padding={1} width="100%">
            <text fg={theme.warning}>{feedback()}</text>
          </box>
        </Show>
      </box>
      <box backgroundColor={theme.background} height={1} paddingLeft={1} width="100%">
        <text fg={theme.purple}>{messages.app.order}</text>
      </box>
      <box backgroundColor={theme.panelDark} flexDirection="column" height={4} width="100%">
        <box flexDirection="row" gap={1} height={3}>
          <TuiButton accent="primary" onPress={openPreview}>
            <text fg={theme.cyan}>A REVISAR PLANO</text>
          </TuiButton>
          <TuiButton onPress={() => interactive() && setOverlay("help")}>
            <text fg={theme.foreground}>H AJUDA</text>
          </TuiButton>
          <TuiButton onPress={() => interactive() && renderer.destroy()}>
            <text fg={theme.foreground}>Q SAIR</text>
          </TuiButton>
        </box>
        <box height={1} paddingLeft={1}>
          <text fg={theme.border}>
            {compact() ? messages.hints.keyboardCompact : messages.hints.keyboard}
          </text>
        </box>
      </box>
      <Show when={overlay() === "editor"}>
        <EditorDialog
          configuration={state().configuration}
          onCancel={() => setOverlay(undefined)}
          onSave={(configuration) => {
            setState((current) => ({ ...current, configuration }));
            setOverlay(undefined);
          }}
          operation={selected()}
          system={state().system}
        />
      </Show>
      <Show when={overlay() === "help"}>
        <HelpDialog onClose={() => setOverlay(undefined)} />
      </Show>
      <Show when={overlay() === "preview"}>
        <PreviewDialog
          onCancel={() => setOverlay(undefined)}
          onConfirm={() => setOverlay("confirm")}
          steps={previewSteps(state())}
        />
      </Show>
      <Show when={overlay() === "confirm"}>
        <ConfirmDialog onCancel={() => setOverlay(undefined)} onConfirm={apply} />
      </Show>
      <Show when={overlay() === "results"}>
        <ResultDialog onClose={() => setOverlay(undefined)} result={result()} />
      </Show>
      <Show when={startupStatus() === "blocked"}>
        <StartupDialog
          details={props.startup?.status === "blocked" ? props.startup.details : undefined}
          message={startupError() ?? messages.app.inspectionFailed}
          onClose={() => renderer.destroy()}
          title={messages.titles.inspection}
        />
      </Show>
      <Show when={applying()}>
        <box
          alignItems="center"
          backgroundColor={theme.panelDark}
          flexDirection="row"
          gap={1}
          left="35%"
          padding={1}
          position="absolute"
          top="45%"
        >
          <spinner color={theme.cyan} name="dots" />
          <text fg={theme.foreground}>Aplicando alterações administrativas...</text>
        </box>
      </Show>
    </box>
  );
}

function startupState(startup: StartupResult | undefined): StartupStatus {
  return startup === undefined ? "loading" : startup.status === "ready" ? "ready" : "blocked";
}

function startupMessage(startup: StartupResult | undefined): string | undefined {
  return startup?.status === "blocked" ? startup.message : undefined;
}

function systemStatus(
  system: SystemInspection | undefined,
  hostname: string,
  compact: boolean,
): string {
  if (system === undefined) {
    return `PC: ${hostname}`;
  }
  const membership = system.membership.kind === "domain" ? "DOMÍNIO" : "GRUPO";
  if (compact) {
    return `PC: ${hostname} | ${membership}: ${system.membership.name} | ADM↑ | REINÍCIO`;
  }
  return `PC: ${hostname} | ${membership}: ${system.membership.name} | SESSÃO: ADMINISTRADOR · ELEVADO | REINÍCIO MANUAL`;
}
