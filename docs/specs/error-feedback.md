# Error feedback

Status: reported during the materials-excluded steps interview. Design and
implementation are pending; no error-handling changes have been approved.

## Reported issue

The user's screenshot shows “Rust background processing failed.” in a green
toast. The error appears with the same presentation used for routine messages,
exposes an implementation detail, and offers no recovery action.

Current implementation confirms that `reportError` forwards error text to the
shared toast. The toast uses accent/added colors and automatically disappears
after 5.5 seconds. Its live-region role is `status`. The worker failure message
originates in `web/src/core.ts`.

## Open decisions

- Error severity styling and an appropriate accessible announcement.
- User-facing wording that names the affected operation, with technical details
  available separately when useful.
- Persistence, dismissal, and a recovery action supported by the actual failure
  handling. The screenshot alone does not establish a safe retry or reload path.

This is a separate follow-up to the materials-exclusion feature.

## Evidence

- [Toast and error reporting](../../web/src/main.ts)
- [Toast styling](../../web/src/styles.css)
- [Live-region markup](../../web/src/layout.ts)
- [Worker failure](../../web/src/core.ts)
