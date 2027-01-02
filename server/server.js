import { createApp } from "./src/app.js";
import { getConfig, validateRequiredEnv } from "./src/config/env.js";

try {
  validateRequiredEnv();
} catch (err) {
  // Logs variable names only — never secret values or request data.
  console.error(err.message);
  process.exit(1);
}

const config = getConfig();
const app = createApp(config);

app.listen(config.port, () => {
  console.log(`BriefReady server listening on port ${config.port}`);
});
