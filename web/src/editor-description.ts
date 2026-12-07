import type { Text } from "@codemirror/state";

export interface DescriptionLine {
  from: number;
  to: number;
  bodyFrom: number;
}

/** Lexical prose scope for current source, including drafts that do not compile.
 * Changes/comments interrupt prose visually but do not end a description. */
export function descriptionLines(doc: Text): DescriptionLine[] {
  const result: DescriptionLine[] = [];
  let inStep = false,
    description = false;
  for (let n = 1; n <= doc.lines; n++) {
    const line = doc.line(n),
      text = line.text.trim();
    if (text.startsWith("#")) continue;
    if (text === "begin") {
      if (!inStep) {
        inStep = true;
        description = false;
      }
      continue;
    }
    if (text === "end") {
      inStep = false;
      description = false;
      continue;
    }
    if (!inStep || text.startsWith("+") || text.startsWith("-")) continue;
    if (description) {
      result.push({ from: line.from, to: line.to, bodyFrom: line.from });
    } else if (text.startsWith("description:")) {
      description = true;
      result.push({
        from: line.from,
        to: line.to,
        bodyFrom:
          line.from + line.text.indexOf("description:") + "description:".length,
      });
    }
  }
  return result;
}
