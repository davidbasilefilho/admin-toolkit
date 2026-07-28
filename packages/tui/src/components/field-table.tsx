import type { SystemInspection, ToolkitConfiguration } from "@admin-toolkit/core";
import { useRenderer } from "@opentui/solid";
import { createSignal, For } from "solid-js";

import { operationRows } from "../interactions.js";
import { messages, operationText } from "../messages.js";
import type { OperationKey } from "../state.js";
import { theme } from "../theme.js";

interface FieldTableProps {
  readonly configuration: ToolkitConfiguration;
  readonly interactive: boolean;
  readonly onSelect: (operation: OperationKey) => void;
  readonly selectedOperation: OperationKey;
  readonly system: SystemInspection | undefined;
}

/** Lista compacta das quatro operações administrativas selecionáveis. */
export function FieldTable(props: FieldTableProps) {
  const renderer = useRenderer();
  const [hovered, setHovered] = createSignal<OperationKey>();
  const rows = () => operationRows(props.configuration, props.system);

  return (
    <box flexDirection="column" padding={1} width="100%">
      <text fg={theme.purple}>{messages.sections.operations}</text>
      <For each={rows()}>
        {(row) => {
          const selected = () => props.selectedOperation === row.operation;
          const enabled = () => props.configuration[row.operation].enabled;
          const background = () =>
            selected()
              ? theme.panelSelected
              : hovered() === row.operation
                ? theme.panel
                : theme.panelDark;
          return (
            <box
              backgroundColor={background()}
              border={["bottom"]}
              borderColor={selected() ? theme.cyan : theme.border}
              flexDirection="column"
              height={3}
              onMouseDown={() => props.interactive && props.onSelect(row.operation)}
              onMouseOut={() => {
                renderer.setMousePointer("default");
                setHovered(undefined);
              }}
              onMouseOver={() => {
                renderer.setMousePointer("pointer");
                setHovered(row.operation);
              }}
              paddingLeft={1}
              paddingRight={1}
              width="100%"
            >
              <box flexDirection="row" height={1} width="100%">
                <text fg={selected() ? theme.cyan : theme.border}>{selected() ? "›" : " "}</text>
                <box flexGrow={1} paddingLeft={1}>
                  <text fg={theme.foreground}>
                    {operationText(operationId(row.operation)).title}
                  </text>
                </box>
                <text fg={enabled() ? theme.success : theme.muted}>
                  {enabled() ? messages.status.enabled : messages.status.disabled}
                </text>
              </box>
              <box flexDirection="row" height={1} paddingLeft={2} width="100%">
                <text fg={theme.muted}>{`${messages.sections.details}: ${row.currentValue}`}</text>
                <box flexGrow={1} />
                <text fg={theme.foreground}>{row.summary}</text>
              </box>
            </box>
          );
        }}
      </For>
      <box marginTop={1} paddingLeft={1}>
        <text fg={theme.border}>{messages.hints.editor}</text>
      </box>
    </box>
  );
}

function operationId(operation: OperationKey) {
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
