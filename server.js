import "dotenv/config";
import { createProvider } from "./src/providers.js";
import { createApp } from "./src/app.js";

const port = Number(process.env.PORT) || 3000;

let provider;
try {
  provider = createProvider();
} catch (err) {
  console.error(`\nSetup problem: ${err.message}\n`);
  process.exit(1);
}

createApp(provider).listen(port, () => {
  console.log(`StudyBuddy running at http://localhost:${port}`);
  console.log(`Provider: ${provider.name} (${provider.model})`);
});
