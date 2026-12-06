/** Codec v1 is independent of the document format byte. No size cap is applied. */
function base64url(bytes: Uint8Array) {
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768)
    text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64url(text: string) {
  if (!text || !/^[A-Za-z0-9_-]+$/.test(text) || text.length % 4 === 1)
    throw new Error("Malformed Base64url payload.");
  const binary = atob(
    text.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (text.length % 4)) % 4),
  );
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  if (base64url(bytes) !== text)
    throw new Error("Noncanonical Base64url payload.");
  return bytes;
}
function requireCodec() {
  if (
    typeof CompressionStream === "undefined" ||
    typeof DecompressionStream === "undefined"
  )
    throw new Error(
      "This browser lacks built-in gzip support. Use a supported browser or open a local .mcguide file.",
    );
}
export function formatMajor(source: string) {
  const header = source
    .split(/\r?\n/)
    .map((s) => s.trim())
    .find((s) => s && !s.startsWith("#"));
  const version = Number(header?.match(/^mcguide (\d+)$/)?.[1]);
  if (version !== 1 && version !== 2)
    throw new Error("Unsupported or missing document format version.");
  return version;
}
export function appLink(address: string, key: "guide" | "url", value: string) {
  const url = new URL(address);
  url.search = "";
  url.hash = new URLSearchParams({ [key]: value }).toString();
  return url.href;
}
export async function encodeGuide(source: string, address: string) {
  requireCodec();
  const bytes = new TextEncoder().encode(source);
  if (
    new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes) !==
    source
  )
    throw new Error("Source cannot be represented as exact UTF-8 text.");
  const compressed = new Uint8Array(
    await new Response(
      new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer(),
  );
  const envelope = new Uint8Array(compressed.length + 4);
  envelope.set([0x4d, 0x43, 0x47, formatMajor(source)]);
  envelope.set(compressed, 4);
  return appLink(address, "guide", `v1.${base64url(envelope)}`);
}
export async function decodeGuide(value: string) {
  requireCodec();
  if (!value.startsWith("v1."))
    throw new Error("Unsupported sharing codec version; expected v1.");
  const bytes = fromBase64url(value.slice(3));
  if (
    bytes.length < 5 ||
    bytes[0] !== 0x4d ||
    bytes[1] !== 0x43 ||
    bytes[2] !== 0x47
  )
    throw new Error("Missing or invalid MCG signature.");
  if (bytes[3] !== 1 && bytes[3] !== 2)
    throw new Error(`Unsupported document major ${bytes[3]}.`);
  let decoded: ArrayBuffer;
  try {
    decoded = await new Response(
      new Blob([bytes.subarray(4)])
        .stream()
        .pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer();
  } catch {
    throw new Error(
      "Malformed gzip data: incomplete stream, checksum failure, extra data, or multiple members.",
    );
  }
  let source: string;
  try {
    source = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      decoded,
    );
  } catch {
    throw new Error("Shared source is not valid UTF-8.");
  }
  if (formatMajor(source) !== bytes[3])
    throw new Error("Binary document major disagrees with the source header.");
  return source;
}
export function parseLocator(
  hash: string,
): { kind: "guide" | "url"; value: string } | null {
  const values = new URLSearchParams(hash.replace(/^#/, ""));
  const guides = values.getAll("guide"),
    urls = values.getAll("url");
  if (guides.length > 1 || urls.length > 1 || (guides.length && urls.length))
    throw new Error("Duplicate or conflicting guide/url parameters.");
  if (guides.length) return { kind: "guide", value: guides[0] };
  if (urls.length) return { kind: "url", value: urls[0] };
  return null;
}
export async function copyText(text: string) {
  if (!navigator.clipboard?.writeText)
    throw new Error("Clipboard unavailable. Select and copy the text below.");
  await navigator.clipboard.writeText(text);
}
