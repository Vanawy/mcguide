import { EditorState } from "@codemirror/state";
import {
  EditorView,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  drawSelection,
} from "@codemirror/view";
import { history, defaultKeymap, historyKeymap } from "@codemirror/commands";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";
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
} from "@codemirror/autocomplete";
import { setDiagnostics } from "@codemirror/lint";
import type { Core } from "./core";
import type { Assets } from "./assets";
import type { CatalogEntry, Diagnostic } from "./types";

interface MaterialCompletion extends Completion {
  material?: CatalogEntry;
}

export function createEditor(
  parent: HTMLElement,
  source: string,
  core: Core,
  assets: Assets,
  onChange: (source: string) => void,
) {
  const blocks = core.catalog.filter((entry) => entry.kind === "block");
  const references = [
    ...new Map(
      [...blocks, ...core.catalog.filter((entry) => entry.kind === "item")].map(
        (entry) => [entry.id, entry],
      ),
    ).values(),
  ];
  const propertyCache = new Map<string, Record<string, string[]>>();
  function properties(id: string) {
    if (!propertyCache.has(id)) propertyCache.set(id, core.properties(id));
    return propertyCache.get(id)!;
  }
  function materials(
    entries: CatalogEntry[],
    closeReference = false,
  ): MaterialCompletion[] {
    return entries.map((entry) => {
      const short = entry.id.replace(/^minecraft:/, "");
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
        options: materials(blocks),
        validFor: /^[a-z0-9_:./-]*$/,
      };
    const reference = prefix.match(/\[([a-z0-9_:./-]*)$/);
    if (reference) {
      const hasClosing =
        context.state.doc.sliceString(context.pos, context.pos + 1) === "]";
      return {
        from: context.pos - reference[1].length,
        options: materials(references, !hasClosing),
        validFor: /^[a-z0-9_:./-]*$/,
      };
    }
    if (context.explicit)
      return {
        from: context.pos,
        options: ["begin", "end", "title:", "description:"].map((label) => ({
          label,
          type: "keyword",
        })),
      };
    return null;
  }
  const language = StreamLanguage.define({
    token(stream) {
      if (stream.sol() && stream.match(/^\s*#.*/)) return "comment";
      if (stream.match(/\b(begin|end)\b/)) return "keyword";
      if (stream.match(/\b(mcguide|minecraft|title|description)\b/))
        return "propertyName";
      if (stream.match(/[+@-]/)) return "operator";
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
            ".cm-activeLine": { backgroundColor: "var(--surface-subtle)" },
            ".cm-activeLineGutter": {
              backgroundColor: "var(--surface-hover)",
              color: "var(--text)",
            },
            ".cm-cursor": { borderLeftColor: "var(--accent)" },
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
              to: Math.min(line.to, from + item.span.length),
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
