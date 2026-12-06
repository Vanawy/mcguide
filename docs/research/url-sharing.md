# URL sharing research

Researched 2026-12-06. This note supports the deferred feature in [SPEC.md](../../SPEC.md); it does not implement it. No existing research-note directory or convention was found.

Later interview update: URL sharing is now being specified in [the sharing contract draft](../specs/url-sharing.md). The user requested an identifying binary prefix; the raw-gzip payload arithmetic and probes below predate that addition. The final envelope must include prefix overhead and receive its own round-trip checks. The browser/API facts remain background evidence rather than approval of any product policy.

## Requested contract

Share the current, validated `.mcguide` source text as UTF-8 → gzip → unpadded Base64url in `https://app/#guide=v1.<payload>`. The sharing codec version (`v1`) is independent of the document's `mcguide` version. Preserve source text rather than serializing the compiled model. Decode and validate before importing; protect unsaved local drafts. Recommend a full URL of at most 8,000 characters, with a `.mcguide` download alternative and an explicit choice to copy a longer link. These are product requirements supplied for this feature, not limits imposed by the standards below.

Links contain text snapshots: later edits do not update previously shared links. They include no resource packs/assets; recipients need their own assets and access to the hosted app. gzip and Base64url provide no encryption.

## Supported platform facts

### Codec and exact text

`CompressionStream("gzip")` and `DecompressionStream("gzip")` operate on binary streams. Unsupported formats cause constructor `TypeError`; malformed gzip errors the stream, including incorrect CRC32/ISIZE, truncation/incomplete input, extra trailing input, or multiple members. Consume the stream completely and catch asynchronous failures before treating decoding as successful. The standard does not prescribe identical compressed bytes across implementations; round trips should compare recovered text. [Compression Standard](https://compression.spec.whatwg.org/)

Native compression streams shipped in Chromium 80, Firefox 113, and Safari 16.4. Feature detection remains appropriate; historical introduction versions do not establish this project's supported-browser policy. [Chrome](https://developer.chrome.com/blog/compression-streams-api), [Mozilla](https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/113), [WebKit](https://webkit.org/blog/13966/webkit-features-in-safari-16-4/)

Use `TextEncoder` for UTF-8 and `new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })` for recovery. `fatal` rejects malformed UTF-8 instead of silently substituting U+FFFD. Counterintuitively, `ignoreBOM: true` retains an initial U+FEFF; the default decoder strips it. Encoding/decoding does not normalize Unicode or line endings, so CRLF, emoji, combining characters, and whitespace can round-trip unchanged. `TextEncoder` accepts a scalar-value string, so lone UTF-16 surrogates are not an exactly representable UTF-8 text input; a strict codec can reject a source whose encode/decode round trip differs. [Encoding Standard](https://encoding.spec.whatwg.org/#interface-textencoder), [decoder behavior](https://encoding.spec.whatwg.org/#interface-textdecoder)

Base64url uses `-` and `_` instead of Base64's `+` and `/`. RFC 4648 permits omitted padding when the referring protocol specifies it; this sharing contract does so explicitly. Validate the URL-safe alphabet and impossible lengths (length modulo 4 equals 1) rather than relying on a permissive Base64 decoder. Encoding adds no line breaks. [RFC 4648 §§3–5](https://www.rfc-editor.org/rfc/rfc4648#section-5)

### URL budget and privacy

For `n` gzip bytes, unpadded Base64url needs `ceil(4n/3)` characters. With a serialized prefix length `B` including `#guide=v1.`, full length is `B + ceil(4n/3)`. Thus an 8,000-character recommendation allows at most `floor(3(8000 − B)/4)` compressed bytes. The illustrative `https://app/#guide=v1.` prefix is 22 characters, allowing 5,983 gzip bytes. Measure the actual complete generated URL; the source-text size alone does not predict gzip size. This is arithmetic derived from [RFC 4648's encoding quanta](https://www.rfc-editor.org/rfc/rfc4648#section-4).

Local measurement with Node `gzipSync`/`gunzipSync`: [the existing example](../../.agents/skills/mcguide/assets/example.mcguide) is 861 source bytes → 465 gzip bytes → 620 Base64url characters → a 658-character URL using `https://example.com/mcguide/#guide=v1.`. Decoding recovered identical bytes. This illustrates sharing without coordinate ranges; it does not predict other guides' capacity or native browsers' exact gzip output.

HTTP recommends support for at least 8,000-octet URIs in protocol elements; that is neither a universal browser/address-bar limit nor an end-to-end guarantee for messaging apps or other link carriers. In particular, a fragment is excluded from HTTP requests, so the HTTP recommendation does not establish a fragment-sharing limit. Treat 8,000 as the requested compatibility recommendation, not a hard decoder ceiling or a promise that every carrier accepts the link. Fragments are visible to the user agent and scripts executing in the page: keeping the payload out of the request does not make it secret. [RFC 9110 §4.1](https://www.rfc-editor.org/rfc/rfc9110#section-4.1), [§17.11](https://www.rfc-editor.org/rfc/rfc9110#section-17.11)

### Clipboard

`navigator.clipboard` is exposed in secure contexts; writes can reject with `NotAllowedError`. WebKit requires a user gesture for `write`/`writeText`. Awaiting compression before calling `writeText` is not a portable guarantee of retained activation: HTML defines transient activation as time limited. [Clipboard API](https://w3c.github.io/clipboard-apis/#dom-clipboard-writetext), [WebKit implementation guidance](https://webkit.org/blog/10855/async-clipboard-api/), [HTML activation model](https://html.spec.whatwg.org/multipage/interaction.html#transient-activation)

Practical implementation option: prepare the link asynchronously, then present an explicit Copy button that calls `writeText` directly from its click handler. If clipboard access is absent or rejected, show the complete selectable URL for manual copying. This also supports the explicit Copy long link choice. Promise-valued `ClipboardItem` data is another API option, but is unnecessary for that simple fallback. [ClipboardItem API](https://w3c.github.io/clipboard-apis/#clipboarditem)

## Implementation notes from this repository

- **Validation currently loads state.** [core.ts](../../web/src/core.ts) wraps WASM `load_source`; [the Rust export](../../crates/mcguide-wasm/src/lib.rs) replaces the active engine whenever compilation succeeds, while invalid input preserves it. A candidate link must not use that successful load as a harmless preflight while the user is still deciding whether to replace a draft. A nonmutating validation seam, or carefully staged acceptance/load, is needed.
- **Startup owns draft recovery.** [main.ts](../../web/src/main.ts) recalls `source`, `lastValid`, and `savedSource`, restores a previous valid world if necessary, validates, and persists the draft. Unsaved means `source !== savedSource`; file opening already checks it. Decode/validation failure or declining import must preserve this local state, including its preview. Share the current source, not a stale `lastValid` preview.
- **Exact source has an editor seam.** [editor.ts](../../web/src/editor.ts) reports edits through `doc.toString()`, whose default line separator is LF. The codec can preserve its input exactly, but preserving CRLF through editing requires a separate editor decision; do not promise original-file byte preservation from this codec alone. [CodeMirror text API](https://codemirror.net/docs/ref/#state.Text.toString)
- **Disclosure has independent startup.** [ai-disclosure.ts](../../web/src/ai-disclosure.ts) creates a native modal dialog, asynchronously recalls acknowledgment, and opens it for a new notice or exact `#ai-disclosure` startup hash. Its anchor click prevents navigation and opens the dialog without changing the existing fragment. [main.ts](../../web/src/main.ts) starts this independently from app startup. Sharing must recognize its own `#guide=` namespace and coordinate any import dialog with disclosure completion; the disclosure anchor must continue preserving a guide fragment.
- **Storage already provides the download alternative.** [storage.ts](../../web/src/storage.ts) implements IndexedDB persistence and local file open/save, including Blob download fallback; it contains no clipboard implementation. Sharing need not bundle assets or change the file format. [Format reference](../../.agents/skills/mcguide/references/format.md) defines explicit coordinates; [SPEC.md](../../SPEC.md) defers cuboid ranges. Ranges may make authored text smaller, but are not a prerequisite for encoding today's valid guides.

## Decisions left to implementation

The requested feature does not yet choose a missing-compression-API fallback (explain native support requirements or ship a compatible library), an accepted-import filename/save baseline, or whether to retain/clear the guide fragment after import. Choose these when implementing; no additional binding policy is introduced here. The draft-replacement guard and disclosure/import ordering must be explicit in that implementation.
