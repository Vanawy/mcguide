# Non-block guide items

Status: requested on 2026-12-09; queued after the slice inspection rework.
Requirements recorded, detailed interview and implementation not yet approved.

## Requested behavior

- Guides can specify non-block Minecraft items and display them in the 3D view.
- Multiple guide items may share the same coordinates.
- Guide items may also share coordinates with a placed block. Block occupancy
  must not cause these item entries to conflict or replace the block.
- Guide items contribute to the Resources calculation, rather than being purely
  visual annotations.

Example: a structure has several water-source blocks, with water-bucket items
attached to two source coordinates. Both buckets are visible alongside the water
blocks and are included in resource requirements. Sharing coordinates must not
collapse distinct item entries into one.

## Decisions for the feature interview

Source syntax, item identity and quantities, step addition/removal semantics,
resource reuse/consumption and materials-excluded behavior, visual placement of
co-located items, asset coverage, and interaction with slices/highlights remain
open. Do not infer dropped-entity simulation, inventories, or consumption rules
from this request. No format version or migration change is approved yet.

Related: [slice inspection rework](slice-inspection.md),
[resource accounting](exclude-materials.md), [main specification](../../SPEC.md),
and [domain terms](../../GLOSSARY.md).
