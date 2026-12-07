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
  const hiddenChoices = { "placeholder:deck": { kind: "none" } };
  const hidden = await core.select(0, hiddenChoices);
  assert.equal(
    hidden.blocks.length,
    0,
    "Worker resolves None before returning geometry",
  );
  assert.equal(
    hidden.choices,
    hiddenChoices,
    "Bridge retains requested-choice identity for freshness checks",
  );
  assert.equal(hidden.changes[0].id, "placeholder:deck");
  assert.equal(
    hidden.changes[0].count,
    3,
    "Hidden cells retain authored material-operation counts",
  );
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

  const excludedSource =
    source.replace("begin\n", "begin\nexclude-materials: true\n") +
    "\nbegin\n- placeholder:deck @ 0,0,0..2,0,0\n+ stone @ 0,1,0..2,1,0\nend";
  const excluded = core.prepare(excludedSource);
  assert.equal(
    (await excluded.result).compilation.guide.steps[0].exclude_materials,
    true,
  );
  excluded.activate();
  const supply = await core.resources({}, true);
  assert.equal(supply.rows[0].quantity, 3);
  assert.equal(supply.incomplete, true);
  assert.deepEqual(supply.unassigned_supplies, [
    { id: "placeholder:deck", label: "Deck" },
  ]);
  const reused = await core.resources(
    {
      "placeholder:deck": {
        kind: "block",
        state: { id: "minecraft:stone", properties: {} },
      },
    },
    true,
  );
  assert.equal(reused.rows.length, 0);
  assert.equal(reused.incomplete, false);
  assert.equal((await core.select(0)).changes[0].count, 3);
  assert.equal((await core.select(1)).blocks.length, 3);
  assert.equal(
    (await core.select(0)).blocks.length,
    3,
    "Exclusion leaves reversible replay intact",
  );

  const wires = core.prepare(
    "mcguide 2\nminecraft: 26.3\nbegin\n+ redstone_wire[power=1] @ 0,0,0\n+ redstone_wire[power=4] @ 0,0,-1\n+ placeholder:neighbor @ 1,0,0\nend\nbegin\n- redstone_wire @ 0,0,0;0,0,-1\n- placeholder:neighbor @ 1,0,0\nend",
  );
  await wires.result;
  wires.activate();
  const choices = {
    "placeholder:neighbor": {
      kind: "block",
      state: { id: "minecraft:redstone_wire", properties: {} },
    },
  };
  const connected = await core.select(0, choices);
  const origin = connected.blocks.find((block) => block.pos.join() === "0,0,0");
  assert.equal(origin.state.properties.east, "side");
  assert.equal(origin.state.properties.north, "side");
  assert.equal(origin.state.properties.south, "none");
  assert.equal(
    connected.changes.find((row) => row.id === "minecraft:redstone_wire").count,
    2,
  );
  const ghost = await core.preview(1, choices);
  assert.equal(ghost.blocks.length, 0);
  assert.equal(
    ghost.removed.find((block) => block.pos.join() === "0,0,0").state.properties
      .east,
    "side",
  );
  assert.deepEqual((await core.select(0, choices)).blocks, connected.blocks);
  await assert.rejects(
    core.preview(1, {
      "placeholder:neighbor": {
        kind: "block",
        state: { id: "minecraft:not_a_block", properties: {} },
      },
    }),
  );
  assert.deepEqual((await core.select(0, choices)).blocks, connected.blocks);

  // The actual worker processes a target-sized automatic scene while the caller
  // event loop keeps running; this is a threading check, not a timing guarantee.
  const large = core.prepare(
    "mcguide 2\nminecraft: 26.3\nbegin\n+ redstone_wire @ 0,0,0..99999,0,0\nend",
  );
  await large.result;
  large.activate();
  let heartbeats = 0;
  const heartbeat = setInterval(() => heartbeats++, 1);
  const started = performance.now();
  let projected;
  try {
    projected = await core.select(0);
  } finally {
    clearInterval(heartbeat);
  }
  assert.equal(projected.blocks.length, 100000);
  assert.ok(
    heartbeats > 1,
    "Scene projection must leave the caller event loop responsive",
  );
  console.log(
    `100k-wire worker projection: ${Math.round(performance.now() - started)} ms wall time; ${heartbeats} caller heartbeats.`,
  );
  console.log(
    "Worker contract passed: isolated candidates, migration, resources, cancellation, Rust material grouping, reader choices/connections/ghosts, and target-sized background projection.",
  );
} finally {
  core.clear();
  for (const worker of live) worker.terminate();
}
