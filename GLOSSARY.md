# MCGuide

MCGuide describes a build as ordered changes and instructions, with material
requirements that account for blocks, guide items, and guide mobs the builder already has.

## Language

**Materials-excluded step**:
A guide step whose additions represent already-available blocks, guide items, or guide mobs
rather than new material requirements. Its additions and instructions remain
part of the build.
_Avoid_: Skipped step, invisible step

**Already-available blocks**:
Blocks supplied when a materials-excluded step is reached, requiring no additional materials.
They can be reused after removal under the guide's reusable-block assumption.
_Avoid_: Free blocks, ignored blocks

**Guide item**:
A Minecraft item specified separately from placed blocks for display at a build
coordinate and inclusion in resource requirements. Guide items can share a
coordinate with blocks and other items; identical items there have a quantity.


**Guide mob**:
A mob specified by a guide as a marker at a build coordinate and counted in
resource requirements. Guide mobs can share coordinates with blocks, guide items,
and other mobs; identical mobs there have a quantity.

**Slice range**:
An inclusive interval of block coordinates along one axis selected for inspection.
Equal minimum and maximum coordinates select one layer.

**Slice handles**:
Viewport controls for moving slice boundaries directly on the displayed structure.
They control inspection ranges independently of the camera-orientation gizmo.

**Slice box**:
The X/Y/Z inspection ranges taken together as a region of whole block cells.
The region may include empty coordinates.

**Outside opacity**:
The visibility of blocks, guide items, and guide mobs excluded by active slice
ranges when shown as surrounding context. Changing it does not change the slice
selection.

**Outside context**:
Blocks, guide items, and guide mobs present in the selected step but excluded by
its active slice ranges, shown according to Outside opacity. It excludes future steps and placeholders
whose reader choice is None.
