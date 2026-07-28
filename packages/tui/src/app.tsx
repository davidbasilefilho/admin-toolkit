import {
  applyConfiguration,
  buildPlan,
  inspectSystem,
  type ApplyResult,
  type SystemInspection,
} from "@admin-toolkit/core";
import type { ScrollBoxRenderable } from "@opentui/core";
import { useKeyboard, useRenderer, useTerminalDimensions } from "@opentui/solid";
import { createSignal, onMount, Show } from "solid-js";

import {
  ConfirmDialog,
  HelpDialog,
  PreviewDialog,
  ResultDialog,
  StartupDialog,
} from "./components/dialogs.js";
import { FieldTable } from "./components/field-table.js";
import { FooterCommand } from "./components/primitives.js";
import { fieldsForTable, nextField, reducePasswordInput } from "./interactions.js";
import { getLayoutMode } from "./layout.js";
import { messages } from "./messages.js";
import {
  clearSensitiveState,
  createInitialState,
  previewSteps,
  reduceState,
  type EditableField,
  type OperationKey,
} from "./state.js";
import { theme } from "./theme.js";

type Overlay = "confirm" | "help" | "preview" | "results" | undefined;
type StartupStatus = "blocked" | "loading" | "ready";

interface AppProps {
  readonly apply?: typeof applyConfiguration;
  readonly inspect?: typeof inspectSystem;
}

/** Superfície administrativa OpenTUI com inspeção obrigatória antes da interação. */
export function App(props: AppProps = {}) {
  const renderer = useRenderer();
  const dimensions = useTerminalDimensions();
  const [state, setState] = createSignal(createInitialState());
  const [activeField, setActiveField] = createSignal<EditableField>();
  const [overlay, setOverlay] = createSignal<Overlay>();
  const [result, setResult] = createSignal<ApplyResult>();
  const [feedback, setFeedback] = createSignal<string>();
  const [applying, setApplying] = createSignal(false);
  const [startupStatus, setStartupStatus] = createSignal<StartupStatus>("loading");
  const [startupError, setStartupError] = createSignal<string>();
  let workspace: ScrollBoxRenderable | undefined;

  const selected = () => state().selectedOperation;
  const compact = () => getLayoutMode(dimensions().width) !== "wide";
  const interactive = () => startupStatus() === "ready" && !applying();
  const inspectedHostname = () => state().system?.hostname ?? messages.app.inspectionLoading;
  const tableFields = () => fieldsForTable(state().configuration, state().system);

  onMount(() => {
    void (props.inspect ?? inspectSystem)().then(
      (inspection) => {
        if (inspection.status === "failed") {
          setStartupError(messages.app.inspectionFailed);
          setStartupStatus("blocked");
          return;
        }

        setState((current) =>
          reduceState(current, { system: inspection.system, type: "set-system" }),
        );
        if (!inspection.system.elevated) {
          setStartupError(messages.app.administratorRequired);
          setStartupStatus("blocked");
          return;
        }

        setStartupStatus("ready");
      },
      () => {
        setStartupError(messages.app.inspectionFailed);
        setStartupStatus("blocked");
      },
    );
  });

  useKeyboard((key) => {
    if (startupStatus() !== "ready") {
      if (startupStatus() === "blocked" && key.name === "return") {
        renderer.destroy();
      }
      return;
    }
    if (applying()) {
      return;
    }

    const activeOverlay = overlay();
    if (key.name === "escape" && activeOverlay !== undefined) {
      setOverlay(undefined);
      return;
    }
    if (activeOverlay !== undefined) {
      if (key.name === "return" || key.name === "space") {
        switch (activeOverlay) {
          case "preview":
            setOverlay("confirm");
            break;
          case "confirm":
            apply();
            break;
          case "help":
          case "results":
            setOverlay(undefined);
            break;
        }
      }
      return;
    }

    const field = activeField();
    if (field !== undefined) {
      const current = readFieldValue(field);
      const next = reducePasswordInput(current, key);
      if (next !== current) {
        updateField(field, next);
        return;
      }
    }

    if (key.name === "escape") {
      if (field !== undefined) {
        setActiveField(undefined);
      } else {
        renderer.destroy();
      }
      return;
    }
    if (key.name === "tab") {
      focusField(
        nextField(
          tableFields().map((row) => row.field),
          field,
          key.shift ? -1 : 1,
        ),
      );
      return;
    }
    if (key.name === "up") {
      focusField(
        nextField(
          tableFields().map((row) => row.field),
          field,
          -1,
        ),
      );
      return;
    }
    if (key.name === "down") {
      focusField(
        nextField(
          tableFields().map((row) => row.field),
          field,
          1,
        ),
      );
      return;
    }
    if (field !== undefined) {
      return;
    }
    if (key.name === "space" || key.name === "return") {
      toggleOperation(selected());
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
    if (key.name === "q") {
      renderer.destroy();
    }
  });

  function toggleOperation(operation: OperationKey): void {
    if (interactive()) {
      setState((current) => reduceState(current, { operation, type: "toggle-operation" }));
    }
  }

  function focusField(field: EditableField | undefined): void {
    if (!interactive() || field === undefined) {
      return;
    }
    const operation = tableFields().find((row) => row.field === field)?.operation;
    if (operation === undefined) {
      return;
    }
    setState((current) => reduceState(current, { operation, type: "select-operation" }));
    setActiveField(field);
    queueMicrotask(() => workspace?.scrollChildIntoView(`field-${field}`));
  }

  function updateField(field: EditableField, value: string): void {
    if (interactive()) {
      setState((current) => reduceState(current, { field, type: "set-field", value }));
    }
  }

  function readFieldValue(field: EditableField): string {
    const configuration = state().configuration;
    switch (field) {
      case "hostname.name":
        return configuration.hostname.name ?? "";
      case "localPassword.password":
        return configuration.localPassword.password ?? "";
      case "localPassword.username":
        return configuration.localPassword.username ?? "";
      case "membership.currentDomainCredential.password":
        return configuration.membership.currentDomainCredential?.password ?? "";
      case "membership.currentDomainCredential.username":
        return configuration.membership.currentDomainCredential?.username ?? "";
      case "membership.destinationCredential.password":
        return configuration.membership.destinationCredential?.password ?? "";
      case "membership.destinationCredential.username":
        return configuration.membership.destinationCredential?.username ?? "";
      case "membership.target.name":
        return configuration.membership.target.name;
      case "standardUser.fullName":
        return configuration.standardUser.fullName ?? "";
      case "standardUser.password":
        return configuration.standardUser.password ?? "";
      case "standardUser.username":
        return configuration.standardUser.username ?? "";
    }
  }

  function openPreview(): void {
    if (!interactive()) {
      return;
    }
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
    if (!interactive()) {
      return;
    }
    setApplying(true);
    void (props.apply ?? applyConfiguration)(state().configuration).then((nextResult) => {
      setApplying(false);
      setResult(nextResult);
      setState(clearSensitiveState);
      setActiveField(undefined);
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
      <scrollbox
        height={Math.max(dimensions().height - 6, 1)}
        ref={(node) => {
          workspace = node;
        }}
        scrollbarOptions={{
          trackOptions: { backgroundColor: theme.panelDark, foregroundColor: theme.border },
        }}
        verticalScrollbarOptions={{
          trackOptions: { backgroundColor: theme.panelDark, foregroundColor: theme.cyan },
        }}
        viewportCulling
      >
        <FieldTable
          activeField={activeField()}
          compact={compact()}
          configuration={state().configuration}
          interactive={interactive()}
          onFocusField={focusField}
          onToggle={toggleOperation}
          system={state().system}
          terminalWidth={dimensions().width}
        />
        <Show when={feedback() !== undefined}>
          <box backgroundColor={theme.background} padding={1} width="100%">
            <text fg={theme.warning}>{feedback()}</text>
          </box>
        </Show>
      </scrollbox>
      <box backgroundColor={theme.background} height={1} paddingLeft={1} width="100%">
        <text fg={theme.purple}>{messages.app.order}</text>
      </box>
      <box backgroundColor={theme.panelDark} flexDirection="column" height={3} width="100%">
        <box alignItems="center" flexDirection="row" height={1} width="100%">
          <FooterCommand label="A  REVISAR PLANO" onPress={openPreview} />
          <FooterCommand label="H  AJUDA" onPress={() => interactive() && setOverlay("help")} />
          <FooterCommand label="Q  SAIR" onPress={() => interactive() && renderer.destroy()} />
        </box>
        <box height={1} paddingLeft={1} width="100%">
          <text fg={theme.border}>
            {compact() ? messages.hints.footerCompact : messages.hints.footerWide}
          </text>
        </box>
      </box>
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
          details={state().system === undefined ? undefined : messages.app.administratorRestart}
          message={startupError() ?? messages.app.inspectionFailed}
          title={
            state().system === undefined
              ? messages.titles.inspection
              : messages.titles.administrator
          }
          onClose={() => renderer.destroy()}
        />
      </Show>
    </box>
  );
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
