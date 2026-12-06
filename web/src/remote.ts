function localIPv4(values: number[]) {
  const [a, b, c, d] = values;
  return (
    a === 127 ||
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 0 && b === 0 && c === 0 && d === 0)
  );
}
/** Literal/name rejection reduces obvious local targeting; it cannot police DNS. */
export function externalURL(input: string) {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error("Enter an absolute HTTPS file URL.");
  }
  if (url.protocol !== "https:")
    throw new Error("External guides require HTTPS.");
  if (url.username || url.password)
    throw new Error("URLs containing username/password are not accepted.");
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  let local =
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host === "local" ||
    host.endsWith(".local");
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host))
    local ||= localIPv4(host.split(".").map(Number));
  if (host.startsWith("[")) {
    const parts = host.slice(1, -1).split("::");
    const left = parts[0]
      ? parts[0].split(":").map((p) => parseInt(p, 16))
      : [];
    const right = parts[1]
      ? parts[1].split(":").map((p) => parseInt(p, 16))
      : [];
    const groups =
      parts.length === 2
        ? [...left, ...Array(8 - left.length - right.length).fill(0), ...right]
        : left;
    local ||=
      groups.every((n) => n === 0) ||
      (groups.slice(0, 7).every((n) => n === 0) && groups[7] === 1) ||
      (groups[0] & 0xfe00) === 0xfc00 ||
      (groups[0] & 0xffc0) === 0xfe80 ||
      (groups[0] & 0xffc0) === 0xfec0;
    if (groups.slice(0, 5).every((n) => n === 0) && groups[5] === 0xffff)
      local ||= localIPv4([
        groups[6] >> 8,
        groups[6] & 255,
        groups[7] >> 8,
        groups[7] & 255,
      ]);
  }
  if (local)
    throw new Error(
      "Local/private destinations are not accepted for external guide links. Open a local file instead.",
    );
  return url;
}
export async function fetchGuide(input: string) {
  const url = externalURL(input);
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
      mode: "cors",
      cache: "no-store",
    });
  } catch {
    throw new Error(
      "Could not load guide: network, CORS, or redirect failure. Use a direct CORS-enabled file URL or open a local file.",
    );
  }
  if (!response.ok || response.type === "opaque")
    throw new Error(
      `Remote guide returned HTTP ${response.status} or an unreadable response.`,
    );
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      await response.arrayBuffer(),
    );
  } catch {
    throw new Error(
      "The response could not be read as valid UTF-8 guide text.",
    );
  }
}
