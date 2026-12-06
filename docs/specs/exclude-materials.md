# Materials-excluded steps

Status: interview in progress. The user requested grilling followed by
implementation and accepted Q1–Q4. Counting edge cases and the final contract
still need confirmation; feature code has not been changed.

## Accepted decisions

- **Q1 — Field:** optional step-level `exclude-materials: true` or `false`,
  default false. It belongs before `description:`. Duplicate fields and any
  other values are validation errors. It applies only to its own step.
- **Q2 — Meaning:** excluded additions represent already-available blocks. They
  require no additional materials and can supply later placements after removal,
  under the existing reusable-block assumption. Ten excluded stone cells removed
  and reused elsewhere require zero additional stone. Do not skip their deltas
  during accounting.
- **Q3 — Presentation:** replay, previews, validation, highlights, and authored
  instruction counts stay unchanged. Show a Materials excluded indication and
  explain exclusion in Resources and Copy list.
- **Q4 — Compatibility:** optional format-2 extension. Existing guides keep their
  behavior; format 1 must migrate before using it. Update Rust validation, editor
  completion, documentation, and AI authoring guidance together. Older viewers
  may reject files using the new field.

## Open decisions

Availability timing, final-only attribution, removals/replacements, placeholder
resolution edge cases, and mixed combined-step presentation remain under review.

The [existing resource contract](resources-summary.md) and
[domain glossary](../../GLOSSARY.md) provide the current terminology and baseline.
