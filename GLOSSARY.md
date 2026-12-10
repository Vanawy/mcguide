# MCGuide

MCGuide describes a build as ordered changes and instructions, with material
requirements that account for blocks the builder already has.

## Language

**Materials-excluded step**:
A guide step whose additions represent already-available blocks rather than new
material requirements. Its blocks and instructions remain part of the build.
_Avoid_: Skipped step, invisible step

**Already-available blocks**:
Blocks supplied when a materials-excluded step is reached, requiring no additional materials.
They can be reused after removal under the guide's reusable-block assumption.
_Avoid_: Free blocks, ignored blocks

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
The visibility of blocks excluded by active slice ranges when shown as surrounding
context. Changing it does not change which blocks the slice range selects.

**Outside context**:
Blocks present in the selected step but excluded by its active slice ranges,
shown according to Outside opacity. It excludes future steps and placeholders
whose reader choice is None.

**Guide item**:
A non-block Minecraft item specified by a guide for display at a build coordinate
and inclusion in resource requirements. Multiple guide items can share a
coordinate with each other and with a placed block.
