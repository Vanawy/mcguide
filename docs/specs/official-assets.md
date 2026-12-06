# Official game-asset download

Requested after the [asset-source research](../research/redistributable-assets.md):
remove manual JAR selection as a requirement by fetching official assets directly
into the browser and reusing a local cache. This does not replace Minecraft's
art with openly licensed art or authorize redistribution of game files.

- Pin the download to the renderer/registry's supported Java version, currently
  26.3. Never silently substitute the latest release.
- Start from Mojang's official version manifest, verify version metadata against
  its advertised SHA-1, and verify client size and SHA-1 before preparing assets.
- Fetch only HTTPS version metadata and client archives on the expected Mojang
  hosts, without cookies, authorization headers, referrers, redirects, or a proxy.
  Game content must never enter the application bundle or our server release.
- Primary entry: Download game assets. Manual local JAR/ZIP loading and optional
  resource-pack overlays remain; the first selected overlay has highest priority.
  Show approximate download size and a Minecraft EULA link.
- Show byte progress during the client download and indeterminate progress during
  lookup, verification, and preparation. Cancel/Close/Escape abort network work
  and discard any prepared candidate that has not been activated. Failure and
  cancellation preserve active assets and cache. Retry/local-file actions remain.
- Activate only a complete prepared candidate. Prevent overlapping acquisitions
  and stale cache reads from overwriting a newer user choice.
- Remember assets defaults on. Cache the verified File plus overlays locally and
  restore it without network requests on subsequent visits. Existing local-JAR
  caches remain compatible. Storage failure must not discard a usable preview;
  report it clearly. Unchecking Remember clears the preceding cache on activation.
- Forget saved assets clears persisted assets without removing the current
  preview. Cached assets belong to the browser's site origin and may be evicted.
- Test trusted URL selection, metadata/client integrity, progress, incomplete
  responses, cancellation during download/preparation, cache reuse/failure,
  overlays, legacy cache, and stale restoration. A live test must remain opt-in
  and must not persist the game archive into the repository or release files.
