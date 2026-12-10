import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import ts from "typescript";
import { execFileSync } from "node:child_process";
import { openDraft } from "../src/draft-storage.ts";

const source = process.argv.includes("--baseline")
  ? execFileSync("git", ["show", "HEAD:web/src/main.ts"], { encoding: "utf8" })
  : await readFile(new URL("../src/main.ts", import.meta.url), "utf8");
function section(start, end) {
  const first = source.indexOf(start),
    last = source.indexOf(end, first);
  assert.ok(first >= 0 && last > first, "Draft integration seam moved");
  return source.slice(first, last);
}
const database = new Map();
const persistence = {
  remember: async (key, value) => database.set(key, structuredClone(value)),
  recall: async (key) => structuredClone(database.get(key)),
};
function session(copy) {
  const values = new Map(copy?.values);
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  };
}
async function tab(name, pageSession = session(), locks = navigator.locks) {
  const drafts = await openDraft(persistence, { session: pageSession, locks });
  const context = vm.createContext({
    workspaceId: name,
    inspection: { tool: "navigation" },
    source: name,
    lastValid: name,
    savedSource: name,
    filename: `${name}.mcguide`,
    navigationTarget: name === "alpha" ? 2 : 5,
    choices: {
      "placeholder:roof": { kind: name === "alpha" ? "none" : "unassigned" },
    },
    ...persistence,
    drafts,
  });
  vm.runInContext(
    ts.transpileModule(
      `
    ${section("  function persistDraft()", "  function persistPreferences() {")}
    globalThis.recover = async () => {
      ${section("  const saved = await ", "  const preferences = await ")}
      return saved;
    };
    globalThis.persist = persistDraft;
  `,
      { compilerOptions: { target: ts.ScriptTarget.ES2022 } },
    ).outputText,
    context,
  );
  return { ...context, close: drafts.close, pageSession };
}
let first = await tab("alpha"),
  second = await tab("beta");
await first.persist();
await second.persist();
const firstSession = first.pageSession,
  secondSession = second.pageSession;
first.close();
second.close();
await new Promise(setImmediate);
first = await tab("alpha", firstSession);
second = await tab("beta", secondSession);
const restoredFirst = await first.recover(),
  restoredSecond = await second.recover();
assert.equal(
  restoredFirst.source,
  "alpha",
  "Refreshing the first tab must restore its own guide, not the last guide opened in another tab",
);
assert.equal(restoredSecond.source, "beta");
assert.equal(restoredFirst.step, 2);
assert.equal(restoredSecond.step, 5);
assert.equal(restoredFirst.choices["placeholder:roof"].kind, "none");
assert.equal(restoredSecond.choices["placeholder:roof"].kind, "unassigned");
// Duplicate/Open with opener can copy a session identifier, but not its lock.
const copied = await tab("copy", session(first.pageSession));
assert.equal((await copied.recover()).source, "alpha");
await copied.persist();
assert.equal(
  (await first.recover()).source,
  "alpha",
  "Copied tabs cannot overwrite their original",
);
assert.equal((await copied.recover()).source, "copy");
assert.notEqual(
  copied.pageSession.getItem("mcguide-draft-id"),
  first.pageSession.getItem("mcguide-draft-id"),
);
const records = [...database.keys()].filter((key) =>
  key.startsWith("draft:"),
).length;
for (let index = 0; index < 5; index++) {
  first.close();
  await new Promise(setImmediate);
  first = await tab("alpha", first.pageSession);
  assert.equal((await first.recover()).source, "alpha");
}
assert.equal(
  [...database.keys()].filter((key) => key.startsWith("draft:")).length,
  records,
  "Reloads reuse the same record",
);

// Preserve the old global draft for fresh-tab recovery, without reading it over
// an existing tab's independent snapshot. Large drafts still use IndexedDB.
const fresh = await tab("fresh");
assert.equal((await fresh.recover()).source, "copy");
const big = { source: "x".repeat(6 * 1024 * 1024), step: 7 };
await fresh.drafts.write(big);
assert.equal((await fresh.recover()).source.length, big.source.length);
assert.ok(
  [...fresh.pageSession.values.values()].every((value) => value.length < 100),
  "Session storage holds only the identifier",
);

// A browser without Web Locks uses independent sessionStorage payloads.
const fallbackA = await tab("fallback-a", session(), null),
  fallbackB = await tab("fallback-b", session(), null);
await fallbackA.persist();
await fallbackB.persist();
assert.equal((await fallbackA.recover()).source, "fallback-a");
assert.equal((await fallbackB.recover()).source, "fallback-b");
const fallbackCopy = await tab(
  "fallback-copy",
  session(fallbackA.pageSession),
  null,
);
await fallbackCopy.persist();
assert.equal((await fallbackA.recover()).source, "fallback-a");
const upgraded = await tab("upgraded", fallbackA.pageSession);
assert.equal(
  (await upgraded.recover()).source,
  "fallback-a",
  "Fallback recovery migrates when locks become available",
);
const locklessCopy = await tab(
  "lockless-copy",
  session(first.pageSession),
  null,
);
assert.equal(
  (await locklessCopy.recover()).source,
  "alpha",
  "Loss of lock support reads this tab's scoped record, not another tab's latest guide",
);
await locklessCopy.persist();
assert.equal((await first.recover()).source, "alpha");
const reconnected = await tab("reconnected", locklessCopy.pageSession);
assert.equal((await reconnected.recover()).source, "lockless-copy");

const blocked = session();
blocked.setItem = () => {
  throw new DOMException("Quota reached", "QuotaExceededError");
};
const latestBeforeFailure = database.get("draft");
const blockedStore = await openDraft(persistence, {
  session: blocked,
  locks: undefined,
});
await assert.rejects(
  blockedStore.write({ source: "must not overwrite shared fallback" }),
  { name: "QuotaExceededError" },
);
assert.deepEqual(
  database.get("draft"),
  latestBeforeFailure,
  "A failed tab write must not become a shared-only recovery record",
);

// Serialize writes at the persistence seam; a failed write cannot poison later
// recovery, and a slow earlier write cannot replace a newer snapshot.
let fail = true;
const ordered = await openDraft(
  {
    recall: async () => undefined,
    remember: async (key, value) => {
      if (fail) {
        fail = false;
        throw new Error("Temporary failure");
      }
      if (value.source === "slow")
        await new Promise((resolve) => setTimeout(resolve, 10));
      database.set(key, structuredClone(value));
    },
  },
  { session: session(), locks: navigator.locks },
);
await assert.rejects(ordered.write({ source: "first" }));
await Promise.all([
  ordered.write({ source: "slow" }),
  ordered.write({ source: "newest" }),
]);
assert.equal(database.get("draft").source, "newest");
ordered.close();
await assert.rejects(
  openDraft(persistence, { session: undefined, locks: undefined }).then(
    (store) => store.write({ source: "denied" }),
  ),
  /Save your guide/,
);
for (const page of [
  first,
  second,
  copied,
  fresh,
  fallbackA,
  fallbackB,
  fallbackCopy,
  upgraded,
  locklessCopy,
  reconnected,
])
  page.close();
console.log(
  "Draft tab isolation passed: reloads, copied tabs, source/step/choices, legacy recovery, large sources, and storage fallbacks.",
);
