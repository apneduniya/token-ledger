// Fresh clones have no collected data yet; write an empty dataset so the site still builds.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
const path = new URL("../src/data/usage.json", import.meta.url);
if (!existsSync(path)) {
  mkdirSync(new URL("../src/data/", import.meta.url), { recursive: true });
  writeFileSync(path, JSON.stringify({ version: 1, generatedAt: new Date().toISOString(), tzOffsetMin: 330, rows: [], sessionsPerDay: [], sessionWindows: {}, unpriced: [] }));
  console.log("ensure-data: wrote empty src/data/usage.json (run scripts/refresh.sh --no-deploy for real data)");
}
