# MCGuide version 1

Status: version 1, approved in the product interview. The Rust compiler and validator implement this contract; use the shared validator to check authored guides.

## Document structure

A `.mcguide` file is UTF-8 text. LF and CRLF line endings are accepted. The first nonblank, noncomment line is `mcguide 1`. Document metadata appears before steps:

```text
mcguide 1
minecraft: 26.3
title: Small redstone build

begin
title: Foundation
description:
Place [stone] beneath the [redstone].

+ stone @ 0,0,0; 1,0,0; 2,0,0
end
```

`minecraft:` is required; the initial implementation supports Java 26.3. It selects the block/item registry and defaults. Document `title:` is optional and otherwise falls back to the opened filename or an untitled-guide label. Scalar values are the remainder of their line, trimmed; quotation marks are ordinary text and are not required. Duplicate document fields, unknown document fields, unsupported versions, or text outside the defined structure are errors. A valid document contains at least one step.

Leading/trailing whitespace is allowed around structural lines. Whole-line `#` comments and blank lines are allowed before the header and between steps. A `#` occurring after other text is ordinary content; inline comments are not part of this grammar.

## Step boundaries and fields

`begin` starts a step and `end` closes it. Each marker occupies its own line. Steps do not nest. An unmatched marker is an error. Markers explicitly delimit steps so the editor can fold them even while the document is being edited.

Step numbers come from source order. The viewer displays one-based numbers, using `Step N` when a title is absent. Numbers are not written into the format.

Inside a step:

- An optional single-line `title:` field appears before `description:`. Its value supports text references.
- An optional `description:` marker starts description collection. Its same-line remainder, if any, is the first description text.
- Change lines can occur before or after `description:`. They are never description content.
- Whole-line comments are never description content. Blank lines within a description preserve paragraph boundaries; otherwise blank lines are ignored.
- Ordinary lines after `description:` are description text until `end`. Their source order is preserved even if change/comment lines occur between them. Before `description:`, unrecognized text is an error.

Title/description are optional, and a step may have no changes. Instruction-only steps retain the preceding build exactly. A completely empty step may produce a warning, but is valid. Repeating metadata before description collection is an error. Once description collection starts, apparent field text such as `title: reminder` is prose rather than another field.

### Reserved prose

After `description:`, a leading backslash escapes a line that would otherwise be structural, a change, or a comment. The viewer removes that one backslash and preserves the remainder as description text:

```text
description:
\# This is visible text, not a comment.
\+ This is a visible plus sign, not an addition.
\end
end
```

The third line of description displays `end`; the final unescaped `end` closes the step. Other backslashes remain literal. Match escaped reserved syntax after optional indentation; indentation is not required for multiline descriptions. `begin` encountered inside an open step is a nesting error unless escaped.

## Block changes

```text
+ stone @ 1,2,3; 1,3,3
- oak_log @ -1,2,3
+ minecraft:oak_stairs[facing=north,half=bottom,shape=straight,waterlogged=false] @ 2,0,3
```

A change line consists of a sign, block identifier, optional property list, `@`, and one or more positions separated by semicolons. The sign is `+` for addition or `-` for removal. A final semicolon is optional. Properties use `key=value` entries separated by commas. Whitespace around separators is accepted. Duplicate property keys are errors.

Identifiers and property values use Minecraft's canonical case-sensitive spelling. An omitted namespace means `minecraft`; commands require block IDs from the selected registry. A custom texture pack changes rendering, not which block IDs/properties the game target supports. Common prose item IDs are not command aliases: `redstone` is an item, while the wire block is `redstone_wire`.

Positions are signed integer X,Y,Z coordinates. X points east, Y up, and Z south. Negative coordinates are valid. Every position contains exactly three coordinates within the implementation's documented integer bounds. The build starts empty; an unoccupied position is air. Version 1 uses explicit positions, without ranges, relative coordinates, fill commands, or executable expressions.

Air identifiers are not placements in this sparse-world model: express removal with `-` and the expected existing block. The validator should explain this if air is used in a change. Air can still be mentioned in prose if the reference registry supports it.

## Validation and replay

The complete guide is validated before it becomes active. Diagnostics carry source spans and, where applicable, the step, position, expected state, and actual state. The browser and AI validator share this contract.

For each step:

1. Validate syntax, registry IDs, property keys/values, and duplicate changes. At most one removal and one addition may address a given position in a step. Repeating a position within a list or another line of the same operation is an error.
2. Evaluate every removal against the world immediately before the step. The block ID must match. Only explicitly specified removal properties constrain the match; a missing position or mismatched property is a conflict.
3. Apply removals to a provisional state. Normalize additions by filling unspecified properties with the selected registry's defaults. Every addition must target a now-unoccupied position.
4. Commit the step atomically when its changes succeed. An error rejects it; later dependent steps must not produce misleading cascaded state errors from a fabricated intermediate world.

The usual removal needs only an ID and position, such as `- oak_log @ 1,2,3`. Orientation is not required: the engine captures the actual old state for replay and removal ghosts. Explicit properties on a removal are optional guards for a deliberate state check.

Removing and adding at the same position is a replacement, including a change of state for the same block type. These two source orders have the same meaning:

```text
- oak_log @ 1,2,3
+ oak_log[axis=y] @ 1,2,3
```

```text
+ oak_log[axis=y] @ 1,2,3
- oak_log @ 1,2,3
```

An addition onto an occupied position is an error even if the existing state appears identical. There is no silent overwrite. A removal with no property list matches any state of the named block. Explicit guards make intended orientation/connection checks stronger.

The renderer preserves normalized authored states. It does not infer placement updates, solve stair/fence connections, run redstone, or simulate fluids. Specify nondefault properties required by the intended build. There is no arbitrary script execution, timer syntax, or command language inside descriptions.

The cumulative preview for step N is the world after that step. Its addition overlay uses the added states; its removal ghosts use exact states captured before removal. A replacement can therefore show both its removed and added state. Replaying backward restores the previous state exactly. An instruction-only step has no delta.

## Text references and icons

References work in document/step titles and descriptions:

```text
title: Place [redstone]
description:
Run [redstone_wire] across the [stone].
```

`[id]` accepts an optional namespace. Bare names imply `minecraft`. Resolve items first, then blocks, so `[redstone]` gets the dust item icon and `[redstone_wire]` gets a block icon. Labels are readable, humanized names; the requested bare `[redstone]` displays `Redstone` followed by its icon. Preserve the reference token in the editable source.

Unknown references produce warnings, a visible readable token, and a placeholder icon. They do not invalidate otherwise correct geometry. Unknown build-command IDs do invalidate geometry. Ordinary brackets that do not form an identifier-shaped reference remain literal text.

Version 1 text references identify material types; state/property lists belong in build commands. Text is escaped for display. Raw HTML, scripts, and external image markup do not execute. The editor uses the same registry/resolution rules and icon cache for reference autocomplete, while command autocomplete offers block IDs and valid properties/values.

## Validation status and changes

Save/edit the source as text. Folding, camera movement, selected step, slice ranges, resource packs, and progress/preferences are presentation state rather than geometry changes in the `.mcguide` document.

After a source edit, a complete successful validation replaces the active guide. On errors, the viewer retains the previous valid guide with an explicit stale-preview indicator. Warnings are displayed without blocking the new guide. A file that has never validated produces diagnostics and no manufactured partial preview.

Use the shared Rust validator for authored examples and viewer documents. Report when it cannot be run; avoid creating an independent permissive parser in AI tooling.
