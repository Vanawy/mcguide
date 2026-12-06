export const ASSET_VERSION = "26.3";
const manifestURL =
  "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

export type AssetDownloadProgress =
  | { phase: "metadata" | "verify" }
  | { phase: "download"; loaded: number; total: number };

interface DownloadOptions {
  signal: AbortSignal;
  progress(update: AssetDownloadProgress): void;
  fetch?: typeof fetch;
}

function officialURL(value: unknown, host: string, path: RegExp): string {
  if (typeof value !== "string")
    throw new Error("Official download URL is missing.");
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.hostname !== host ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !path.test(url.pathname)
  )
    throw new Error(
      "Mojang returned an unexpected download URL. Use a local JAR instead.",
    );
  return url.href;
}

function digest(value: unknown): string {
  if (typeof value !== "string" || !/^[a-f0-9]{40}$/.test(value))
    throw new Error("Official download checksum is missing or invalid.");
  return value;
}

async function verify(bytes: Uint8Array<ArrayBuffer>, expected: string) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-1", bytes));
  const actual = Array.from(hash, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (actual !== expected)
    throw new Error(
      "The downloaded file failed Mojang's checksum check. Retry the download or use a local JAR.",
    );
}

/** Fetch only Mojang's version-pinned official sources. The client archive is
 * parsed as assets by the renderer; its game code is never executed or hosted. */
export async function downloadOfficialAssets({
  signal,
  progress,
  fetch: request = fetch,
}: DownloadOptions): Promise<File> {
  async function get(url: string) {
    signal.throwIfAborted();
    const response = await request(url, {
      signal,
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok || response.redirected)
      throw new Error(
        `Mojang download failed (HTTP ${response.status}). Retry or use a local JAR.`,
      );
    return response;
  }
  progress({ phase: "metadata" });
  const manifest = await (await get(manifestURL)).json();
  if (!Array.isArray(manifest?.versions))
    throw new Error("Mojang returned an invalid version manifest.");
  const release = manifest.versions.find(
    (entry: { id?: string }) => entry?.id === ASSET_VERSION,
  );
  if (!release)
    throw new Error(
      `Mojang's manifest does not contain Java ${ASSET_VERSION}. Use a local JAR instead.`,
    );
  const metadataURL = officialURL(
    release.url,
    "piston-meta.mojang.com",
    /^\/v1\/packages\/[a-f0-9]{40}\/[^/]+\.json$/,
  );
  const metadataHash = digest(release.sha1);
  const metadataBytes = new Uint8Array(
    await (await get(metadataURL)).arrayBuffer(),
  );
  await verify(metadataBytes, metadataHash);
  signal.throwIfAborted();
  const metadata = JSON.parse(
    new TextDecoder("utf-8", { fatal: true }).decode(metadataBytes),
  );
  if (metadata?.id !== ASSET_VERSION)
    throw new Error(
      "Official asset version does not match the app's Minecraft version.",
    );
  const client = metadata.downloads?.client;
  const hash = digest(client?.sha1);
  const url = officialURL(
    client?.url,
    "piston-data.mojang.com",
    /^\/v1\/objects\/[a-f0-9]{40}\/client\.jar$/,
  );
  if (!new URL(url).pathname.includes(`/objects/${hash}/`))
    throw new Error("Official client URL and checksum do not match.");
  if (!Number.isSafeInteger(client.size) || client.size <= 0)
    throw new Error("Official client size is missing or invalid.");
  const total: number = client.size;
  progress({ phase: "download", loaded: 0, total });
  const response = await get(url);
  let bytes: Uint8Array<ArrayBuffer>;
  if (response.body) {
    bytes = new Uint8Array(total);
    const reader = response.body.getReader();
    let loaded = 0,
      complete = false;
    try {
      while (true) {
        signal.throwIfAborted();
        const { done, value } = await reader.read();
        if (done) break;
        if (loaded + value.length > total)
          throw new Error(
            "Asset download is larger than Mojang's advertised size.",
          );
        bytes.set(value, loaded);
        loaded += value.length;
        progress({ phase: "download", loaded, total });
      }
      if (loaded !== total)
        throw new Error(
          "Asset download was incomplete. Retry or use a local JAR.",
        );
      complete = true;
    } finally {
      if (!complete) await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length !== total)
      throw new Error(
        "Asset download was incomplete. Retry or use a local JAR.",
      );
    progress({ phase: "download", loaded: total, total });
  }
  signal.throwIfAborted();
  progress({ phase: "verify" });
  await verify(bytes, hash);
  signal.throwIfAborted();
  return new File([bytes], `minecraft-${ASSET_VERSION}-client.jar`, {
    type: "application/java-archive",
  });
}
