import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const out = resolve(root, "web/src/generated");
mkdirSync(out, { recursive: true });
function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.error)
    throw new Error(`Cannot run ${command}: ${result.error.message}`);
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run("cargo", [
  "build",
  "--locked",
  "--release",
  "--target",
  "wasm32-unknown-unknown",
  "-p",
  "mcguide-wasm",
]);
const local = resolve(root, ".tools/bin/wasm-bindgen");
run(existsSync(local) ? local : "wasm-bindgen", [
  resolve(root, "target/wasm32-unknown-unknown/release/mcguide_wasm.wasm"),
  "--target",
  "web",
  "--out-dir",
  out,
]);
