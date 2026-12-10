import { EditorState, StateEffect, StateField } from "@codemirror/state";
import {
  EditorView,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  drawSelection,
  Decoration,
  WidgetType,
  type DecorationSet,
} from "@codemirror/view";
import {
  history,
  defaultKeymap,
  historyKeymap,
  undo,
  redo,
  undoDepth,
  redoDepth,
  toggleLineComment,
} from "@codemirror/commands";
import {
  searchKeymap,
  highlightSelectionMatches,
  openSearchPanel,
  gotoLine,
} from "@codemirror/search";
import {
  StreamLanguage,
  syntaxHighlighting,
  defaultHighlightStyle,
  foldService,
  foldGutter,
  foldKeymap,
  codeFolding,
  foldAll,
  unfoldAll,
} from "@codemirror/language";
import {
  autocompletion,
  completionKeymap,
  type Completion,
  type CompletionContext,
  snippetCompletion,
} from "@codemirror/autocomplete";
import { setDiagnostics } from "@codemirror/lint";
import type { Core } from "./core";
import type { Assets } from "./assets";
import type { CatalogEntry, Diagnostic } from "./types";
import { descriptionLines } from "./editor-description";

interface MaterialCompletion extends Completion {
  material?: CatalogEntry;
}

// CodeMirror's widget adapter is display-only; application state remains data.
class StepBadge extends WidgetType {
  constructor(readonly number: number) {
    super();
  }
  eq(other: StepBadge) {
    return this.number === other.number;
  }
  toDOM() {
    const badge = document.createElement("span");
    badge.className = "cm-step-badge";
    badge.textContent = `#step${this.number}`;
    badge.setAttribute("aria-label", `Inferred step ${this.number}`);
    badge.title = `Inferred step ${this.number} — editor annotation`;
    badge.contentEditable = "false";
    return badge;
  }
}

export function createEditor(
  parent: HTMLElement,
  source: string,
  core: Core,
  assets: Assets,
  onChange: (source: string) => void,
) {
  let badgesVisible = true;
  const badgeRefresh = StateEffect.define<null>();
  function badges(state: EditorState) {
    const decorations = [];
    let offset = 0,
      number = 0;
    for (const line of state.doc.iterLines()) {
      if (line.trim() === "begin") {
        number++;
        if (badgesVisible)
          decorations.push(
            Decoration.widget({
              widget: new StepBadge(number),
              side: -1,
            }).range(offset + line.indexOf("begin") + 5),
          );
      }
      offset += line.length + 1;
    }
    return Decoration.set(decorations);
  }
  const badgeField = StateField.define<DecorationSet>({
    create: badges,
    update(value, transaction) {
      return transaction.docChanged ||
        transaction.effects.some((e) => e.is(badgeRefresh))
        ? badges(transaction.state)
        : value;
    },
    provide: (field) => EditorView.decorations.from(field),
  });
  function proseDecorations(state: EditorState) {
    const ranges = [];
    for (const line of descriptionLines(state.doc)) {
      ranges.push(
        Decoration.line({
          class: "cm-description-line",
          attributes: {
            title: "Description text — step fields here are prose.",
          },
        }).range(line.from),
      );
      if (line.bodyFrom < line.to)
        ranges.push(
          Decoration.mark({ class: "cm-description-text" }).range(
            line.bodyFrom,
            line.to,
          ),
        );
    }
    return Decoration.set(ranges, true);
  }
  const proseField = StateField.define<DecorationSet>({
    create: proseDecorations,
    update(value, transaction) {
      return transaction.docChanged
        ? proseDecorations(transaction.state)
        : value;
    },
    provide: (field) => EditorView.decorations.from(field),
  });
  const blocks = core.catalog.filter((entry) => entry.kind === "block");
  const references = [
    ...new Map(
      [...blocks, ...core.catalog.filter((entry) => entry.kind === "item")].map(
        (entry) => [entry.id, entry],
      ),
    ).values(),
  ];
  references.push(...core.catalog.filter((entry) => entry.kind === "mob"));
  const propertyCache = new Map<string, Record<string, string[]>>();
  const foldedLabels = new Set<{ button: HTMLButtonElement; title: string }>();
  function placeholderEntries(): CatalogEntry[] {
    const ids = new Set(
      [
        ...view.state.doc
          .toString()
          .matchAll(/^\s*[+-]\s+(placeholder:[a-z0-9_.\/-]+)/gm),
      ].map((m) => m[1]),
    );
    return [...ids].sort().map((id) => ({
      id,
      label: id.slice(12).replace(/[_/.-]+/g, " "),
      kind: "placeholder",
    }));
  }
  function properties(id: string) {
    if (!propertyCache.has(id)) propertyCache.set(id, core.properties(id));
    return propertyCache.get(id)!;
  }
  function materials(
    entries: CatalogEntry[],
    closeReference = false,
    textReference = false,
  ): MaterialCompletion[] {
    return entries.map((entry) => {
      const short = `${textReference && entry.kind === "mob" ? "mob:" : ""}${entry.id.replace(/^minecraft:/, "")}`;
      return {
        label: short,
        detail: entry.label,
        type: "constant",
        material: entry,
        apply: closeReference ? `${short}]` : short,
      };
    });
  }
  function complete(context: CompletionContext) {
    const line = context.state.doc.lineAt(context.pos);
    const prefix = line.text.slice(0, context.pos - line.from);
    const itemName = prefix.match(/^\s*[+-]\s*(item|mob)\s+([a-z0-9_:./-]*)$/);
    if (itemName)
      return {
        from: context.pos - itemName[2].length,
        options: materials(
          core.catalog.filter((entry) => entry.kind === itemName[1]),
        ),
        validFor: /^[a-z0-9_:./-]*$/,
      };
    const commandProperties = prefix.match(/^\s*[+-]\s*([^\s[\]]+)\[([^\]]*)$/);
    if (commandProperties) {
      const id = commandProperties[1];
      const definitions = properties(id);
      const current = commandProperties[2].split(",").at(-1)!.trimStart();
      const pair = current.split("=");
      const partial = pair.at(-1)!;
      const material = blocks.find(
        (block) => block.id === (id.includes(":") ? id : `minecraft:${id}`),
      );
      const options: MaterialCompletion[] =
        pair.length > 1
          ? (definitions[pair[0].trim()] ?? []).map((label) => ({
              label,
              material,
              type: "enum",
            }))
          : Object.keys(definitions).map((label) => ({
              label,
              apply: `${label}=`,
              material,
              type: "property",
            }));
      return {
        from: context.pos - partial.length,
        options,
        validFor: /^[a-z0-9_]*$/,
      };
    }
    const commandName = prefix.match(/^\s*[+-]\s*([a-z0-9_:./-]*)$/);
    if (commandName)
      return {
        from: context.pos - commandName[1].length,
        options: [
          snippetCompletion("item ${water_bucket} @ ${0,0,0}", {
            label: "item …",
            type: "keyword",
            detail: "Add/remove Minecraft item units",
          }),
          snippetCompletion("mob ${villager} @ ${0,0,0}", {
            label: "mob …",
            type: "keyword",
            detail: "Add/remove counted mob markers",
          }),
          ...materials([...blocks, ...placeholderEntries()]),
          snippetCompletion("placeholder:${name}", {
            label: "placeholder:…",
            type: "constant",
            detail: "New reader-configurable block ID",
          }),
        ],
        validFor: /^[a-z0-9_:./-]*$/,
      };
    const reference = prefix.match(/\[([a-z0-9_:./-]*)$/);
    if (reference) {
      const hasClosing =
        context.state.doc.sliceString(context.pos, context.pos + 1) === "]";
      return {
        from: context.pos - reference[1].length,
        options: materials(
          [...references, ...placeholderEntries()],
          !hasClosing,
          true,
        ),
        validFor: /^[a-z0-9_:./-]*$/,
      };
    }
    if (prefix.endsWith("@")) {
      let description = false;
      for (let n = 1; n <= line.number; n++) {
        const text = context.state.doc.line(n).text.trim();
        if (text === "begin" || text === "end") description = false;
        else if (text.startsWith("description:")) description = true;
      }
      if (description && !/^\s*[+-]/.test(line.text))
        return {
          from: context.pos - 1,
          options: [
            snippetCompletion("@${x},${y},${z}", {
              label: "@x,y,z",
              detail: "Coordinate reference",
            }),
            snippetCompletion("@${x},${y},${z}..${x2},${y2},${z2}", {
              label: "@x,y,z..x,y,z",
              detail: "Region reference",
            }),
          ],
        };
    }
    if (context.explicit)
      return {
        from: context.pos,
        options: [
          "begin",
          "end",
          "title:",
          "description:",
          "exclude-materials: true",
          "exclude-materials: false",
          "name:",
          "requested-budget:",
        ].map((label) => ({
          label,
          type: "keyword",
        })),
      };
    return null;
  }
  const language = StreamLanguage.define({
    languageData: { commentTokens: { line: "#" } },
    token(stream) {
      if (stream.sol() && stream.match(/^\s*#.*/)) return "comment";
      if (stream.match(/\b(begin|end|item|mob)\b/)) return "keyword";
      if (
        stream.match(
          /\b(mcguide|minecraft|title|description|name|requested-budget|exclude-materials)\b/,
        )
      )
        return "propertyName";
      if (stream.match(/\.\.|[+@*-]/)) return "operator";
      if (stream.match(/\[[^\]]*\]/)) return "atom";
      if (stream.match(/\b\d+\b/)) return "number";
      stream.next();
      return null;
    },
  });
  const folding = foldService.of((state, from) => {
    const start = state.doc.lineAt(from);
    if (start.text.trim() !== "begin") return null;
    let depth = 1;
    for (let n = start.number + 1; n <= state.doc.lines; n++) {
      const line = state.doc.line(n);
      if (line.text.trim() === "begin") depth++;
      if (line.text.trim() === "end" && --depth === 0)
        return { from: start.to, to: line.from - 1 };
    }
    return null;
  });
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: source,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        drawSelection(),
        history(),
        badgeField,
        proseField,
        language,
        syntaxHighlighting(defaultHighlightStyle),
        highlightActiveLine(),
        highlightSelectionMatches(),
        folding,
        foldGutter(),
        codeFolding({
          preparePlaceholder(state, range) {
            return (
              state.doc
                .sliceString(range.from, range.to)
                .match(/^\s*title:\s*(.+)$/m)?.[1] ?? "Step"
            );
          },
          placeholderDOM(_view, onclick, title) {
            const button = document.createElement("button");
            button.className = "cm-foldPlaceholder";
            assets.text(button, core.text(String(title)));
            foldedLabels.add({ button, title: String(title) });
            button.title = "Unfold step";
            button.addEventListener("click", onclick);
            return button;
          },
        }),
        autocompletion({
          override: [complete],
          icons: false,
          addToOptions: [
            {
              position: 20,
              render(completion) {
                const entry = (completion as MaterialCompletion).material;
                return entry ? assets.image(entry) : null;
              },
            },
          ],
        }),
        keymap.of([
          { key: "Mod-/", run: toggleLineComment, preventDefault: true },
          ...defaultKeymap,
          ...historyKeymap,
          ...searchKeymap,
          ...foldKeymap,
          ...completionKeymap,
        ]),
        EditorView.lineWrapping,
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange(update.state.doc.toString());
        }),
        EditorView.theme(
          {
            "&": {
              height: "100%",
              color: "var(--text)",
              backgroundColor: "var(--surface)",
              fontSize: "14px",
            },
            ".cm-scroller": {
              fontFamily:
                '"SFMono-Regular", Consolas, "Liberation Mono", monospace',
              lineHeight: "1.8",
            },
            ".cm-content": { padding: "18px 0" },
            ".cm-gutters": {
              backgroundColor: "var(--surface-subtle)",
              border: "none",
              color: "var(--muted)",
              fontSize: "13px",
            },
            // CodeMirror draws selections below content. An opaque line fill
            // would cover the selected range while leaving match marks visible.
            ".cm-activeLine": {
              backgroundColor:
                "color-mix(in srgb, var(--border) 25%, transparent)",
            },
            ".cm-activeLineGutter": {
              backgroundColor: "var(--surface-hover)",
              color: "var(--text)",
            },
            ".cm-description-line": {
              backgroundColor:
                "color-mix(in srgb, var(--axis-z) 6%, transparent)",
            },
            ".cm-description-line.cm-activeLine": {
              backgroundColor:
                "color-mix(in srgb, var(--axis-z) 9%, transparent)",
            },
            ".cm-description-text, .cm-description-text span": {
              color: "var(--axis-z)",
            },
            ".cm-cursor": { borderLeftColor: "var(--accent)" },
            ".cm-selectionMatch": { backgroundColor: "var(--accent-soft)" },
            "&.cm-focused .cm-selectionBackground, .cm-selectionBackground": {
              backgroundColor: "var(--selection) !important",
            },
            ".cm-tooltip": {
              backgroundColor: "var(--surface)",
              color: "var(--text)",
              border: "1px solid var(--border-strong)",
              boxShadow: "var(--shadow-overlay)",
              fontSize: "14px",
            },
            ".cm-tooltip-autocomplete ul li": {
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "4px 8px",
            },
            ".cm-tooltip-autocomplete ul li[aria-selected]": {
              backgroundColor: "var(--selection)",
              color: "var(--accent-hover)",
            },
            ".cm-foldPlaceholder": {
              color: "var(--accent)",
              background: "var(--accent-soft)",
              border: "none",
            },
          },
          { dark: false },
        ),
        EditorView.contentAttributes.of({
          "aria-label": "MCGuide source editor",
          spellcheck: "false",
        }),
      ],
    }),
  });
  let muted = false;
  return {
    view,
    refreshReferences() {
      for (const entry of foldedLabels) {
        if (!entry.button.isConnected) foldedLabels.delete(entry);
        else assets.text(entry.button, core.text(entry.title));
      }
    },
    stepNumbers(visible: boolean) {
      badgesVisible = visible;
      view.dispatch({ effects: badgeRefresh.of(null) });
    },
    command(
      name: "undo" | "redo" | "find" | "line" | "fold" | "unfold" | "comment",
    ) {
      view.focus();
      ({
        undo,
        redo,
        find: openSearchPanel,
        line: gotoLine,
        fold: foldAll,
        unfold: unfoldAll,
        comment: toggleLineComment,
      })[name](view);
    },
    history() {
      return {
        undo: undoDepth(view.state) > 0,
        redo: redoDepth(view.state) > 0,
      };
    },
    source: () => view.state.doc.toString(),
    replace(text: string) {
      muted = true;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
      });
      muted = false;
    },
    get muted() {
      return muted;
    },
    diagnostics(items: Diagnostic[]) {
      view.dispatch(
        setDiagnostics(
          view.state,
          items.map((item) => {
            const line = view.state.doc.line(
              Math.min(item.span.line, view.state.doc.lines),
            );
            const offset = [...line.text]
              .slice(0, item.span.column - 1)
              .join("").length;
            const from = Math.min(line.to, line.from + offset);
            return {
              from,
              to: Math.min(
                line.to,
                from +
                  [...line.text.slice(offset)]
                    .slice(0, item.span.length)
                    .join("").length,
              ),
              severity: item.severity,
              message: item.message,
            };
          }),
        ),
      );
    },
    reveal(line: number) {
      const target = view.state.doc.line(Math.min(line, view.state.doc.lines));
      view.dispatch({
        effects: EditorView.scrollIntoView(target.from, { y: "center" }),
      });
    },
    fold: () => foldAll(view),
    unfold: () => unfoldAll(view),
  };
}
