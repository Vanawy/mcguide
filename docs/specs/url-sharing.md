# URL sharing and remote guide loading

Status: complete contract approved by the user at Q92 on 2026-12-06, following decisions Q63–Q91. This is priority 4; both embedded snapshots and external guide URLs are included. Implemented in v2; automated coverage and remaining browser checks are recorded in [VERIFICATION.md](../../VERIFICATION.md).

## Existing requested contract

These requirements were supplied by the user before this interview and do not need to be re-decided:

- Share current valid source using UTF-8 and gzip in an unpadded Base64url payload, with `#guide=v1.<payload>`. Prefix the compressed bytes with ASCII `MCG` and one unsigned byte containing the actual document major version, as approved at Q71. Sharing codec version 1 is independent of the `.mcguide` format version. Preserve complete current source text, including metadata, prose, comments, and formatting, subject to the explicitly approved LF normalization at Q77; do not reconstruct it from compiled blocks or expand ranges. The codec itself round-trips its input exactly; viewer ingress/migration normalization is a separate, visible source change.
- Validate current source before generating a link. Invalid drafts use existing diagnostics; do not share the last valid preview instead. Decode and validate incoming content before replacement and protect unsaved work.
- Recommend a maximum of 8,000 characters for the complete final URL, including app address and prefix. This is a compatibility recommendation, not a universal browser limit or a hard decoder ceiling. Above it, recommend Download .mcguide and offer Copy long link anyway explicitly.
- Include guide text only. Assets and resource packs remain local. Embedded links are snapshots with no application backend, provide no encryption, and need an app address reachable by recipients. Fragments are decoded locally and are not part of the HTTP request.
- Keep AI disclosure, browser draft recovery, local-file open/save, and migration behavior compatible. Failed, canceled, or declined candidate imports must preserve the active workspace.
- A separate requested mode puts an external guide-file URL in an app link. Its content can change, requires network access and suitable hosting, and needs its own security policy. It must not silently introduce an application backend/proxy or fetch assets.

## Accepted decisions — Q63–Q91

- **Q63 — Import trigger:** once disclosure and local draft recovery finish, automatically import a valid embedded snapshot if the workspace has no unsaved changes. If unsaved work exists, offer replacement/cancel with read-only candidate source inspection and a Download current .mcguide action before replacement. Existing migration and expansion-budget approvals still apply; automatic import does not approve higher limits. Q81 separately requires an explicit Load action before external URL fetching.
- **Q64 — Imported file identity, amended by user:** give an accepted embedded snapshot the default suggested filename `unnamed.mcguide`. Add an optional guide `name:` field: `name: ex` supplies the suggested filename `ex.mcguide`. Clear any previous local writable handle and mark the imported guide unsaved so its first explicit save uses Save As/download. Browser draft recovery may retain it; no automatic disk save. Q68–Q70 settle metadata scope, validation, filename precedence, and safety policy below.
- **Q65 — Fragment lifecycle:** remove only the sharing fragment after a successful import, avoiding an outdated snapshot being reapplied on reload. Retain it when decoding/validation fails or the user cancels, so the original link remains available to retry. Do not remove unrelated disclosure navigation state.
- **Q66 — App address:** construct outgoing links from the current app origin and pathname, preserving any deployment subpath while replacing the query and fragment. No configurable public app address in the first version. Explain when the current address is local and therefore may not work for recipients, as already required by the original feature.

- **Q67 — Binary envelope, amended at Q71:** Base64url-encode ASCII `MCG`, the one-byte document major, and gzip-compressed UTF-8 source, retaining outer `#guide=v1.`. Check the prefix before decompression and reject missing/unsupported prefixes clearly; do not silently guess legacy layouts. Prefix bytes count toward the complete-URL budget. This is format identification, not encryption or author authentication.
- **Q68 — Name metadata:** add optional, unique, nonempty, single-line top-level `name:` metadata in format 2, before the first `begin`. It supplies a filename stem and is independent of the existing rendered `title:`. Allow spaces and Unicode as plain name text; no material/coordinate-reference actions in this field. Duplicate or blank fields are validation errors. The field applies to local and shared guides, not just snapshots.
- **Q69 — Filename precedence:** use `name` for new-file, Save As, and download suggestions; otherwise keep an existing local filename when available, falling back to `unnamed.mcguide`. Ordinary Save retains an existing file's name/handle and does not rename it when metadata changes. Append `.mcguide` once, avoiding a doubled extension when the name already ends with it.
- **Q70 — Filename safety:** preserve authored metadata, but normalize the generated filename suggestion to a single safe filename rather than a path. Replace filesystem-forbidden separators/characters and controls with `_`, remove unusable surrounding dots/spaces, and use `unnamed` for an unusable or reserved result. Show a nonfatal warning with the actual suggested filename whenever this changes the authored name. Concrete cases appear below.

- **Q71 — Document-major header:** use three ASCII magic bytes `MCG` followed by one unsigned byte containing the actual `.mcguide` document major version, then gzip-compressed UTF-8 source. Keep `#guide=v1.` as the independent sharing-codec version. For format 2, the four prefix bytes are hexadecimal `4D 43 47 02`; format 1 uses `4D 43 47 01`. Derive the byte from the validated source header, not the app release or a hardcoded current format. Reject an unsupported document major before decompression and verify the decoded source header matches the binary major before importing. Header/source disagreement is an error. Future majors outside the one-byte domain require a new sharing codec rather than truncation.
- **Q72 — URL-length policy, amended by user:** do not impose compressed-envelope or decompressed-source byte caps on embedded-link loading. If the browser supplies the link, attempt decoding and normal validation regardless of its length. Link creation uses the actual complete serialized URL length for the existing 8,000-character recommendation, with Download .mcguide and explicit Copy long link anyway above it. There are no additional byte caps on link creation. The proposed 1 MiB/8 MiB limits were rejected. Existing construction-operation budgets and approvals remain separate; this does not authorize unlimited block expansion or promise unlimited browser memory. Q85 extends the no-cap/no-timeout policy to external downloads.
- **Q73 — Link visibility and clipboard:** always show the complete selectable prepared URL, with a Copy button, rather than exposing it only on clipboard failure. Also try automatic copying where permitted, within the accepted URL-length policy. If clipboard access is missing, denied, or no longer permitted after asynchronous preparation, keep manual selection and a fresh Copy action available. Never report Copied before success. Above the recommendation, automatic copying must wait for the explicit Copy long link anyway action; always-visible text and the download alternative remain available.
- **Q74 — Names in invalid/pending drafts:** derive filename suggestions from the current source's top-level metadata, not the last compiled guide. A unique nonempty valid name can supply a suggestion even if unrelated build text is invalid. If metadata is absent, blank, or duplicated, use the existing local filename when available, otherwise `unnamed.mcguide`, and retain any relevant diagnostics. For a present valid metadata field, Q70's filename sanitization/fallback still applies. Raw-source saving remains available.
- **Q75 — LF preference:** use Linux-style LF consistently across platforms rather than retaining CRLF or mixed line endings. Q77 settles normalization timing, notices/dirty state, and the explicit amendment to earlier source-preservation guarantees.
- **Q76 — Browser codec availability:** use built-in gzip compression/decompression with feature detection for the initial version. If unavailable, explain that link sharing/loading needs a supported browser and offer the existing local-file path. Do not silently use a server or add another codec dependency as a fallback.

```text
#guide=v1.<Base64url(ASCII("MCG") || uint8(document_major) || gzip(UTF8(source)))>
```

- **Q77 — LF normalization boundary:** normalize CRLF to LF when source is accepted into the viewer from a file, shared link, or recovered draft, and keep subsequent edits/saves/shares in LF. CLI migration emits LF source too, after successful original-version validation. Notify when viewer normalization changes source and mark the in-memory copy unsaved against its original baseline; never write a file automatically. Preserve all non-line-ending characters, BOM, and final-newline presence. Source inspection of a staged candidate remains read-only and does not normalize the active workspace. This explicitly amends previous line-ending-preservation guarantees, including older/invalid viewer file handling and CLI migration output: normalization alone never changes a format header, fixes errors, or authorizes migration. CLI validation stays read-only; invalid CLI migration still produces no transformed source.
- **Q78 — Background work and cancellation:** prepare/decode/validate shared candidates away from the interactive UI, with a visible status and Cancel action. Keep the active workspace usable until acceptance. Cancellation/obsolete results must not commit source, engine, file handle, or save baseline. Do not introduce a byte or fixed elapsed-time rejection limit through this work. Existing operation-budget approvals still apply.
- **Q79 — Invalid decoded guide:** when decoding succeeds but guide validation fails, show diagnostics with read-only source inspection and Download .mcguide for the decoded text, while preserving the active workspace. Downloads follow Q77's LF output policy; inspection may retain the original decoded text. Do not automatically load invalid content into the main editor. Malformed Base64url/gzip/UTF-8 has no valid decoded-source download; show the codec error instead. Supported invalid older source still receives its migration-needed warning and is not migrated.

- **Q80 — External locator:** use `#url=<percent-encoded absolute URL>` for an external guide-file link, separate from `#guide=v1.<payload>`. Q82 permits HTTPS only. Encode/decode the locator once with URL/URLSearchParams, not ad hoc string splitting. Reject repeated feature parameters and simultaneous `guide`/`url` inputs rather than guessing precedence.
- **Q81 — Network trigger:** after disclosure and local recovery, display the remote target host and require an explicit Load action before any request to it. Make the complete target URL inspectable. This permission concerns contacting that host, distinct from later draft-replacement consent; no request should be sent merely to render the target preview.
- **Q82 — Transport policy:** permit arbitrary HTTPS hosts whose responses can be read under browser CORS rules, with no hosting allowlist. Reject other schemes and URLs with username/password. Send no cookies or other Fetch credentials or authorization headers; use no-referrer. Do not add a proxy for unreadable responses. Query-string tokens, if present, still reach the selected host and must not be copied into routine diagnostics.
- **Q83 — Redirects:** reject redirects initially and ask for the final direct/raw-file URL. Do not follow a redirect and then inspect the final address as a substitute for this policy.
- **Q84 — Obvious local destinations:** reject loopback/private/link-local IP literals and obvious local hostnames such as localhost and .local names for this remote-link mode. Use URL parsing/canonicalization before classification. Treat this as a reduction in obvious local targeting, not a guarantee about hostname resolution or browser-level network isolation.

- **Q85 — External download limits:** extend the no-fixed-byte-cap/no-automatic-timeout approach to remote guide responses as well. Show download/processing status and Cancel, keep the workspace usable, and retain the existing guide-operation budget/approval. Do not equate transport completion with permission for unlimited block expansion. Native network/browser failures still produce errors; this is not a promise of unlimited capacity.
- **Q86 — Response text:** accept strict UTF-8 guide text regardless of filename suffix or response MIME type, including generic or missing MIME. Require a successful readable HTTP response and local parser validation. Treat all downloaded content as data, never HTML/script; an HTML login/error page receives guide diagnostics rather than being rendered. The remote mode loads text `.mcguide` source, not a binary share envelope.
- **Q87 — Remote import consistency:** after the explicit Load and successful validation, use the same clean-workspace automatic import and unsaved-work replacement guard as embedded links. Apply the same name/unnamed filename suggestions, detached file handle, unsaved state, LF normalization, and migration/operation-budget rules. Import the exact staged response without a second fetch. Clear the external locator only after successful import; retain it after failure/cancellation.
- **Q88 — URL-entry UI:** add File → Open URL… with an external URL input, explicit Load, and a Copy URL link action that shows/copies an app `#url=` locator for the entered target without fetching it. Regular Copy share link continues to embed current source as a snapshot. Reuse always-visible link text, current-app address construction, actual complete-URL length warning, and clipboard behavior. External locators are mutable remote references; importing them does not create automatic synchronization.
- **Q89 — Integrity scope:** defer optional expected-content-hash pinning in the initial version. External locators may serve changed content on a later load; use an embedded share link when an immutable text snapshot is wanted. Do not claim that URL scheme, filename, magic prefix, or CORS authenticates a guide author.

- **Q90 — Additional special-use destinations:** also reject unspecified addresses (`0.0.0.0`, `[::]`), shared carrier space (`100.64.0.0/10`), and deprecated IPv6 site-local (`fec0::/10`) in the external-link mode, applying the embedded IPv4 classification to mapped IPv6 forms. These are additions to Q84's private/loopback/link-local scope. Other special-use/documentation ranges are not silently equated with private space. This remains a literal/name check, not a DNS-isolation guarantee.
- **Q91 — Filename length:** cap generated filename suggestions at 200 UTF-8 bytes including the `.mcguide` suffix. Shorten only the suggested stem at a Unicode-scalar boundary, preserve source metadata, and warn with the resulting filename. This is a conservative product policy, not a guarantee of acceptance by every OS, filesystem, or enclosing path. The limit affects filename suggestions only, not source size, URL loading, or guide capacity.

## Codec and URL acceptance rules

Outgoing links contain the exact validated current source, not a reconstruction of compiled geometry or the last valid preview. Validate the source version before encoding; prefix its actual original major, including format 1 if it is being shared before migration. Codec version `v1` always means:

```text
binary = ASCII("MCG") || uint8(document_major) || gzip(UTF8(source))
payload = Base64url(binary), with no padding or line breaks
link = current_app_origin_and_path + "#guide=v1." + payload
```

The first three bytes are hexadecimal `4D 43 47`; the fourth is a binary integer, not an ASCII digit. No `MCG1` ASCII header or raw-gzip legacy fallback is shipped. Decode the sharing parameter once, then require a nonempty URL-safe Base64 alphabet, no `=`, no whitespace, a possible unpadded length, and canonical unused bits (re-encoding must match). Reject unsupported codec versions, incomplete/wrong magic, unsupported document majors, malformed/truncated gzip, checksum failures, trailing compressed garbage, multiple gzip members, malformed UTF-8, and header/source version disagreement. Consume the gzip stream completely before accepting the text. Do not silently substitute Unicode replacement characters; retain a leading BOM. Source that cannot round-trip through UTF-8 exactly must not be encoded with silent substitutions.

Header/source agreement is checked before any format migration. Native gzip implementations may produce different compressed bytes; equality means recovered source equality, not identical compressed output. LF normalization belongs to viewer acceptance or CLI migration, not the codec. The codec preserves its input's comments, material/coordinate text, Unicode, whitespace, BOM, and final-newline presence exactly.

Measure the actual serialized final URL, including deployment subpath, the outer codec prefix, and the four-byte binary prefix encoded within the payload. For gzip length `n`, the Base64url length is `ceil(4(n + 4) / 3)`. A final length of 8,000 fits the recommendation; 8,001 gets the long-link warning. This is neither a loader cap nor a compatibility guarantee. Loading/decoding/downloading has no app-imposed byte cap or automatic timeout; operation-budget approval still precedes expensive block expansion.

Recognize the two feature keys `guide` and `url` with case-sensitive spelling. Repeated feature keys and simultaneous embedded/external inputs are errors even if values match. An unrelated fragment alone is navigation, not a guide. Preserve the existing `#ai-disclosure` entry point; opening disclosure through the header link must not overwrite a pending sharing fragment. Successful import removes only its current feature locator without creating an extra history entry; failed/declined/canceled imports retain it. Never clear a newer locator when an older operation finishes.

## Name metadata and filename rules

Add the optional metadata field before the first step in format 2:

```mcguide
mcguide 2
minecraft: 26.3
name: village-bridge
title: Village [stone] bridge
begin
description:
Build the first support at @0,0,0.
+ stone @ 0,0,0
end
```

Trim field-value surrounding whitespace like other metadata. Missing is allowed; empty or duplicated fields are validation errors. It remains plain text, independent of title rendering. A line `name: ex` inside an existing description remains prose, including in migrated format-1 documents. Valid format-1 source cannot already contain this new top-level metadata, so adding it needs no further prose escape or automatic name insertion during migration.

Derive suggestions from the current source header, including during pending validation or unrelated build errors. Prefer its unique nonempty name, then the same guide's existing local filename, then `unnamed.mcguide`. A newly accepted shared/remote guide has no inherited local filename or writable handle; never borrow the previous guide's identity. Ordinary Save with a current handle retains its real file target. Save As/new files/downloads use the suggestion, and a user-selected real filename becomes the guide's current local filename after saving.

For a suggestion, recognize one existing `.mcguide` suffix case-insensitively and append the canonical lowercase suffix once. Preserve an unrelated suffix as part of the stem (`bridge.txt` becomes `bridge.txt.mcguide`). Replace `< > : " / \\ | ? *` and Unicode control characters with `_`. Remove surrounding ASCII spaces/periods from the stem. Empty stems and case-insensitive reserved device names fall back to `unnamed`; device reservation also applies before a further dot/extension. Include `CON`, `PRN`, `AUX`, `NUL`, `COM1`–`COM9`, `LPT1`–`LPT9`, and the documented superscript `¹`, `²`, `³` COM/LPT forms.

Limit the resulting filename, including `.mcguide`, to 200 UTF-8 bytes by shortening the stem at a Unicode-scalar boundary. Recheck trimmed/empty/reserved results after shortening. Keep the extension intact. Sanitization/fallback/truncation produces a nonfatal diagnostic showing the actual suggestion; normal extension addition/case recognition alone needs no warning. Never rewrite metadata as part of this process. This rule does not impose a guide/text/URL limit and does not guarantee every enclosing filesystem path will accept a filename.

| Name/case                                     | Suggested filename or behavior                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------ |
| No name in a shared guide                     | `unnamed.mcguide`                                                                          |
| `name: ex`                                    | `ex.mcguide`                                                                               |
| `name: ex.mcguide` or `name: ex.MCGUIDE`      | `ex.mcguide`, without another suffix                                                       |
| `name: bridge.txt`                            | `bridge.txt.mcguide`                                                                       |
| `name: farm/west`                             | `farm_west.mcguide`, warning                                                               |
| `name: a:b`                                   | `a_b.mcguide`, warning                                                                     |
| `name: ..bridge..`                            | `bridge.mcguide`, warning                                                                  |
| `name: .mcguide`, `con`, `NUL.txt`, or `COM¹` | `unnamed.mcguide`, warning                                                                 |
| 49 four-byte emoji as the stem                | 48 emoji plus `.mcguide` (200 bytes), warning                                              |
| Blank/duplicate name in an editable draft     | Metadata error; use existing filename or `unnamed.mcguide` for raw-source save suggestions |

## External destination and response rules

Validate the external URL locally before enabling Load or Copy URL link. Require an absolute HTTPS URL with no username/password and apply canonical URL parsing first. Loading, target preview, URL validation, and generating the locator are distinct: validation/preview/link generation never fetches the guide. Do not prefetch, probe a remote MIME type, resolve it through an app service, or load a favicon merely to display the target. An explicit Load authorizes that exact inspected target, not a later edited target or redirect. Display host prominently, with the full URL inspectable; omit secret-bearing query text from routine errors/logs.

Match obvious local names case-insensitively after URL domain normalization and removal of a final DNS root dot for comparison. Reject `localhost`, its subdomains, and `.local` names. Ordinary lookalikes such as `localhost.example.com` or `127.0.0.1.example.com` are not literal local addresses; their DNS destination is not guaranteed by this policy.

| Address category                 | Rejected values/ranges                                                           |
| -------------------------------- | -------------------------------------------------------------------------------- |
| IPv4 loopback/private/link-local | `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` |
| Additional IPv4                  | Unspecified `0.0.0.0`, carrier shared `100.64.0.0/10`                            |
| IPv6 loopback/private/link-local | `::1/128`, `fc00::/7`, `fe80::/10`                                               |
| Additional IPv6                  | Unspecified `::`, deprecated site-local `fec0::/10`                              |
| IPv4-mapped IPv6                 | Classify the embedded IPv4 value using the same rejection table                  |

Alternative IPv4 spellings, percent-encoded host text, IPv6 compression, and mapped-address hexadecimal serialization cannot bypass checks on the canonical address. Do not silently turn this into an allowlist of every globally routed address or a blanket ban on all IANA special-use ranges. Browser network controls still apply; hostname filtering does not establish DNS/rebinding isolation.

Fetch a readable successful response using credentials omit, no added authorization headers, no-referrer, and redirect error. CORS/network/status/redirect failures offer a useful error and local-file alternative without creating a proxy or bypass. Show status and Cancel while fetching/decoding/validating; do not introduce byte/elapsed-time caps through Content-Length checks. Read only the candidate response; do not follow URLs in the guide or fetch remote assets. Strictly decode UTF-8, preserving BOM, regardless of MIME/suffix. Treat HTML/error-page bodies as text; never insert them as HTML or execute them. The external response is plain guide source, not a share binary envelope.

## Transactional import and asynchronous behavior

1. Recover local source, save baseline, and prior valid preview. Coordinate actual AI disclosure dismissal before import/fetch dialogs; completion of disclosure setup alone is insufficient. New fragment navigation can start the same workflow in an already running app, with the same guards.
2. Embedded inputs decode locally; external inputs display their target and wait for Load. Work on an isolated candidate away from the interactive UI. Do not call the current successful-load path as if it were nonmutating validation.
3. Validate the original format/header and operation budget before applying a format migration. Provide source inspection and the already approved limit-raising flow where needed; a URL/requested-budget field grants no approval. Normalize accepted viewer source to LF and apply only approved migrations. Unsupported/invalid older files are never migrated; LF normalization is not migration.
4. Before replacement, recheck current unsaved work and the candidate/request identity. If dirty, offer Open/Cancel, read-only candidate inspection, and Download current guide. Downloading a copy is not itself consent to replacement. Edits made during loading must receive this same protection.
5. Commit accepted source, ready valid preview, new identity, and unsaved state together; detach the old file handle and clear coordinate selection. Persist the accepted draft through the existing local recovery path, never to disk automatically. Frame/select the imported guide through existing file-open behavior. Clear only the locator for that accepted operation.

Every background task/result must carry an identity. Cancel, a newer target/load/navigation, or an intervening replacement of the active guide makes obsolete results unable to commit. Abort pending network work and stop background processing where possible; ignore late messages. Recheck source identity for outgoing validation/compression too: a result superseded before preparation completes must not be presented or automatically copied as the current source's link. A prepared/copied link remains a snapshot; later changes do not update it.

Failures or declined/canceled candidates preserve active source, filename, handle, save baseline, preview, step/selection, and persisted local draft. Invalid decoded guide text may be inspected/downloaded with diagnostics; it is not automatically opened into the editor. Its download follows LF output policy. Codec failure does not offer a supposedly decoded guide. A candidate's format/normalization notices must describe the source change without claiming the original file was written. Browser/resource failure can still occur despite no application cap; report recoverable errors without claiming unlimited capacity.

## UI, tooling, and acceptance

File → Copy share link validates/prepares an embedded snapshot and presents its full selectable URL, actual complete length, Copy state, and Download .mcguide. Keep it visible after successful automatic copying. At lengths above 8,000, use explicit Copy long link anyway instead of automatic copying. File → Open URL… contains the inspected external input, explicit Load, and Copy URL link; copying a locator never fetches it. Both use the current app origin/path without inherited query/fragment. Explain local app-address reachability. Existing View/Assets controls and the logo/AI:X disclosure action keep their behavior.

Use the shared Rust grammar/version/metadata/validation/migration rules across browser, CLI, and authoring tools. Add name metadata to the model/WASM/UI/editor keywords/completion when shipping. Keep filename derivation independent of expensive world expansion. Update the portable AI skill and format reference with name metadata, LF policy, codec layout, sharing versus remote mutability, source inspection, migration, and operation-budget approval. Expected-content-hash pinning, a proxy/backend, automatic remote refresh, remote assets, and a new binary file-download format are outside this initial feature.

Required acceptance scenarios (to implement; these are not claimed passing tests):

1. Codec round trips retain source including BOM, Cyrillic, emoji, combining text, comments, whitespace, CRLF at the codec boundary, and final-newline presence. Viewer/CLI LF transformations happen at the specified boundaries with correct notices/dirty state. Compare recovered text rather than gzip byte equality.
2. Invalid alphabet/padding/canonical bits, unknown sharing codec, wrong/truncated magic, unsupported document major, incomplete/bad-checksum/trailing/multi-member gzip, bad UTF-8, and header/source disagreement fail before import. Exactly 8,000 versus 8,001 final characters exercises the recommendation; loading does not apply that limit or the rejected byte caps.
3. The metadata/filename table passes through parser/CLI and UI suggestions, including duplicate/blank names, Unicode, reserved names, controls, suffix case, byte-boundary truncation, and saving an invalid/pending draft without using stale compiled metadata. Existing Save never changes its target because name metadata changed.
4. URI scheme/userinfo/conflict checks and the address table cover canonical and alternative literal forms, localhost subdomains/root dots/Unicode normalization, `.local`, IPv4-mapped IPv6, and domain lookalikes. No test establishes full DNS isolation. Network tests use controlled fixtures, not arbitrary local services.
5. External loading requires Load before any target request; omit credentials/referrer and reject redirects before following. Exercise CORS denial, network/TLS errors, HTTP errors, readable HTML, MIME-less text, invalid UTF-8, partial/slow content, Cancel, and retry. A valid candidate imports the same staged bytes without refetch or later autosynchronization.
6. Clean/dirty startup, draft recovery, disclosure dismissal, in-app hash changes, unsupported/invalid legacy guides, LF-only changes, operation-budget approvals, and manual migration preserve the shared import rules. Loading/copying never writes disk automatically or carries a previous guide's handle into a new import.
7. Canceling, newer loads/navigation, edits while pending, replacing a guide while pending, late worker/network completion, and delayed draft/disclosure work cannot overwrite newer local work or clear a newer fragment. Progress/Cancel remain usable without adding a hidden timeout/size rejection.
8. Clipboard success/denial/missing API/expired activation/native-gzip absence, selectable links, explicit long-link copying, Downloads, and local-address explanations are usable by keyboard and screen reader. Assets remain local and disclosure navigation preserves pending link state.

## Confirmation

The user confirmed the complete contract at Q92 on 2026-12-06. No feature code or AI-skill update has started. The next prioritized interview is multiple configurable placeholder IDs.

## Existing evidence

See [embedded-sharing research](../research/url-sharing.md) and [external-URL security research](../research/remote-guide-loading.md) for primary sources and repository findings. The current successful WASM compilation call replaces the active engine, so candidate validation must be isolated from the active workspace until acceptance. Current source-editor edits normalize line separators; codec exactness alone does not establish original-file byte preservation. Disclosure setup completion is not the same event as dismissal of its modal.

No new runtime checks have been performed for this interview draft. Research and earlier codec probes are evidence with the scope stated in their notes, not an implemented sharing feature.

### Name metadata integration facts

The current parser rejects top-level `name:` but already accepts `name: ex` as literal prose after `description:`. A metadata-only extension therefore needs no additional version-1 prose rewrite; do not recognize it globally or inside descriptions. Existing `title:` is presentation metadata with material references and does not determine filenames. See [parser](../../crates/mcguide-core/src/parser.rs) and [compiler](../../crates/mcguide-core/src/compile.rs).

Current [storage](../../web/src/storage.ts) passes filenames directly to the save picker/download attribute without application-level sanitization. Save uses an existing handle; Save As asks for a new target. The current [UI](../../web/src/main.ts) permits saving invalid or pending raw source while compilation retains the last valid guide, so deriving a filename solely from the compiled guide can use stale metadata. No `name` field is present in the Rust/WASM/browser guide models or editor keywords yet. These are read-only source findings, not new runtime verification.

### Filename and destination edge evidence

A read-only follow-up checked [Microsoft filename conventions](https://learn.microsoft.com/en-us/windows/win32/fileio/naming-a-file#naming-conventions), [URL host parsing](https://url.spec.whatwg.org/#host-parsing), the [IANA IPv4](https://www.iana.org/assignments/iana-ipv4-special-registry/iana-ipv4-special-registry.xhtml) and [IPv6](https://www.iana.org/assignments/iana-ipv6-special-registry/iana-ipv6-special-registry.xhtml) registries, [localhost semantics](https://www.rfc-editor.org/rfc/rfc6761.html#section-6.3), and [.local semantics](https://www.rfc-editor.org/rfc/rfc6762.html#section-3). Reserved filename stems remain reserved when an extension is appended; include case-insensitive names and superscript COM/LPT variants in acceptance cases. Length caps and replacement characters are application choices.

Read-only Node URL probes canonicalized `127.1`, `2130706433`, `0x7f000001`, `0177.0.0.1`, `%31%32%37.0.0.1`, and `127.0.0.1.` to `127.0.0.1`; `0xa000001` to `10.0.0.1`; and `0300.0250.1.1` to `192.168.1.1`. IPv4-mapped `[::ffff:127.0.0.1]` becomes hexadecimal `[::ffff:7f00:1]`. Domain canonicalization lowercases/normalizes names but can retain a trailing DNS root dot; remove it only for comparison with localhost/.local rejection rules. No local/LAN destinations were contacted. These probes are parser evidence, not a passing loader/security test.
