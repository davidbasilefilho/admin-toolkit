import type { SystemInspection, ToolkitConfiguration } from "@admin-toolkit/core";
import { useRenderer } from "@opentui/solid";
import { createSignal, For, Show } from "solid-js";

import { fieldsForTable } from "../interactions.js";
import { messages } from "../messages.js";
import type { EditableField, OperationKey } from "../state.js";
import { theme } from "../theme.js";

interface FieldTableProps {
  readonly activeField: EditableField | undefined;
  readonly compact: boolean;
  readonly configuration: ToolkitConfiguration;
  readonly interactive: boolean;
  readonly onFocusField: (field: EditableField) => void;
  readonly onToggle: (operation: OperationKey) => void;
  readonly system: SystemInspection | undefined;
  readonly terminalWidth: number;
}

const passwordFields = new Set<EditableField>([
  "localPassword.password",
  "membership.currentDomainCredential.password",
  "membership.destinationCredential.password",
  "standardUser.password",
]);

const operationMessages = {
  hostname: "rename-computer",
  localPassword: "set-local-password",
  membership: "change-membership",
  standardUser: "create-standard-user",
} as const;

/** Tabela única de campos administrativos com seleção e edição contextual. */
export function FieldTable(props: FieldTableProps) {
  const renderer = useRenderer();
  const [hovered, setHovered] = createSignal<EditableField>();
  const rows = () => fieldsForTable(props.configuration, props.system);
  const narrow = () => props.terminalWidth < 72;
  const activeWidth = () => (narrow() ? 7 : props.compact ? 9 : 10);
  const fieldWidth = () => (narrow() ? 20 : props.compact ? 28 : 34);
  const statusWidth = () => (narrow() ? 10 : 12);

  function resetPointer(): void {
    renderer.setMousePointer("default");
    setHovered(undefined);
  }

  function toggle(operation: OperationKey, event: { stopPropagation: () => void }): void {
    event.stopPropagation();
    if (props.interactive) {
      props.onToggle(operation);
    }
  }

  return (
    <box flexDirection="column" width="100%">
      <TableHeader compact={props.compact} narrow={narrow()} />
      <For each={rows()}>
        {(row, index) => {
          const selected = () => props.activeField === row.field;
          const enabled = () => props.configuration[row.operation].enabled;
          const groupStart = () =>
            index() === 0 || rows()[index() - 1]?.operation !== row.operation;
          const background = () => {
            if (selected()) {
              return theme.panelSelected;
            }
            if (hovered() === row.field) {
              return theme.panel;
            }
            return index() % 2 === 0 ? theme.panelDark : theme.panelAlternate;
          };

          return (
            <>
              <Show when={groupStart()}>
                <box backgroundColor={theme.background} height={1} paddingLeft={1} width="100%">
                  <text fg={theme.purple} truncate wrapMode="none">
                    {operationText(row.operation)}
                  </text>
                </box>
              </Show>
              <box
                backgroundColor={background()}
                flexDirection="row"
                height={1}
                id={`field-${row.field}`}
                onMouseDown={() => props.interactive && props.onFocusField(row.field)}
                onMouseOut={resetPointer}
                onMouseOver={() => {
                  renderer.setMousePointer("pointer");
                  setHovered(row.field);
                }}
                width="100%"
              >
                <Cell width={3}>{index() + 1}</Cell>
                <ToggleCell
                  background={background()}
                  enabled={enabled()}
                  onToggle={(event) => toggle(row.operation, event)}
                  selected={selected()}
                  width={activeWidth()}
                />
                <Show when={!props.compact}>
                  <Cell width={31}>{operationText(row.operation)}</Cell>
                </Show>
                <Cell width={fieldWidth()}>{fieldLabel(row.field)}</Cell>
                <Show when={!props.compact}>
                  <Cell muted width={25}>
                    {currentValue(row.field, props.system)}
                  </Cell>
                </Show>
                <NewValueCell
                  field={row.field}
                  value={valueForField(row.field, props.configuration)}
                />
                <StatusCell enabled={enabled()} selected={selected()} width={statusWidth()} />
              </box>
            </>
          );
        }}
      </For>
      <AccountTypeRow
        compact={props.compact}
        enabled={props.configuration.standardUser.enabled}
        index={rows().length}
        interactive={props.interactive}
        narrow={narrow()}
        onToggle={(event) => toggle("standardUser", event)}
      />
    </box>
  );
}

function TableHeader(props: { readonly compact: boolean; readonly narrow: boolean }) {
  return (
    <box backgroundColor={theme.panelDark} flexDirection="row" height={1} width="100%">
      <HeaderCell width={3}>#</HeaderCell>
      <HeaderCell width={props.narrow ? 7 : props.compact ? 9 : 10}>ATIVA</HeaderCell>
      <Show when={!props.compact}>
        <HeaderCell width={31}>OPERAÇÃO</HeaderCell>
      </Show>
      <HeaderCell width={props.narrow ? 20 : props.compact ? 28 : 34}>CAMPO</HeaderCell>
      <Show when={!props.compact}>
        <HeaderCell width={25}>VALOR ATUAL</HeaderCell>
      </Show>
      <HeaderCell grow>NOVO VALOR</HeaderCell>
      <HeaderCell width={props.narrow ? 10 : 12}>ESTADO</HeaderCell>
    </box>
  );
}

function HeaderCell(
  props:
    | { readonly children: string; readonly grow: true }
    | { readonly children: string; readonly grow?: false; readonly width: number },
) {
  return props.grow ? (
    <box flexGrow={1} justifyContent="center">
      <text fg={theme.border} truncate wrapMode="none">
        {props.children}
      </text>
    </box>
  ) : (
    <box justifyContent="center" width={props.width}>
      <text fg={theme.border} truncate wrapMode="none">
        {props.children}
      </text>
    </box>
  );
}

function Cell(props: {
  readonly children: string | number;
  readonly muted?: boolean;
  readonly width: number;
}) {
  return (
    <box justifyContent="center" paddingLeft={1} width={props.width}>
      <text fg={props.muted ? theme.muted : theme.foreground} truncate wrapMode="none">
        {props.children}
      </text>
    </box>
  );
}

function ToggleCell(props: {
  readonly background: string;
  readonly enabled: boolean;
  readonly onToggle: (event: { stopPropagation: () => void }) => void;
  readonly selected: boolean;
  readonly width: number;
}) {
  return (
    <box
      alignItems="center"
      backgroundColor={props.selected ? theme.panelSelected : props.background}
      justifyContent="center"
      onMouseDown={props.onToggle}
      width={props.width}
    >
      <text fg={props.enabled ? theme.success : theme.border} truncate wrapMode="none">
        {props.enabled ? "[x]" : "[ ]"}
      </text>
    </box>
  );
}

function AccountTypeRow(props: {
  readonly compact: boolean;
  readonly enabled: boolean;
  readonly index: number;
  readonly interactive: boolean;
  readonly narrow: boolean;
  readonly onToggle: (event: { stopPropagation: () => void }) => void;
}) {
  const background = props.index % 2 === 0 ? theme.panelDark : theme.panelAlternate;
  const activeWidth = props.narrow ? 7 : props.compact ? 9 : 10;
  const fieldWidth = props.narrow ? 20 : props.compact ? 28 : 34;
  const statusWidth = props.narrow ? 10 : 12;
  return (
    <box backgroundColor={background} flexDirection="row" height={1} width="100%">
      <Cell width={3}>{props.index + 1}</Cell>
      <ToggleCell
        background={background}
        enabled={props.enabled}
        onToggle={(event) => props.interactive && props.onToggle(event)}
        selected={false}
        width={activeWidth}
      />
      <Show when={!props.compact}>
        <Cell width={31}>{operationText("standardUser")}</Cell>
      </Show>
      <Cell width={fieldWidth}>{messages.fields.accountType}</Cell>
      <Show when={!props.compact}>
        <Cell muted width={25}>
          {messages.values.standardAccount}
        </Cell>
      </Show>
      <GrowCell>{messages.values.standardAccount}</GrowCell>
      <StatusCell enabled={props.enabled} selected={false} width={statusWidth} />
    </box>
  );
}

function GrowCell(props: { readonly children: string }) {
  return (
    <box flexGrow={1} justifyContent="center" paddingLeft={1} paddingRight={1}>
      <text fg={theme.foreground} truncate wrapMode="none">
        {props.children}
      </text>
    </box>
  );
}

function NewValueCell(props: { readonly field: EditableField; readonly value: string }) {
  const password = passwordFields.has(props.field);
  const display = () => (props.value.length === 0 ? "—" : "•".repeat(props.value.length));

  return (
    <box flexGrow={1} justifyContent="center" paddingLeft={1} paddingRight={1}>
      <text
        fg={props.value.length === 0 ? theme.border : theme.foreground}
        truncate
        wrapMode="none"
      >
        {password ? display() : props.value.length === 0 ? "—" : props.value}
      </text>
    </box>
  );
}

function StatusCell(props: {
  readonly enabled: boolean;
  readonly selected: boolean;
  readonly width: number;
}) {
  return (
    <box justifyContent="center" width={props.width}>
      <text
        fg={props.selected ? theme.cyan : props.enabled ? theme.success : theme.border}
        truncate
        wrapMode="none"
      >
        {props.selected ? "EDITANDO" : props.enabled ? "PRONTO" : "INATIVA"}
      </text>
    </box>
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

function operationText(operation: OperationKey): string {
  return messages.operations[operationMessages[operation]].title;
}

function currentValue(field: EditableField, system: SystemInspection | undefined): string {
  if (field === "hostname.name") {
    return system?.hostname ?? "—";
  }
  if (field === "membership.target.name") {
    if (system === undefined) {
      return "—";
    }
    return `${system.membership.kind === "domain" ? "domínio" : "grupo"}: ${system.membership.name}`;
  }
  if (passwordFields.has(field)) {
    return "Protegida";
  }
  if (field.startsWith("membership.currentDomainCredential")) {
    return "Domínio atual";
  }
  return "—";
}

function valueForField(field: EditableField, configuration: ToolkitConfiguration): string {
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
