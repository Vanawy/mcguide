# Native CLI structure rendering

Status: deferred at the user's request on 2026-12-08. Record the feature for
future specification; no implementation or priority has been approved.

## Requested outcome

Render the actual Minecraft structure from a `.mcguide` file into an image using
only Rust, without Chromium, a browser/webview, Node.js, or a JavaScript runtime.
Only the structure is needed; screenshots of the web app's menus, editor, and
other interface elements are outside this feature.

Reuse the existing Rust parser, validation, ECS replay, reader substitutions,
and redstone connection rules. Rendering must consume that shared state rather
than introduce another guide interpreter.

## Candidate interface

Illustrative only; this command does not exist yet:

```sh
mcguide render guide.mcguide --step 4 \
  --assets client.jar --view isometric --output preview.png
```

Potential controls include PNG output, selected step, isometric/top/side views,
slice ranges, and change highlighting. Their exact interface, defaults, and
scope remain to be specified.

## Implementation considerations

Native off-screen rendering, for example with `wgpu`, can export an image without
opening a window. The graphics backend and hardware/software requirements remain
open decisions.

Minecraft asset/model handling is a separate substantial part of this feature.
The current browser renderer still depends on JavaScript/Three.js; its Rust/WASM
helpers alone are not a complete native renderer. Investigate reusable Rust
libraries before choosing an implementation.

Before implementation, settle asset inputs/caching, model and resource-pack
coverage, non-cube geometry, transparency and special models, visual consistency
with the viewer, supported platforms, and output/error behavior. Keep game assets
separate from the shipped executable, as with the existing viewer.

Related: [architecture](../architecture.md),
[wgpu](https://github.com/gfx-rs/wgpu), and
[current renderer](https://github.com/ewanhowell5195/block-model-renderer).
