import assert from "node:assert/strict";
import { EditorState } from "@codemirror/state";
import { descriptionLines } from "../src/editor-description.ts";

const source = [
  "mcguide 2",
  "minecraft: 26.3",
  "begin",
  "exclude-materials: false",
  "description: Inline instructions 🌿",
  "exclude-materials: true",
  "title: This is also prose",
  "\\end",
  "\\# Visible prose",
  "# An actual comment",
  "+ stone @ 0,0,0",
  "Still description text",
  "",
  "end",
  "begin",
  "title: Metadata again",
  "description:",
  "Second description",
  "end",
].join("\n");
const state = EditorState.create({ doc: source });
const ranges = descriptionLines(state.doc);
const lines = ranges.map((range) => state.doc.lineAt(range.from).number);
assert.deepEqual(lines, [5, 6, 7, 8, 9, 12, 13, 17, 18]);
assert.equal(
  state.doc.sliceString(ranges[0].bodyFrom, ranges[0].to),
  " Inline instructions 🌿",
);
assert.equal(
  state.doc.sliceString(ranges[1].bodyFrom, ranges[1].to),
  "exclude-materials: true",
);
assert.ok(!lines.includes(4), "A real step field must not look like prose");
assert.ok(!lines.includes(10), "Comments must keep their comment presentation");
assert.ok(
  !lines.includes(11),
  "Changes interrupt presentation, not description scope",
);
assert.ok(!lines.includes(16), "A new step resets prose scope");

// Current invalid drafts still need truthful scope before asynchronous validation.
const unfinished = EditorState.create({
  doc: "description: Outside\nbegin\ndescription:\ntext\nbegin\nexclude-materials: true",
});
assert.deepEqual(
  descriptionLines(unfinished.doc).map(
    (r) => unfinished.doc.lineAt(r.from).number,
  ),
  [3, 4, 6],
);
const commented = state.update({
  changes: { from: source.indexOf("description:"), insert: "# " },
}).state;
assert.deepEqual(
  descriptionLines(commented.doc).map(
    (r) => commented.doc.lineAt(r.from).number,
  ),
  [17, 18],
);
const empty = EditorState.create({ doc: "begin\ndescription:\n\nend" });
assert.deepEqual(
  descriptionLines(empty.doc).map((r) => empty.doc.lineAt(r.from).number),
  [2, 3],
);
console.log(
  "Editor prose scope passed: inline/multiline text, apparent fields, escaped markers, comments/changes, blank lines, step resets, and current invalid drafts.",
);
