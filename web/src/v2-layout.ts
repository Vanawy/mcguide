import { menuToggleMarkup } from "./menu-markup";

/** Trusted application markup only. Guide/remote text always uses text nodes. */
export function enhanceLayout(html: string) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const root = template.content;
  function fragment(markup: string) {
    const t = document.createElement("template");
    t.innerHTML = markup;
    return t.content;
  }
  root.querySelector("#view-menu-trigger")!.parentElement!.before(
    fragment(`
    <div class="app-menu"><button id="editor-menu-trigger" class="menu-trigger" data-menu-trigger="editor-menu" aria-haspopup="menu" aria-expanded="false" aria-controls="editor-menu">Editor</button><div id="editor-menu" class="menu-popup" role="menu" aria-label="Editor" hidden>
    <button id="editor-undo" role="menuitem" data-editor-action>Undo<kbd>Ctrl Z</kbd></button><button id="editor-redo" role="menuitem" data-editor-action>Redo<kbd>Ctrl Shift Z</kbd></button>
    <hr class="menu-separator" role="separator"><button id="editor-find" role="menuitem" data-editor-action>Find/Replace…<kbd>Ctrl F</kbd></button><button id="editor-line" role="menuitem" data-editor-action>Go to line…<kbd>Ctrl Alt G</kbd></button>
    <hr class="menu-separator" role="separator"><button id="editor-comment" role="menuitem" data-editor-action aria-keyshortcuts="Control+/ Meta+/">Toggle line comment<kbd>Ctrl /</kbd></button>
    <hr class="menu-separator" role="separator"><button id="fold-all" role="menuitem" data-editor-action>Fold all<kbd>Ctrl Alt [</kbd></button><button id="unfold-all" role="menuitem" data-editor-action>Unfold all<kbd>Ctrl Alt ]</kbd></button>
    ${menuToggleMarkup({ id: "step-numbers", label: "Step numbers", checked: true, controls: "editor" })}</div></div>`),
  );
  // The old toolbar controls now live in Editor; Close remains on the pane.
  root
    .querySelectorAll(".source-panel #fold-all, .source-panel #unfold-all")
    .forEach((n) => n.remove());
  root
    .querySelector("#file-menu")!
    .append(
      fragment(
        `<hr class="menu-separator" role="separator"><button id="share-guide" role="menuitem">Copy share link</button><button id="open-url" role="menuitem">Open URL…</button><hr class="menu-separator" role="separator"><button id="migrate-guide" role="menuitem">Migrate to format 2</button>`,
      ),
    );
  root
    .querySelector("#view-menu")!
    .append(
      fragment(
        `${menuToggleMarkup({ id: "placeholders-toggle", label: "Placeholders", shortcut: "Alt 4", keyshortcuts: "Alt+4", controls: "placeholders-panel" })}<hr class="menu-separator" role="separator">${menuToggleMarkup({ id: "combine-steps", label: "Combine instruction-only steps", checked: true, controls: "steps" })}<hr class="menu-separator" role="separator">${menuToggleMarkup({ id: "origin-toggle", label: "Origin marker", shortcut: "O", keyshortcuts: "O", controls: "viewport" })}<button id="find-origin" role="menuitem">Find origin</button><button id="resources-button" role="menuitem">Resources</button>`,
      ),
    );
  const logToggle = root.querySelector("#log-toggle")!;
  const logActions = document.createElement("div");
  logActions.className = "log-actions";
  logToggle.before(logActions);
  logActions.append(
    fragment(
      `<button id="resources-header" class="text-button" aria-haspopup="dialog" aria-controls="resources-dialog" title="Resources for the entire build">Resources</button>`,
    ),
    logToggle,
  );
  root
    .querySelector(".viewport-topline")!
    .append(
      fragment(
        `<span id="reference-status" class="view-status" hidden></span>`,
      ),
    );
  root.querySelector(".validation-heading span")!.id = "format-version";
  root
    .querySelector(".validation-heading")!
    .append(
      fragment(
        `<button id="raise-current" class="text-button" hidden>Raise limit…</button>`,
      ),
    );
  const source = root.querySelector("#source-panel")!;
  source
    .querySelector("#editor")!
    .before(
      fragment(
        '<p class="editor-description-hint"><span>Description text is blue.</span> Put step fields before <code>description:</code></p>',
      ),
    );
  const authoring = document.createElement("aside");
  authoring.className = "authoring-panels";
  source.before(authoring);
  authoring.append(source);
  authoring.append(
    fragment(
      `<section id="placeholders-panel" class="placeholder-panel" aria-label="Placeholders" hidden>
        <div class="panel-heading"><strong>Placeholders</strong><div><button id="placeholder-reset" class="text-button">Reset all</button><button id="placeholder-collapse" class="text-button" aria-expanded="true" aria-controls="placeholder-content">Collapse</button></div></div>
        <div id="placeholder-content" class="placeholder-content">
          <p id="placeholder-status" class="panel-note"></p>
          <label class="form-field placeholder-search">Find an ID<input id="placeholder-search" class="form-control" type="search" placeholder="Name or ID"></label>
          <div id="placeholder-list"></div>
        </div>
      </section>`,
    ),
  );
  root.append(
    fragment(`
    <dialog id="operation-dialog" class="assets-dialog guide-dialog"><h2 id="operation-title">Preparing guide…</h2><p id="operation-status" role="status">Working in the background…</p><pre id="operation-diagnostics" class="operation-diagnostics" hidden></pre><details id="candidate-inspection" class="source-inspection" hidden><summary>View source</summary><textarea id="candidate-source" class="form-control source-field" readonly spellcheck="false" aria-label="Candidate guide source"></textarea></details><div class="dialog-footer"><div class="dialog-actions secondary-actions"><button id="operation-download" hidden>Download .mcguide</button><button id="download-current" hidden>Download current guide</button></div><div class="dialog-actions"><button id="cancel-operation">Cancel</button><button id="raise-budget" hidden>Raise limit…</button><button id="accept-guide" class="accent" hidden>Open guide</button></div></div></dialog>
    <dialog id="share-dialog" class="assets-dialog guide-dialog"><h2>Share guide</h2><p id="share-status" role="status"></p><p>Text snapshot · assets stay local · anyone with the link can read it.</p><textarea id="share-link" class="form-control source-field" readonly aria-label="Complete share link"></textarea><div class="dialog-footer"><div class="dialog-actions secondary-actions"><button id="share-download">Download .mcguide</button></div><div class="dialog-actions"><button id="share-close">Close</button><button id="share-copy" class="accent">Copy</button></div></div></dialog>
    <dialog id="remote-dialog" class="assets-dialog guide-dialog"><h2>Open URL</h2><label class="form-field">Direct HTTPS guide URL<input id="remote-input" class="form-control" type="url" placeholder="https://example.com/build.mcguide"></label><p id="remote-host" role="status"></p><p>Load contacts this host from your browser. The hosted text can change.</p><textarea id="remote-link" class="form-control source-field" readonly aria-label="App link to external guide" hidden></textarea><p id="remote-status" role="status"></p><div class="dialog-footer"><div class="dialog-actions secondary-actions"><button id="remote-copy">Copy URL link</button></div><div class="dialog-actions"><button id="remote-close">Cancel</button><button id="remote-load" class="accent">Load</button></div></div></dialog>
    <dialog id="block-picker" class="assets-dialog guide-dialog"><h2>Choose replacement block</h2><label class="form-field">Search blocks<input id="block-search" class="form-control" type="search" placeholder="Name or ID"></label><div id="block-results" class="block-results" role="group" aria-label="Replacement blocks"></div><button id="blocks-more" class="text-button">Show more</button><div class="dialog-footer"><button id="block-picker-close">Cancel</button></div></dialog>
    <dialog id="resources-dialog" class="assets-dialog guide-dialog"><h2>Resources</h2><label class="checkbox-field"><input id="resources-temporary" type="checkbox" checked> Include temporary</label><p id="resources-status" role="status"></p><div id="resource-supplies" class="resource-supplies" hidden></div><div class="resource-tools"><input id="resources-search" class="form-control" type="search" aria-label="Find resources" placeholder="Name or ID"><select id="resources-sort" class="form-control" aria-label="Sort resources"><option value="name">Name</option><option value="quantity">Quantity</option></select></div><div id="resource-list" class="resource-list" aria-label="Required blocks, items, and mobs"></div><textarea id="resource-copy-text" class="form-control source-field" readonly hidden aria-label="Complete resources list"></textarea><p id="resource-copy-status" role="status"></p><div class="dialog-footer"><div class="dialog-actions secondary-actions"><button id="resource-copy">Copy list</button></div><div class="dialog-actions"><button id="resources-close">Close</button></div></div></dialog>
  `),
  );
  for (const dialog of root.querySelectorAll("dialog")) {
    const heading = dialog.querySelector("h2");
    if (heading && !dialog.hasAttribute("aria-labelledby")) {
      heading.id ||= `${dialog.id}-title`;
      dialog.setAttribute("aria-labelledby", heading.id);
    }
  }
  const unsaved = document.createElement("div");
  unsaved.id = "operation-unsaved";
  unsaved.className = "unsaved-notice";
  unsaved.hidden = true;
  unsaved.append(
    fragment(
      `<strong>Your current guide has unsaved changes</strong><p>Opening the incoming guide will replace them. Download a copy first to keep your changes.</p>`,
    ),
  );
  const downloadCurrent = root.querySelector("#download-current")!;
  downloadCurrent.textContent = "Download your current guide";
  unsaved.append(downloadCurrent);
  root.querySelector("#candidate-inspection")!.before(unsaved);
  return template.innerHTML;
}
