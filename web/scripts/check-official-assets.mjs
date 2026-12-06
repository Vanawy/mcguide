import assert from "node:assert/strict";
import {
  ASSET_VERSION,
  downloadOfficialAssets,
} from "../src/official-assets.ts";
import { setupAssetControls } from "../src/asset-controls.ts";

const encode = (value) => new TextEncoder().encode(JSON.stringify(value));
const sha1 = async (value) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-1", value)),
    (byte) => byte.toString(16).padStart(2, "0"),
  ).join("");
const jar = new Uint8Array([0x50, 0x4b, 3, 4, 1, 2, 3, 4]);
const hash = await sha1(jar);
const clientURL = `https://piston-data.mojang.com/v1/objects/${hash}/client.jar`;
const metadataURL =
  "https://piston-meta.mojang.com/v1/packages/" + "a".repeat(40) + "/26.3.json";
async function fixture(change = () => {}) {
  const metadata = {
    id: ASSET_VERSION,
    downloads: { client: { url: clientURL, sha1: hash, size: jar.length } },
  };
  const manifest = {
    versions: [{ id: ASSET_VERSION, url: metadataURL, sha1: "" }],
  };
  change({ metadata, manifest });
  const bytes = encode(metadata);
  manifest.versions[0].sha1 = await sha1(bytes);
  const calls = [];
  let clientBytes = jar,
    metadataBytes = bytes,
    nullBody = false;
  return {
    calls,
    setClient(value) {
      clientBytes = value;
    },
    setMetadata(value) {
      metadataBytes = value;
    },
    noStream() {
      nullBody = true;
    },
    async fetch(url, options) {
      calls.push(url);
      assert.equal(options.credentials, "omit");
      assert.equal(options.redirect, "error");
      assert.equal(options.referrerPolicy, "no-referrer");
      options.signal.throwIfAborted();
      if (url.endsWith("version_manifest_v2.json"))
        return new Response(encode(manifest));
      if (url === metadataURL) return new Response(metadataBytes);
      assert.equal(
        url,
        clientURL,
        "Never fetch an unverified external destination",
      );
      return nullBody
        ? {
            ok: true,
            status: 200,
            redirected: false,
            body: null,
            arrayBuffer: async () => clientBytes.buffer,
          }
        : new Response(clientBytes);
    },
  };
}
const run = (network, options = {}) =>
  downloadOfficialAssets({
    signal: new AbortController().signal,
    progress() {},
    fetch: network.fetch,
    ...options,
  });
const good = await fixture(),
  updates = [];
const downloaded = await run(good, {
  progress: (update) => updates.push(update),
});
assert.equal(downloaded.name, `minecraft-${ASSET_VERSION}-client.jar`);
assert.equal(downloaded.size, jar.length);
assert.deepEqual(new Uint8Array(await downloaded.arrayBuffer()), jar);
assert.equal(good.calls.length, 3);
assert.ok(
  updates.some(
    (update) => update.loaded === jar.length && update.total === jar.length,
  ),
);
assert.equal(updates.at(-1).phase, "verify");
const fallback = await fixture();
fallback.noStream();
assert.equal((await run(fallback)).size, jar.length);
for (const bytes of [jar.slice(0, -1), new Uint8Array([...jar, 5])]) {
  const network = await fixture();
  network.setClient(bytes);
  await assert.rejects(run(network), /incomplete|larger/);
}
const corrupt = await fixture();
corrupt.setClient(new Uint8Array(jar.length));
await assert.rejects(run(corrupt), /checksum/);
const corruptMetadata = await fixture();
corruptMetadata.setMetadata(encode({ id: "wrong" }));
await assert.rejects(run(corruptMetadata), /checksum/);
for (const url of [
  "http://piston-data.mojang.com/file.jar",
  "https://example.com/client.jar",
  "https://piston-data.mojang.com.evil.invalid/client.jar",
  `https://user:pass@piston-data.mojang.com/v1/objects/${hash}/client.jar`,
  clientURL + "?track=1",
  clientURL + "#fragment",
]) {
  const network = await fixture(({ metadata }) => {
    metadata.downloads.client.url = url;
  });
  await assert.rejects(run(network), /unexpected download URL/);
  assert.equal(network.calls.length, 2);
}
const wrongVersion = await fixture(({ metadata }) => {
  metadata.id = "another-version";
});
await assert.rejects(run(wrongVersion), /version/);
const missingVersion = await fixture(({ manifest }) => {
  manifest.versions[0].id = "another-version";
});
await assert.rejects(run(missingVersion), /does not contain/);
const badMetadataURL = await fixture(({ manifest }) => {
  manifest.versions[0].url = "https://example.com/version.json";
});
await assert.rejects(run(badMetadataURL), /unexpected download URL/);
assert.equal(badMetadataURL.calls.length, 1);
await assert.rejects(
  downloadOfficialAssets({
    signal: new AbortController().signal,
    progress() {},
    fetch: async () => new Response("error", { status: 503 }),
  }),
  /HTTP 503/,
);
const canceled = new AbortController();
await assert.rejects(
  run(await fixture(), {
    signal: canceled.signal,
    progress(update) {
      if (update.loaded > 0) canceled.abort();
    },
  }),
  { name: "AbortError" },
);

// Exercise the real asset UI/controller with recorded DOM, renderer/cache seams.
// No GPU rendering or live browser layout is claimed by this harness.
const settle = () => new Promise((resolve) => setImmediate(resolve));
const deferred = () => {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
};
function ui({ saved, download, preparation, cacheFails = false, recall } = {}) {
  const elements = new Map();
  for (const id of [
    "assets-dialog",
    "asset-status",
    "asset-progress",
    "cancel-assets-load",
    "base-name",
    "pack-names",
    "download-official-assets",
    "download-default-assets",
    "apply-assets",
    "base-file",
    "pack-files",
    "remember-assets",
    "forget-assets",
    "assets-button",
    "choose-assets",
    "close-assets",
    "assets-form",
  ]) {
    const listeners = new Map(),
      classes = new Set();
    const element = {
      hidden: false,
      disabled: false,
      checked: id === "remember-assets",
      files: [],
      textContent: "",
      open: false,
      classList: {
        toggle(name, on) {
          if (on) classes.add(name);
          else classes.delete(name);
        },
      },
      removeAttribute(name) {
        delete this[name];
      },
      addEventListener(name, callback) {
        listeners.set(name, callback);
      },
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
        listeners.get("close")?.();
      },
      escape() {
        listeners.get("cancel")?.();
        this.close();
      },
    };
    elements.set(id, element);
  }
  globalThis.document = { getElementById: (id) => elements.get(id) };
  let current = { old: true },
    downloads = 0;
  const prepared = { ready: true },
    activations = [],
    disposed = [],
    writes = [],
    forgotten = [],
    toasts = [];
  const controls = setupAssetControls({
    assets: {
      get current() {
        return current;
      },
      async prepare(base, packs) {
        if (preparation) return preparation(base, packs);
        return prepared;
      },
      dispose(value) {
        disposed.push(value);
      },
    },
    activate(value, label) {
      current = value;
      activations.push({ value, label });
    },
    storage: {
      async recall() {
        return recall ? recall() : saved;
      },
      async remember(key, value) {
        if (cacheFails) throw new Error("Quota exceeded");
        writes.push({ key, value });
      },
      async forget(key) {
        forgotten.push(key);
      },
    },
    toast(message) {
      toasts.push(message);
    },
    async download(options) {
      downloads++;
      return download ? download(options) : downloaded;
    },
  });
  return {
    elements,
    controls,
    activations,
    disposed,
    writes,
    forgotten,
    toasts,
    downloads: () => downloads,
    current: () => current,
  };
}
const first = ui();
first.elements.get("download-default-assets").onclick();
first.elements.get("download-official-assets").onclick();
await settle();
assert.equal(first.downloads(), 1, "Ignore duplicate clicks during a download");
assert.equal(first.activations.length, 1);
assert.equal(first.writes[0].value.source, "official");
assert.equal(first.writes[0].value.version, ASSET_VERSION);
assert.equal(first.writes[0].value.base, downloaded);
assert.equal(first.elements.get("assets-dialog").open, false);
const cached = ui({ saved: first.writes[0].value });
await cached.controls.restore();
assert.equal(
  cached.downloads(),
  0,
  "A cached official archive loads without network requests",
);
assert.equal(cached.activations.length, 1);
assert.equal(
  cached.writes.length,
  0,
  "Restoration does not rewrite cached files",
);
const manualFile = new File([jar], "local.jar"),
  pack = new File([jar], "my-pack.zip");
const local = ui();
local.elements.get("base-file").files = [manualFile];
local.elements.get("base-file").onchange();
local.elements.get("pack-files").files = [pack];
local.elements.get("pack-files").onchange();
local.elements.get("assets-form").onsubmit({ preventDefault() {} });
await settle();
assert.equal(local.downloads(), 0);
assert.equal(local.writes[0].value.source, "local");
assert.deepEqual(local.writes[0].value.packs, [pack]);
const oldCache = ui({ saved: { base: manualFile, packs: [pack] } });
await oldCache.controls.restore();
assert.equal(
  oldCache.activations.length,
  1,
  "Existing manual JAR caches remain compatible",
);
const noCache = ui();
noCache.elements.get("remember-assets").checked = false;
noCache.elements.get("download-official-assets").onclick();
await settle();
assert.equal(noCache.writes.length, 0);
assert.deepEqual(noCache.forgotten, ["assets"]);
const quota = ui({ cacheFails: true });
quota.elements.get("download-official-assets").onclick();
await settle();
assert.equal(quota.activations.length, 1);
assert.ok(quota.toasts[0].includes("could not cache"));
const failed = ui({
  download: async () => {
    throw new Error("Network unavailable");
  },
});
failed.elements.get("download-official-assets").onclick();
await settle();
assert.equal(failed.activations.length, 0);
assert.equal(failed.writes.length, 0);
assert.ok(
  failed.elements.get("asset-status").textContent.includes("local JAR"),
);
assert.equal(failed.elements.get("download-official-assets").disabled, false);
const preparing = deferred();
const cancelPreparation = ui({ preparation: () => preparing.promise });
cancelPreparation.elements.get("download-default-assets").onclick();
await settle();
cancelPreparation.elements.get("assets-dialog").escape();
const abandoned = { canceled: true };
preparing.resolve(abandoned);
await settle();
assert.equal(cancelPreparation.activations.length, 0);
assert.equal(cancelPreparation.writes.length, 0);
assert.deepEqual(
  cancelPreparation.disposed,
  [abandoned],
  "Dispose prepared assets canceled before activation",
);
const waiting = ui({
  download: ({ signal }) =>
    new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(signal.reason)),
    ),
});
waiting.elements.get("download-default-assets").onclick();
waiting.elements.get("cancel-assets-load").onclick();
await settle();
assert.equal(waiting.activations.length, 0);
assert.equal(waiting.writes.length, 0);
const delayedCache = deferred(),
  racing = ui({ recall: () => delayedCache.promise });
const restoreRequest = racing.controls.restore();
racing.elements.get("download-official-assets").onclick();
await settle();
delayedCache.resolve({ base: manualFile, packs: [] });
await restoreRequest;
assert.equal(
  racing.activations.length,
  1,
  "A late cache lookup cannot replace a user's newer asset selection",
);
assert.ok(racing.activations[0].label.includes("Official"));

console.log(
  "Official asset checks passed: trusted endpoints, metadata/client integrity, progress, size errors, cancellation, transactional activation, cache reuse/failure, overlays, legacy cache, and stale restoration.",
);
if (process.argv.includes("--live")) {
  const file = await downloadOfficialAssets({
    signal: new AbortController().signal,
    progress() {},
  });
  console.log(
    `Live Mojang download verified: ${file.name}, ${file.size} bytes; archive remains in memory only.`,
  );
}
