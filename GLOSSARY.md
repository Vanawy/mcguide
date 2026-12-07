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
