import { render } from "@opentui/solid";

import { App } from "./app.js";
import { prepareStartup } from "./launch.js";

const startup = await prepareStartup();

if (startup.status !== "relaunched") {
  void render(() => <App startup={startup} />, {
    autoFocus: true,
    enableMouseMovement: true,
    exitOnCtrlC: false,
    targetFps: 30,
    useMouse: true,
  });
}
