export const isPlaceholder = (id: string) => id.startsWith("placeholder:");
export const placeholderLabel = (id: string) =>
  id
    .slice(12)
    .split(/[_/.\-]+/)
    .filter(Boolean)
    .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : ""))
    .join(" ") || id;
