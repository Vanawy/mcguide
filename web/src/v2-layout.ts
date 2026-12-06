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
    <div class="app-menu"><button id="editor-menu-trigger" class="menu-trigger" data-menu-trigger="editor-menu" aria-haspopup="menu" aria-expanded="false">Editor</button><div id="editor-menu" class="menu-popup" role="menu" aria-label="Editor" hidden>
    <button id="editor-undo" role="menuitem" data-editor-action>Undo<kbd>Ctrl Z</kbd></button><button id="editor-redo" role="menuitem" data-editor-action>Redo<kbd>Ctrl Shift Z</kbd></button>
    <button id="editor-find" role="menuitem" data-editor-action>Find/Replace…<kbd>Ctrl F</kbd></button><button id="editor-line" role="menuitem" data-editor-action>Go to line…<kbd>Ctrl Alt G</kbd></button>
    <button id="fold-all" role="menuitem" data-editor-action>Fold all<kbd>Ctrl Alt [</kbd></button><button id="unfold-all" role="menuitem" data-editor-action>Unfold all<kbd>Ctrl Alt ]</kbd></button>
    <button id="step-numbers" role="menuitemcheckbox" aria-checked="true">Step numbers</button></div></div>`),
  );
  // The old toolbar controls now live in Editor; Close remains on the pane.
  root
    .querySelectorAll(".source-panel #fold-all, .source-panel #unfold-all")
    .forEach((n) => n.remove());
  root
    .querySelector("#file-menu")!
    .append(
      fragment(
        `<button id="share-guide" role="menuitem">Copy share link…</button><button id="open-url" role="menuitem">Open URL…</button><button id="migrate-guide" role="menuitem">Migrate to format 2</button>`,
      ),
    );
  root
    .querySelector("#view-menu")!
    .append(
      fragment(
        `<button id="origin-toggle" role="menuitemcheckbox" aria-checked="false">Origin marker<kbd>O</kbd></button><button id="find-origin" role="menuitem">Find origin</button><button id="placeholders-toggle" role="menuitemcheckbox" aria-checked="false">Placeholders<kbd>Alt 4</kbd></button><button id="resources-button" role="menuitem">Resources…</button>`,
      ),
    );
  root
    .querySelector(".log-heading")!
    .insertBefore(
      fragment(
        `<button id="resources-header" class="text-button">Resources</button>`,
      ),
      root.querySelector("#log-toggle"),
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
  const authoring = document.createElement("aside");
  authoring.className = "authoring-panels";
  source.before(authoring);
  authoring.append(source);
  authoring.append(
    fragment(
      `<section id="placeholders-panel" class="placeholder-panel" aria-label="Placeholders" hidden><div class="panel-heading"><strong>Placeholders</strong><div><button id="placeholder-reset" class="text-button">Reset all</button><button id="placeholder-close" class="text-button">Close</button></div></div><p id="placeholder-status" class="panel-note"></p><label class="panel-note">Find an ID<input id="placeholder-search" type="search" placeholder="Name or ID"></label><div id="placeholder-list"></div></section>`,
    ),
  );
  root.append(
    fragment(`
    <dialog id="operation-dialog" class="assets-dialog"><h2 id="operation-title">Preparing guide…</h2><p id="operation-status" role="status">Working in the background…</p><pre id="operation-diagnostics" class="operation-diagnostics" hidden></pre><details id="candidate-inspection" hidden><summary>View source</summary><textarea id="candidate-source" readonly spellcheck="false" aria-label="Candidate guide source"></textarea></details><div class="dialog-footer"><button id="operation-download" hidden>Download .mcguide</button><button id="download-current" hidden>Download current guide</button><button id="raise-budget" hidden>Raise limit…</button><button id="accept-guide" class="accent" hidden>Open guide</button><button id="cancel-operation">Cancel</button></div></dialog>
    <dialog id="share-dialog" class="assets-dialog"><h2>Share guide</h2><p id="share-status" role="status"></p><p>Text snapshot · assets stay local · anyone with the link can read it.</p><textarea id="share-link" readonly aria-label="Complete share link"></textarea><div class="dialog-footer"><button id="share-download">Download .mcguide</button><button id="share-copy" class="accent">Copy</button><button id="share-close">Close</button></div></dialog>
    <dialog id="remote-dialog" class="assets-dialog"><h2>Open URL</h2><label>Direct HTTPS guide URL<input id="remote-input" type="url" placeholder="https://example.com/build.mcguide"></label><p id="remote-host" role="status"></p><p>Load contacts this host from your browser. The hosted text can change.</p><textarea id="remote-link" readonly aria-label="App link to external guide" hidden></textarea><p id="remote-status" role="status"></p><div class="dialog-footer"><button id="remote-copy">Copy URL link</button><button id="remote-load" class="accent">Load</button><button id="remote-close">Cancel</button></div></dialog>
    <dialog id="block-picker" class="assets-dialog"><h2>Choose replacement block</h2><label>Search blocks<input id="block-search" type="search" placeholder="Name or ID"></label><div id="block-results" class="block-results"></div><button id="blocks-more" class="text-button">Show more</button><div class="dialog-footer"><button id="block-picker-close">Cancel</button></div></dialog>
    <dialog id="resources-dialog" class="assets-dialog"><h2>Resources</h2><label><input id="resources-temporary" type="checkbox" checked> Include temporary</label><p id="resources-status" role="status"></p><div class="resource-tools"><input id="resources-search" type="search" aria-label="Find resources" placeholder="Name or ID"><select id="resources-sort" aria-label="Sort resources"><option value="name">Name</option><option value="quantity">Quantity</option></select></div><div id="resource-list"></div><textarea id="resource-copy-text" readonly hidden aria-label="Complete resources list"></textarea><p id="resource-copy-status" role="status"></p><div class="dialog-footer"><button id="resource-copy">Copy list</button><button id="resources-close">Close</button></div></dialog>
  `),
  );
  for (const dialog of root.querySelectorAll("dialog")) {
    const heading = dialog.querySelector("h2");
    if (heading && !dialog.hasAttribute("aria-labelledby")) {
      heading.id ||= `${dialog.id}-title`;
      dialog.setAttribute("aria-labelledby", heading.id);
    }
  }
  return template.innerHTML;
}
