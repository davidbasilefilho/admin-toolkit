import { useRenderer } from "@opentui/solid";
import { createSignal } from "solid-js";

import { theme } from "../theme.js";

interface ActionButtonProps {
  readonly accent?: "danger" | "primary" | "secondary";
  readonly label: string;
  readonly onPress: () => void;
  readonly selected?: boolean;
}

interface FormFieldProps {
  readonly active: boolean;
  readonly label: string;
  readonly onFocus: () => void;
  readonly onValueChange: (value: string) => void;
  readonly placeholder: string;
  readonly value: string;
}

interface PasswordFieldProps {
  readonly active: boolean;
  readonly label: string;
  readonly onFocus: () => void;
  readonly placeholder: string;
  readonly value: string;
}

interface FooterCommandProps {
  readonly label: string;
  readonly onPress: () => void;
}

/** Botão terminal reutilizável com estado visual de foco e clique. */
export function ActionButton(props: ActionButtonProps) {
  const renderer = useRenderer();
  const [hovered, setHovered] = createSignal(false);
  const color = () => {
    if (props.accent === "danger") {
      return theme.danger;
    }
    if (props.accent === "primary") {
      return theme.cyan;
    }
    return theme.foreground;
  };

  return (
    <box
      backgroundColor={props.selected || hovered() ? theme.panelSelected : theme.panelDark}
      border
      borderColor={props.selected ? color() : theme.border}
      height={3}
      justifyContent="center"
      onMouseDown={props.onPress}
      onMouseOut={() => {
        renderer.setMousePointer("default");
        setHovered(false);
      }}
      onMouseOver={() => {
        renderer.setMousePointer("pointer");
        setHovered(true);
      }}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={color()}>{`[ ${props.label} ]`}</text>
    </box>
  );
}

/** Comando compacto do rodapé com ativação equivalente ao atalho de teclado. */
export function FooterCommand(props: FooterCommandProps) {
  const renderer = useRenderer();
  const [hovered, setHovered] = createSignal(false);

  return (
    <box
      backgroundColor={hovered() ? theme.panelSelected : theme.panelDark}
      height={1}
      onMouseDown={props.onPress}
      onMouseOut={() => {
        renderer.setMousePointer("default");
        setHovered(false);
      }}
      onMouseOver={() => {
        renderer.setMousePointer("pointer");
        setHovered(true);
      }}
      paddingLeft={1}
      paddingRight={1}
    >
      <text fg={hovered() ? theme.cyan : theme.muted}>{props.label}</text>
    </box>
  );
}

/** Campo textual controlado que acompanha a seleção de teclado da aplicação. */
export function FormField(props: FormFieldProps) {
  return (
    <box flexDirection="column" gap={0} width="100%">
      <text fg={props.active ? theme.cyan : theme.muted}>{props.label}</text>
      <input
        backgroundColor={theme.panelDark}
        cursorColor={theme.cyan}
        focused={props.active}
        focusedBackgroundColor={theme.panelSelected}
        onInput={props.onValueChange}
        onMouseDown={props.onFocus}
        placeholder={props.placeholder}
        textColor={theme.foreground}
        value={props.value}
        width="100%"
      />
    </box>
  );
}

/** Campo de senha mascarado; o valor real permanece exclusivamente no estado da sessão. */
export function PasswordField(props: PasswordFieldProps) {
  const renderer = useRenderer();
  const value = () =>
    props.value.length === 0 ? props.placeholder : "•".repeat(props.value.length);

  return (
    <box flexDirection="column" gap={0} width="100%">
      <text fg={props.active ? theme.cyan : theme.muted}>{props.label}</text>
      <box
        backgroundColor={props.active ? theme.panelSelected : theme.panelDark}
        border
        borderColor={props.active ? theme.cyan : theme.border}
        height={1}
        onMouseDown={props.onFocus}
        onMouseOut={() => renderer.setMousePointer("default")}
        onMouseOver={() => renderer.setMousePointer("text")}
        paddingLeft={1}
        paddingRight={1}
        width="100%"
      >
        <text fg={props.value.length === 0 ? theme.border : theme.foreground}>{value()}</text>
      </box>
    </box>
  );
}
