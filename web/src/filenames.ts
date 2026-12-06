/** Suggestions never rename an existing writable handle or rewrite metadata. */
export function filenameSuggestion(source: string, existing?: string) {
  let version = 0;
  const names: string[] = [];
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (!version) {
      version = Number(line.match(/^mcguide (\d+)$/)?.[1]);
      continue;
    }
    if (line === "begin") break;
    if (version === 2 && line.startsWith("name:"))
      names.push(line.slice(5).trim());
  }
  const chosen =
    names.length === 1 && names[0] ? names[0] : existing || "unnamed.mcguide";
  let stem = chosen.replace(/\.mcguide$/i, "");
  const original = stem;
  stem = stem
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, "_")
    .replace(/^[ .]+|[ .]+$/g, "");
  const reserved = (s: string) =>
    /^(CON|PRN|AUX|NUL|COM[1-9¹²³]|LPT[1-9¹²³])$/i.test(s.split(".")[0]);
  if (!stem || reserved(stem)) stem = "unnamed";
  const encoder = new TextEncoder();
  let shortened = "",
    bytes = 0;
  for (const c of stem) {
    const n = encoder.encode(c).length;
    if (bytes + n > 192) break;
    shortened += c;
    bytes += n;
  }
  stem = shortened.replace(/^[ .]+|[ .]+$/g, "");
  if (!stem || reserved(stem)) stem = "unnamed";
  return {
    filename: `${stem}.mcguide`,
    warning:
      stem !== original
        ? `Suggested filename adjusted to ${stem}.mcguide.`
        : null,
  };
}
