import { Button } from "@tuiparts/solid";
import type { JSX } from "solid-js";

import { theme } from "../theme.js";

interface TuiButtonProps {
  readonly accent?: "danger" | "primary" | "secondary";
  readonly children: JSX.Element;
  readonly onPress: () => void;
}

/** Apresentação compartilhada sobre o primitivo Button do Tuiparts. */
export function TuiButton(props: TuiButtonProps) {
  const color =
    props.accent === "danger"
      ? theme.danger
      : props.accent === "primary"
        ? theme.cyan
        : theme.foreground;
  return (
    <Button
      backgroundColor={theme.panelDark}
      border
      borderColor={color}
      onPress={props.onPress}
      paddingLeft={1}
      paddingRight={1}
    >
      {props.children}
    </Button>
  );
}
