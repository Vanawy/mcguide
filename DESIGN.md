---
name: MCGuide
description: A readable light interface for local Minecraft build guides.
colors:
  canvas: "#aab8c3"
  surface: "#ffffff"
  surface-subtle: "#f7f9fa"
  surface-hover: "#eef2f4"
  text: "#202a31"
  muted: "#596773"
  border: "#d6dfe4"
  border-strong: "#7d8f9b"
  accent: "#2e6944"
  accent-hover: "#235638"
  on-accent: "#ffffff"
  accent-soft: "#e9f2e7"
  selection: "#dcebd7"
  added: "#286140"
  removed: "#b42332"
  error-soft: "#fff1f2"
  error-border: "#e8b3ba"
  warning: "#80500e"
  warning-soft: "#fff8e6"
  warning-border: "#d7bd85"
  grid-major: "#879aa8"
  grid-minor: "#9faeba"
  overlay-added: "#187640"
  overlay-removed: "#c42f42"
  axis-z: "#245fa5"
  axis-z-soft: "#edf4ff"
typography:
  headline:
    fontFamily: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
    fontSize: 24px
    fontWeight: 600
    letterSpacing: -0.7px
  title:
    fontFamily: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
    fontSize: 18px
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: -0.2px
  body:
    fontFamily: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
    fontSize: 16px
    lineHeight: 1.6
    fontWeight: 400
  action:
    fontFamily: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
    fontSize: 14px
    fontWeight: 600
  label:
    fontFamily: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
    fontSize: 13px
    fontWeight: 600
    letterSpacing: 0em
  caption:
    fontFamily: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif
    fontSize: 12px
    fontWeight: 400
    letterSpacing: 0em
  code:
    fontFamily: '"SFMono-Regular", Consolas, "Liberation Mono", monospace'
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.8
  wordmark:
    fontFamily: ui-monospace, "SFMono-Regular", Consolas, monospace
    fontSize: 23px
    fontWeight: 700
    letterSpacing: -0.7px
rounded:
  control: 7px
  card: 8px
  floating: 9px
  dialog: 13px
  chip: 5px
spacing:
  tight: 4px
  compact: 8px
  group: 12px
  panel: 16px
  outer: 24px
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: 9px 14px
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
    textColor: "{colors.on-accent}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: 9px 14px
  button-quiet:
    backgroundColor: transparent
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: 9px 14px
  button-selected:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.added}"
    rounded: "{rounded.control}"
  button-disabled:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.muted}"
  number-input:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.text}"
    rounded: "{rounded.chip}"
    padding: 7px
  step-chip:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.added}"
    rounded: "{rounded.chip}"
    padding: 3px 6px
  step-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.card}"
  step-navigation:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    padding: 8px
  build-log:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: 0px
    width: auto
    height: clamp(180px, 26vh, 260px)
  menu-trigger:
    backgroundColor: transparent
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: 7px 10px
  menu-popup:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.card}"
    padding: 5px
    width: 270px
  projection-control:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.text}"
    rounded: "{rounded.card}"
    padding: 3px
---

# Design System: MCGuide

## Overview

**Creative North Star: "Local build workbench"**

MCGuide uses a restrained light interface for reading Minecraft build instructions and inspecting textured builds. White panels, a medium slate canvas, and dark slate text keep the build visible; forest green identifies actions and selection. Familiar controls and readable task text take priority over decoration.

This records the existing light theme and previously agreed header identity. It does not introduce a new visual direction. The stylesheet is the implementation source; keep these extracted tokens synchronized when it changes. Rendered review of the theme remains unverified; see `VERIFICATION.md`.

**Key Characteristics:**

- Light surfaces with a restrained forest-green accent.
- System typography, compact controls, and readable build-log prose.
- Shared palette across the browser UI, source editor, and 3D viewport.

## Colors

### Primary

Forest green (`accent`) marks primary actions, focus, and source folds. Deep forest (`accent-hover`) marks primary hover. Pale green (`accent-soft`) and the stronger selection tint (`selection`) identify selected controls, steps, and editor text.

### Neutral

White (`surface`) carries panels and dialogs. Medium slate (`canvas`) carries the viewport and thumbnails, increasing separation from pale glass details; mist (`surface-subtle`) carries gutters and secondary surfaces. Slate ink (`text`) is the default foreground; muted slate (`muted`) supports secondary information. Divider gray (`border`) separates regions; stronger slate (`border-strong`) defines controls. Major and minor grid colors belong only to the 3D measuring grid.

### Status and changes

Build green (`added`) and removal red (`removed`) accompany `+` and `−` labels. Red error surfaces and borders support diagnostics. Amber (`warning`) and its pale surface and border support warnings. The two overlay colors provide stronger wireframes over the light viewport; removed geometry remains a ghost overlay. White (`on-accent`) is reserved for primary action text.

**The Shared Palette Rule.** Keep the browser UI, CodeMirror, and Three.js canvas on the same semantic color tokens.

CodeMirror consumes the CSS variables with light mode enabled. Three.js reads canvas, grid, and overlay colors when creating the viewport. One light theme is implemented; there is no theme switcher. Token names above correspond directly to custom properties in `web/src/styles.css`.

## Typography

System sans carries the UI and build-log prose. Source, coordinates, and the wordmark use monospace. There is no separate display face. Token roles preserve observed sizes rather than introducing a new scale.

- **Headline:** dialog headings.
- **Title:** selected-step headings in the build log.
- **Body:** build instructions, with a comfortable line height.
- **Action / label / caption:** buttons, panel headings, and secondary step metadata.
- **Code / wordmark:** source editing and the compact text identity. Use tabular numerals for step counts and coordinates where implemented.

Prefer sentence case and normal tracking for panel labels. The desktop guide heading is 19px, reducing to 18px at the middle breakpoint and 16px on narrow layouts. Step-card titles remain 14px.

**The Reflow Before Shrinking Rule.** Reflow workspace regions before reducing task text or control sizes.

## Layout

A fixed-height header sits above the workspace. The default grid has a 244px step rail, a flexible viewport with a 340px minimum, and a 390px source pane. Hiding source releases its column. The desktop header is 60px tall and combines File, Editor, View, and Assets menus, the filename, projection buttons, Frame build, and the highlight toggle. There is no separate viewport toolbar. The source panel heading is 49px tall. The step rail opens directly with the guide title, then one metadata row containing the step-count badge and change count. There is no separate Build sequence heading. The target Java version sits beside the filename.

At widths of at least 1650px, the rail and source pane expand to 270px and 450px. At 1250px or below, they use 210px and 340px. At 1000px or below, the rail is 190px, source becomes a fixed overlay, and the header uses two rows within 104px. At 650px or below, header groups stack within 184px; steps become a 190px horizontal strip below the viewport, with 155px cards. The narrow workspace retains a 740px minimum height and may scroll on short screens.

Observed spacing values are captured in the frontmatter; they are recurring values, not an enforced mathematical scale. Related controls sit close together, while panel interiors and dialogs have more room. Instructions dock below the viewport with a collapsible body; they never float over geometry. Slices and the transparent orientation helper remain over the canvas. Previous and Next step, one step count, a hollow progress ring, and Collapse share the instructions header. There is no separate navigation footer or duplicate instructions heading.

## Elevation & Depth

Ordinary panels and cards are flat, separated by borders and surface tints. Floating panels and dialogs use soft, offset shadows. The diagnostic toast and editor completion tooltip also retain their implemented borders. The native dialog backdrop dims the workspace without decorative blur.

- **Overlay shadow:** application menus, slices, empty asset notice, toast, editor completion, and source overlay.
- **Dialog shadow:** asset settings and AI disclosure.

Exact shadow values, backdrop color, and motion timings live in `.impeccable/design.json`, since they are extensions beyond the supported frontmatter groups.

**The Flat Panels, Lifted Overlays Rule.** Use borders for ordinary panels and soft offset shadows for floating surfaces.

## Shapes

Controls use gently rounded corners, step cards slightly rounder corners, and floating panels or dialogs larger corners. Radius tokens preserve these existing roles. The orientation helper has no opaque circular backplate. Its transparent 128px render area preserves existing axis picking. The docked instructions have square corners and a separating border. Selected cards have a full green border and tinted surface. Block icons remain pixelated assets rather than decorative illustrations.

## Components

### Buttons

Primary actions use forest green with white text, darkening on hover. Secondary actions use white, a visible border, and dark text. Quiet actions are transparent until hover. Selected controls use a pale green tint and green text. Disabled buttons use muted text and a subdued surface, overriding hover. All controls retain the 2px green focus outline with a 3px offset. Background and border transitions last 0.15s.

### Inputs and chips

Slice number fields use a subtle surface, a strong border, a small radius, and 7px padding. Native checkboxes and range inputs use the accent color. The step-count chip is informational: pale green with green text and a neutral border; it is not an interactive pill.

### Cards and navigation

Step cards combine a neutral thumbnail canvas, title, change counts, and a small step number. Selection adds a green border and tint, including a stronger thumbnail tint. The narrow layout scrolls cards horizontally. Previous/next navigation shares the instructions header with a single step count and a hollow 24px progress ring. The ring uses a 3px forest-green stroke and a pale-green track; its stroke-dashoffset transition lasts 0.2s. The header remains `.mcguide | AI:X`; the official light SVG opens the same disclosure dialog. File, Editor, View, and Assets menus sit next to the current filename, without a redundant workspace label. View contains checked items for Slices, Instructions, and Source, with Alt+1, Alt+2, and Alt+3 shown beside them. These pane shortcuts also work during source editing and are ignored while a modal dialog is open. Projection, Frame build, and Highlight changes share the same top bar. The menus provide keyboard navigation, focus restoration, and outside-click dismissal. Projection uses adjacent Persp / Ortho buttons with a clear selected state, full names in tooltips and accessible labels, and synchronization after gizmo clicks. Highlight changes shows an `H` keycap; the shortcut is inactive while editing, in menus, or in dialogs.

### Docked instructions and slices

The instruction panel combines step navigation, the step count, the progress ring, and Collapse in one header, above readable prose and expandable change groups. The viewport has no redundant Added/Removed legend; operation signs and counts remain in the instructions. Its View-menu checkmark reflects whether its body is open; Source and Slices use the same checked-menu treatment. The source pane has its own Close action for narrow layouts. Inline block references pair names with actual block icons. The slice panel uses X / Y / Z buttons in red, green, and blue, with direction names in tooltips and accessible labels, numeric limits, and native range inputs; it shares the overlay elevation and light surfaces.

### Editor, dialogs, and diagnostics

CodeMirror uses the same neutral surfaces and selection palette as the app, while preserving source syntax highlighting, icon completions, and folding. Native dialogs preserve focus behavior and limit their height to the viewport. Diagnostics use red or amber surfaces with explicit messages. Reduced-motion preferences disable CSS transitions; this documentation does not claim that Three.js camera motion is disabled.

## Do's and Don'ts

### Do:

- **Do** preserve the `.mcguide`, divider, and official AI:X icon arrangement.
- **Do** pair change colors with operation signs and errors with explanatory text.
- **Do** preserve keyboard focus, readable disabled states, and reduced-motion behavior.

### Don't:

- **Don't** add generated brand artwork or a new logo in place of the text wordmark.
- **Don't** introduce new font dependencies for the operating UI.
- **Don't** claim rendered visual verification from source checks alone.


## V2 reader and editor controls

Source and Placeholders share a docked right column; at narrow widths that column overlays the workspace with explicit Close controls. Alt+4 toggles Placeholders. Preserve open property sections and focused controls when reader choices refresh. Independent IDs retain readable names and full IDs; unassigned uses a checker pattern, None is explicit text, and chosen material icons follow their names.

Instruction/resource quantities sit immediately after the name and icon rather than at the far edge. Coordinate actions use an amber crosshair/button and a separate Frame reference action; origin uses a blue wire cell and `0,0,0` label. Both dim outside slices and stay separate from ordinary build framing/thumbnails.

Editor owns history, search, Go to line, folding, and a checked Step numbers preference. Inferred `#stepN` badges use a small bordered neutral label after `begin`; source/copy/history remain text-only. Command actions keep focus in the editor or their search/line controls.

Long-running import/share work uses a nonmodal progress surface with Cancel so the active workspace remains usable. Validation errors, budget review, and unsaved replacement decisions use modal review with read-only candidate inspection. Shared URLs always remain selectable, with explicit long-link copying and download alternatives. New dialog labels and keyboard focus require real-browser review; source checks alone do not verify them.
