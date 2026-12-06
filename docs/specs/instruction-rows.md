# Instruction-row quantities and icons — v2 design contract

Status: approved by the user's explicit request after Q111 on 2026-12-06, following the earlier instruction-pane critique. Include in the v2 implementation pass. Implemented in v2; rendered browser review remains outstanding.

## Required layout

Bring each material/change row's quantity left, immediately after its readable block name and icon. Use a compact gap; do not stretch the name-to-quantity spacing across the pane with a flexible filler column. Keep the block icon after its associated text, matching description references.

Apply to normal additions/removals and all placeholder states:

```text
+ Stone [icon] ×12
- Oak Log [icon] ×2
+ Roof → Stone [icon] ×12
+ Roof → None ×12
+ Roof → Unassigned [placeholder icon] ×12
```

Preserve operation signs, readable names, counts, full-state information, keyboard access, and expandable coordinates. Long names and narrow widths may wrap, but quantity must remain visually associated with the name/icon instead of returning to a distant right-aligned column. Follow the established light-theme typography/spacing. These are row-level quantities; the existing step count/progress/navigation header retains its agreed design.

This changes presentation, not logical counting, source data, or placeholder semantics. None keeps the same row structure and logical quantity, rather than a separate Skipped format. The existing instruction pane stays docked and collapsible.

## Visual acceptance

Review ordinary and placeholder rows, long names/property labels, expanded coordinate lists, and narrow layouts. Confirm icons appear after text, counts sit beside them, and normal keyboard/focus behavior remains usable. Implementation verification must inspect the rendered result; this document does not claim that the current UI already has this layout.
