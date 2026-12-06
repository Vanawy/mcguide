import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Worker as NodeWorker } from "node:worker_threads";
import ts from "typescript";
import { initSync } from "../src/generated/mcguide_wasm.js";

// Run the actual production worker modules against real WASM. This adapter only
// supplies browser Worker ports/module URLs; it does not emulate DOM or rendering.
const wasmURL = new URL("../src/generated/mcguide_wasm.js", import.meta.url);
const workerURL = new URL("../src/core.worker.ts", import.meta.url);
const wasmBytes = await readFile(
  new URL("../src/generated/mcguide_wasm_bg.wasm", import.meta.url),
);
initSync({ module: wasmBytes });
const transpile = (source) =>
  ts.transpileModule(source, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  }).outputText;
const moduleURL = (source) =>
  `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
const workerBootstrap = `
const { parentPort, workerData } = require("node:worker_threads");
(async () => {
  const { initSync } = await import(workerData.wasmURL);
  initSync({ module: workerData.wasmBytes });
  globalThis.self = { postMessage: data => parentPort.postMessage(data) };
  await import(workerData.moduleURL);
  parentPort.on("message", data => self.onmessage({data}));
})();
`;
const workerSource = transpile(await readFile(workerURL, "utf8")).replace(
  '"./generated/mcguide_wasm"',
  JSON.stringify(wasmURL.href),
);
const live = new Set();
globalThis.Worker = class {
  constructor(url) {
    assert.equal(url.href, workerURL.href);
    this.worker = new NodeWorker(workerBootstrap, {
      eval: true,
      workerData: {
        moduleURL: moduleURL(workerSource),
        wasmURL: wasmURL.href,
        wasmBytes,
      },
    });
    live.add(this);
    this.worker.on("message", (data) => this.onmessage?.({ data }));
    this.worker.on("error", (error) => this.onerror?.(error));
  }
  postMessage(data) {
    this.worker.postMessage(data);
  }
  terminate() {
    live.delete(this);
    void this.worker.terminate();
  }
};
const coreSource = transpile(
  await readFile(new URL("../src/core.ts", import.meta.url), "utf8"),
)
  .replace('"./generated/mcguide_wasm"', JSON.stringify(wasmURL.href))
  .replace(
    'new URL("./core.worker.ts", import.meta.url)',
    `new URL(${JSON.stringify(workerURL.href)})`,
  );
const { initializeCore } = await import(moduleURL(coreSource));
const core = await initializeCore();
const source =
  "mcguide 2\nminecraft: 26.3\nbegin\n+ placeholder:deck @ 0,0,0..2,0,0\nend";
try {
  const first = core.prepare(source);
  assert.equal((await first.result).compilation.guide.steps[0].added.length, 3);
  first.activate();
  assert.equal((await core.select(0)).blocks.length, 3);
  assert.equal(
    (await core.resources({ "placeholder:deck": { kind: "none" } }, true)).rows
      .length,
    0,
  );

  const rejected = core.prepare(source.replace("placeholder:deck", "unknown"));
  assert.equal((await rejected.result).compilation.guide, null);
  rejected.cancel();
  assert.equal((await core.preview(0)).blocks.length, 3);

  const candidate = core.prepare(source.replace("0,0,0..2,0,0", "5,0,0"));
  await candidate.result;
  assert.equal((await candidate.select(0)).blocks.length, 1);
  assert.equal(
    (await core.select(0)).blocks.length,
    3,
    "Candidate validation/select must not mutate active world",
  );
  candidate.activate();
  assert.equal((await core.select(0)).blocks.length, 1);

  const migrated = core.prepare(
    "mcguide 1\r\nminecraft: 26.3\r\nbegin\r\ndescription: Literal @1,2,3\r\nend",
    100000,
    true,
  );
  const migration = await migrated.result;
  assert.ok(migration.source.includes("\\@1,2,3"));
  assert.ok(!migration.source.includes("\r"));
  migrated.cancel();
  await assert.rejects(migrated.select(0), { name: "AbortError" });
  assert.equal((await core.select(0)).blocks.length, 1);

  const canceled = core.prepare(source);
  canceled.cancel();
  await assert.rejects(canceled.result, { name: "AbortError" });
  assert.equal((await core.select(0)).blocks.length, 1);
  console.log(
    "Worker contract passed: isolated candidates, explicit activation, migration, resources, cancellation, active-world retention.",
  );
} finally {
  core.clear();
  for (const worker of live) worker.terminate();
}
