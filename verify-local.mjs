import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const projectDir = process.cwd();
const pkgPath = path.join(projectDir, "package.json");

if (!fs.existsSync(pkgPath)) {
  console.error(`No package.json found in ${projectDir}`);
  process.exit(1);
}

const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
const scripts = pkg.scripts ?? {};

const candidateScripts = ["lint", "typecheck", "check", "test", "build"];
const requested = process.argv.slice(2);
const scriptsToRun =
  requested.length > 0
    ? requested
    : candidateScripts.filter((name) => Boolean(scripts[name]));

if (scriptsToRun.length === 0) {
  console.log("Available scripts in package.json:");
  console.log(Object.keys(scripts).length ? Object.keys(scripts).join(", ") : "(none)");
  console.log("Pass script names as arguments, e.g.: node verify-local.mjs test build");
  process.exit(0);
}

console.log(`Project: ${pkg.name ?? path.basename(projectDir)}`);
console.log(`Running scripts: ${scriptsToRun.join(" -> ")}\n`);

for (const scriptName of scriptsToRun) {
  if (!scripts[scriptName]) {
    console.error(`Missing script "${scriptName}" in package.json`);
    process.exit(1);
  }

  console.log(`=== npm run ${scriptName} ===`);
  const result = spawnSync("npm", ["run", scriptName], {
    stdio: "inherit",
    shell: false,
  });

  if (result.error) {
    console.error(`Failed to start npm run ${scriptName}:`, result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    console.error(`\n[FAILED] "${scriptName}" exited with code ${result.status}`);
    process.exit(result.status ?? 1);
  }

  console.log(`[PASSED] "${scriptName}"\n`);
}

console.log("All local verification checks passed.");
