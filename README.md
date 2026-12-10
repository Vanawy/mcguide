# MCGuide

A browser viewer and text editor for Minecraft Java structures, with step
previews, slices, and material counts.

**[Open MCGuide](https://mcguide.vanawy.dev/)**

## Get started

1. Choose **File → Open guide…** and select a `.mcguide` file. Try the
   [simple guide](examples/simple.mcguide).
2. Choose **Download game assets** for textures, or **Use local files…** for
   assets already on your device.
3. Use **Previous / Next** to follow the guide. Choose **Slices** in the left
   toolbar (**Alt+1**) to look inside.

## Example

A stone base, then a wooden floor:

```text
mcguide 2
minecraft: 26.3
begin
+ stone @ 0,0,0..2,0,2
end
begin
+ oak_planks @ 0,1,0..2,1,2
end
```

| Step previews                                                                            | Slices and source                                                                                                  |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| [![Step-by-step bridge guide](docs/images/guide-view.webp)](docs/images/guide-view.webp) | [![Slice box, outside opacity, and source editor](docs/images/slices-editor.webp)](docs/images/slices-editor.webp) |

The [guide-items example](examples/items.mcguide) adds visible bucket/item
quantities alongside placed blocks, with partial removal and resource reuse.
The [mob-marker example](examples/mobs.mcguide) adds villagers and other mobs.

## Documentation

- [Viewer guide](docs/user-guide.md) — assets, controls, materials, and sharing.
- [Development](docs/development.md) — local setup, CLI, and checks.
- [Format reference](.agents/skills/mcguide/references/format.md) and
  [AI authoring skill](.agents/skills/mcguide/SKILL.md).
- [Architecture](docs/architecture.md) and [product specification](SPEC.md).
- [Roadmap](IMPLEMENTATION.md), [verification](VERIFICATION.md), and [UI conventions](DESIGN.md).

## AI usage

<a href="AI_DISCLOSURE.md">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="web/src/assets/ai-x-dark.svg">
    <img src="web/src/assets/ai-x-light.svg" width="28" height="28" alt="AI:X — AI made">
  </picture>
  <strong>AI:X — AI made</strong>
</a>

AI tools generated substantial portions under human direction.
[Full disclosure and 0rwx level](AI_DISCLOSURE.md).
