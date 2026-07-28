import type {
  ApplyResult,
  OperationId,
  SystemInspection,
  ToolkitConfiguration,
} from "@admin-toolkit/core";
import type { InputRenderable } from "@opentui/core";
import { useKeyboard } from "@opentui/solid";
import { Checkbox, Dialog, Input } from "@tuiparts/solid";
import { createEffect, createSignal, For, Show } from "solid-js";

import { fieldsForOperation, nextField, reducePasswordInput } from "../interactions.js";
import { messages, operationText } from "../messages.js";
import { reduceState, type EditableField, type OperationKey } from "../state.js";
import { theme } from "../theme.js";
import { TuiButton } from "./primitives.js";

interface ConfirmDialogProps {
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

interface HelpDialogProps {
  readonly onClose: () => void;
}

interface PreviewDialogProps {
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
  readonly steps: readonly { readonly id: OperationId; readonly label: string }[];
}

interface ResultDialogProps {
  readonly onClose: () => void;
  readonly result: ApplyResult | undefined;
}

interface StartupDialogProps {
  readonly details: string | undefined;
  readonly message: string;
  readonly onClose: () => void;
  readonly title: string;
}

interface EditorDialogProps {
  readonly configuration: ToolkitConfiguration;
  readonly onCancel: () => void;
  readonly onSave: (configuration: ToolkitConfiguration) => void;
  readonly operation: OperationKey;
  readonly system: SystemInspection | undefined;
}

/** Janela de confirmação final antes de executar operações administrativas. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  return (
    <Modal title={messages.titles.confirm} onClose={props.onCancel}>
      <text fg={theme.warning}>{messages.warnings.confirm}</text>
      <box flexDirection="row" gap={1}>
        <TuiButton onPress={props.onCancel}>
          <text fg={theme.foreground}>{messages.actions.cancel}</text>
        </TuiButton>
        <TuiButton accent="primary" onPress={props.onConfirm}>
          <text fg={theme.cyan}>{messages.actions.confirm}</text>
        </TuiButton>
      </box>
    </Modal>
  );
}

/** Janela que apresenta todos os atalhos disponíveis. */
export function HelpDialog(props: HelpDialogProps) {
  return (
    <Modal title={messages.titles.help} onClose={props.onClose}>
      <For each={messages.help}>{(line) => <text fg={theme.foreground}>{line}</text>}</For>
      <TuiButton accent="primary" onPress={props.onClose}>
        <text fg={theme.cyan}>{messages.actions.close}</text>
      </TuiButton>
    </Modal>
  );
}

/** Janela de revisão que mantém a ordem de execução fornecida pelo core. */
export function PreviewDialog(props: PreviewDialogProps) {
  return (
    <Modal title={messages.titles.preview} onClose={props.onCancel}>
      <For each={props.steps}>
        {(step, index) => <text fg={theme.foreground}>{`${index() + 1}. ${step.label}`}</text>}
      </For>
      <box flexDirection="row" gap={1}>
        <TuiButton onPress={props.onCancel}>
          <text fg={theme.foreground}>{messages.actions.cancel}</text>
        </TuiButton>
        <TuiButton accent="primary" onPress={props.onConfirm}>
          <text fg={theme.cyan}>{messages.actions.confirm}</text>
        </TuiButton>
      </box>
    </Modal>
  );
}

/** Janela de conclusão que relata cada operação sem expor credenciais. */
export function ResultDialog(props: ResultDialogProps) {
  if (props.result === undefined) {
    return null;
  }
  const result = props.result;
  return (
    <Modal title={messages.results.title} onClose={props.onClose}>
      <text fg={result.status === "completed" ? theme.success : theme.danger}>
        {result.status === "completed" ? messages.results.completed : messages.results.failed}
      </text>
      <For each={result.executed}>
        {(id) => (
          <text
            fg={theme.success}
          >{`✓ ${operationText(id).title}: ${messages.status.success}`}</text>
        )}
      </For>
      <Show when={result.status === "failed"}>
        <text fg={theme.danger}>{result.status === "failed" ? result.error.message : ""}</text>
      </Show>
      <Show when={result.status === "completed" && result.restartRequired}>
        <text fg={theme.warning}>{messages.app.restartNotice}</text>
      </Show>
      <TuiButton accent="primary" onPress={props.onClose}>
        <text fg={theme.cyan}>{messages.actions.close}</text>
      </TuiButton>
    </Modal>
  );
}

/** Diálogo bloqueante exibido quando a inicialização impede o uso da interface. */
export function StartupDialog(props: StartupDialogProps) {
  return (
    <Modal accent={theme.danger} title={props.title} onClose={props.onClose}>
      <text fg={theme.danger}>{props.message}</text>
      <Show when={props.details !== undefined}>
        <text fg={theme.foreground}>{props.details}</text>
      </Show>
      <TuiButton accent="danger" onPress={props.onClose}>
        <text fg={theme.danger}>{messages.actions.closeAdministrator}</text>
      </TuiButton>
    </Modal>
  );
}

/** Editor isolado: cancelar ou Esc descarta o rascunho e salvar aplica uma única configuração. */
export function EditorDialog(props: EditorDialogProps) {
  const [draft, setDraft] = createSignal(props.configuration);
  const [activeField, setActiveField] = createSignal<EditableField>();
  const fields = () => fieldsForOperation(props.operation, draft(), props.system);

  useKeyboard((key) => {
    if (key.name === "escape") {
      props.onCancel();
      return;
    }
    if (key.name === "tab") {
      setActiveField((current) => nextField(fields(), current, key.shift ? -1 : 1));
      return;
    }
    const field = activeField();
    if (field === undefined || !isPasswordField(field)) {
      return;
    }
    const value = fieldValue(draft(), field);
    const next = reducePasswordInput(value, key);
    if (next !== value) {
      updateField(field, next);
    }
  });

  function updateField(field: EditableField, value: string): void {
    setDraft(
      (current) =>
        reduceState(
          { configuration: current, selectedOperation: props.operation },
          { field, type: "set-field", value },
        ).configuration,
    );
  }

  function setEnabled(checked: boolean): void {
    setDraft((current) => {
      if (current[props.operation].enabled === checked) {
        return current;
      }
      return reduceState(
        { configuration: current, selectedOperation: props.operation },
        { operation: props.operation, type: "toggle-operation" },
      ).configuration;
    });
  }

  return (
    <Modal
      title={`EDITAR · ${operationText(operationId(props.operation)).title.toLocaleUpperCase("pt-BR")}`}
      onClose={props.onCancel}
    >
      <Checkbox.Root checked={draft()[props.operation].enabled} onCheckedChange={setEnabled}>
        <text fg={draft()[props.operation].enabled ? theme.success : theme.foreground}>
          {draft()[props.operation].enabled ? "[x] Operação ativada" : "[ ] Ativar operação"}
        </text>
      </Checkbox.Root>
      <For each={fields()}>
        {(field) => (
          <EditorField
            active={activeField() === field}
            field={field}
            onFocus={() => setActiveField(field)}
            onValueChange={(value) => updateField(field, value)}
            value={fieldValue(draft(), field)}
          />
        )}
      </For>
      <Show when={fields().some(isPasswordField)}>
        <text fg={theme.border}>{messages.hints.password}</text>
      </Show>
      <box flexDirection="row" gap={1}>
        <TuiButton onPress={props.onCancel}>
          <text fg={theme.foreground}>{messages.actions.cancel}</text>
        </TuiButton>
        <TuiButton accent="primary" onPress={() => props.onSave(draft())}>
          <text fg={theme.cyan}>{messages.actions.save}</text>
        </TuiButton>
      </box>
    </Modal>
  );
}

function EditorField(props: {
  readonly active: boolean;
  readonly field: EditableField;
  readonly onFocus: () => void;
  readonly onValueChange: (value: string) => void;
  readonly value: string;
}) {
  let input: InputRenderable | undefined;
  createEffect(() => {
    if (props.active && !isPasswordField(props.field)) {
      queueMicrotask(() => input?.focus());
    }
  });

  if (isPasswordField(props.field)) {
    return (
      <box flexDirection="column" width="100%">
        <text fg={props.active ? theme.cyan : theme.muted}>{fieldLabel(props.field)}</text>
        <box
          backgroundColor={props.active ? theme.panelSelected : theme.panelDark}
          border={["bottom"]}
          borderColor={props.active ? theme.cyan : theme.border}
          focusable
          focused={props.active}
          height={2}
          onMouseDown={props.onFocus}
          paddingLeft={1}
          width="100%"
        >
          <text fg={theme.foreground}>
            {props.value.length === 0
              ? messages.placeholders.password
              : "•".repeat(props.value.length)}
          </text>
        </box>
      </box>
    );
  }
  return (
    <box flexDirection="column" width="100%">
      <text fg={props.active ? theme.cyan : theme.muted}>{fieldLabel(props.field)}</text>
      <Input
        backgroundColor={theme.panelDark}
        cursorColor={theme.cyan}
        onInput={props.onValueChange}
        onMouseDown={props.onFocus}
        placeholder={fieldPlaceholder(props.field)}
        ref={(node) => {
          input = node;
        }}
        textColor={theme.foreground}
        value={props.value}
        width="100%"
      />
    </box>
  );
}

function Modal(props: {
  readonly accent?: string;
  readonly children: import("solid-js").JSX.Element;
  readonly onClose: () => void;
  readonly title: string;
}) {
  return (
    <Dialog.Root defaultOpen onOpenChange={(open) => !open && props.onClose()}>
      <Dialog.Portal height="100%" left={0} position="absolute" top={0} width="100%">
        <Dialog.Backdrop
          backgroundColor="#000000AA"
          height="100%"
          position="absolute"
          width="100%"
        />
        <Dialog.Popup
          backgroundColor={theme.panelDark}
          border
          borderColor={props.accent ?? theme.cyan}
          flexDirection="column"
          gap={0}
          left="14%"
          padding={1}
          position="absolute"
          top={3}
          width="72%"
        >
          <Dialog.Title content={props.title} fg={props.accent ?? theme.cyan} />
          {props.children}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function fieldLabel(field: EditableField): string {
  switch (field) {
    case "hostname.name":
      return messages.fields.hostname;
    case "localPassword.password":
      return messages.fields.localPassword;
    case "localPassword.username":
      return messages.fields.localUsername;
    case "membership.currentDomainCredential.password":
      return messages.fields.currentDomainPassword;
    case "membership.currentDomainCredential.username":
      return messages.fields.currentDomainUsername;
    case "membership.destinationCredential.password":
      return messages.fields.destinationDomainPassword;
    case "membership.destinationCredential.username":
      return messages.fields.destinationDomainUsername;
    case "membership.target.name":
      return messages.fields.targetDomain;
    case "standardUser.fullName":
      return messages.fields.fullName;
    case "standardUser.password":
      return messages.fields.localPassword;
    case "standardUser.username":
      return messages.fields.localUsername;
  }
}

function fieldPlaceholder(field: EditableField): string {
  if (field === "hostname.name") return messages.placeholders.hostname;
  if (field === "membership.target.name") return messages.placeholders.domain;
  if (field === "standardUser.fullName") return messages.placeholders.fullName;
  return messages.placeholders.username;
}

function fieldValue(configuration: ToolkitConfiguration, field: EditableField): string {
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

function isPasswordField(field: EditableField): boolean {
  return field.endsWith("password");
}

function operationId(operation: OperationKey): OperationId {
  switch (operation) {
    case "hostname":
      return "rename-computer";
    case "membership":
      return "change-membership";
    case "localPassword":
      return "set-local-password";
    case "standardUser":
      return "create-standard-user";
  }
}
