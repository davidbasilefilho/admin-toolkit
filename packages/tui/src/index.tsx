import { render } from "@opentui/solid";

import { App } from "./app.js";

void render(() => <App />, {
  autoFocus: true,
  enableMouseMovement: true,
  exitOnCtrlC: false,
  targetFps: 30,
  useMouse: true,
});
