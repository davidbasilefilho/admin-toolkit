import type { ApplyResult, OperationId } from "@admin-toolkit/core";
import type { JSX } from "solid-js";

import { messages, operationText } from "../messages.js";
import { theme } from "../theme.js";
import { ActionButton } from "./primitives.js";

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

/** Janela de confirmação final antes de executar operações administrativas. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  return (
    <Dialog title={messages.titles.confirm}>
      <text fg={theme.warning}>{messages.warnings.confirm}</text>
      <box flexDirection="row" gap={1}>
        <ActionButton label={messages.actions.cancel} onPress={props.onCancel} />
        <ActionButton
          accent="primary"
          label={messages.actions.confirm}
          onPress={props.onConfirm}
          selected
        />
      </box>
    </Dialog>
  );
}

/** Janela que apresenta todos os atalhos disponíveis. */
export function HelpDialog(props: HelpDialogProps) {
  return (
    <Dialog title={messages.titles.help}>
      {messages.help.map((line) => (
        <text fg={theme.foreground}>{line}</text>
      ))}
      <ActionButton label={messages.actions.close} onPress={props.onClose} selected />
    </Dialog>
  );
}

/** Janela de revisão que mantém a ordem de execução fornecida pelo core. */
export function PreviewDialog(props: PreviewDialogProps) {
  return (
    <Dialog title={messages.titles.preview}>
      {props.steps.map((step, index) => (
        <text fg={theme.foreground}>{`${index + 1}. ${step.label}`}</text>
      ))}
      <box flexDirection="row" gap={1}>
        <ActionButton label={messages.actions.cancel} onPress={props.onCancel} />
        <ActionButton
          accent="primary"
          label={messages.actions.confirm}
          onPress={props.onConfirm}
          selected
        />
      </box>
    </Dialog>
  );
}

/** Janela de conclusão que relata cada operação sem expor credenciais. */
export function ResultDialog(props: ResultDialogProps) {
  if (props.result === undefined) {
    return null;
  }
  const result = props.result;
  const succeeded = () => result.status === "completed";
  const executed = () => result.executed;
  return (
    <Dialog title={messages.results.title}>
      <text fg={succeeded() ? theme.success : theme.danger}>
        {succeeded() ? messages.results.completed : messages.results.failed}
      </text>
      {executed().map((id) => (
        <text fg={theme.success}>{`✓ ${operationText(id).title}: ${messages.status.success}`}</text>
      ))}
      {result.status === "failed" ? <text fg={theme.danger}>{result.error.message}</text> : null}
      {result.status === "completed" && result.restartRequired ? (
        <text fg={theme.warning}>{messages.app.restartNotice}</text>
      ) : null}
      <ActionButton label={messages.actions.close} onPress={props.onClose} selected />
    </Dialog>
  );
}

/** Diálogo bloqueante exibido quando a inspeção inicial impede o uso da interface. */
export function StartupDialog(props: StartupDialogProps) {
  return (
    <box
      alignItems="center"
      backgroundColor={theme.background}
      flexDirection="column"
      height="100%"
      justifyContent="center"
      position="absolute"
      width="100%"
    >
      <Dialog accent={theme.danger} title={props.title}>
        <text fg={theme.danger}>{props.message}</text>
        {props.details === undefined ? null : <text fg={theme.foreground}>{props.details}</text>}
        <ActionButton
          accent="danger"
          label={messages.actions.closeAdministrator}
          onPress={props.onClose}
          selected
        />
      </Dialog>
    </box>
  );
}

function Dialog(props: {
  readonly accent?: string;
  readonly children: JSX.Element;
  readonly title: string;
}) {
  return (
    <box
      backgroundColor={theme.panelDark}
      border
      borderColor={props.accent ?? theme.cyan}
      flexDirection="column"
      gap={1}
      left="14%"
      padding={1}
      position="absolute"
      top="20%"
      width="72%"
    >
      <text fg={props.accent ?? theme.cyan}>{props.title}</text>
      {props.children}
    </box>
  );
}
