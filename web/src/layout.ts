import aiXIcon from "./assets/ai-x-dark.svg";

export const layout = `
<header class="app-header">
  <div class="brand"><a class="brand-name" href="#" aria-label=".mcguide home">.mcguide</a><span class="brand-divider" aria-hidden="true"></span><a id="ai-disclosure-link" class="ai-disclosure-link" href="#ai-disclosure" aria-haspopup="dialog" aria-controls="ai-disclosure" aria-label="AI:X — AI made. Open AI usage disclosure" title="AI:X · AI usage disclosure"><img class="ai-disclosure-icon" src="${aiXIcon}" alt=""></a></div>
  <div class="file-info"><span id="filename">example.mcguide</span><span id="dirty" class="dirty" hidden>Unsaved</span><span class="local-label">Local workspace</span></div>
  <nav class="file-actions" aria-label="File actions"><button id="open">Open guide</button><button id="save">Save</button><button id="save-as" class="quiet">Save as</button><button id="assets-button" class="accent">Game assets</button></nav>
</header>
<main class="workspace">
  <aside class="steps-panel" aria-label="Build steps">
    <div class="panel-heading"><span>BUILD SEQUENCE</span><span id="step-count" class="pill">0 steps</span></div>
    <div class="guide-heading"><h1 id="guide-title">Loading guide…</h1><p>Java <span id="game-version">26.3</span> <span class="separator">/</span> <span id="guide-total">0 changes</span></p></div>
    <div id="steps" class="step-list"></div>
    <div class="steps-footer"><span class="keyboard-key">←</span><span class="keyboard-key">→</span> to move between steps</div>
  </aside>
  <section class="view-panel" aria-label="Build viewport">
    <div class="view-toolbar"><div class="view-heading"><span class="section-label">BUILD VIEW</span><span id="view-mode" class="view-mode">Perspective</span></div><div class="view-actions"><button id="projection" class="compact">Projection</button><button id="frame" class="compact">Frame build</button><button id="slice-button" class="compact">Slices</button><button id="code-button" class="compact selected" aria-pressed="true">Source</button></div></div>
    <div class="viewport-wrap" id="viewport-wrap">
      <div id="viewport" class="viewport"></div>
      <div class="viewport-topline"><span id="view-status">Load game assets for textured previews</span><label class="highlight-toggle"><input id="highlight" type="checkbox" checked> Highlight changes</label></div>
      <div class="legend"><span class="addition">+ Added</span><span class="removal">− Removed</span></div>
      <div id="empty-assets" class="asset-empty"><div class="asset-empty-icon">◈</div><h2>Your build. Your game assets.</h2><p>Choose your local Java 26.3 client JAR<br>to see Minecraft textures and block icons.</p><button id="choose-assets" class="accent">Load game assets</button><small>Your files stay on this device.</small></div>
      <div id="stale" class="stale-banner" hidden>Source has errors. Showing the last valid guide.</div>
      <section id="slice-panel" class="slice-panel" hidden aria-label="Slice ranges"><div class="slice-heading"><strong>Inspect the inside</strong><button id="slice-reset" class="text-button">Reset all</button></div><p>Keep a layer or range on any axis.</p><div class="axis-tabs"><button data-axis="0" class="selected">X · East / West</button><button data-axis="1">Y · Height</button><button data-axis="2">Z · North / South</button></div><label class="slice-enable"><input type="checkbox" id="slice-enabled"> Limit this axis</label><div class="range-row"><label>From<input type="number" id="slice-min" step="1"></label><label>Through<input type="number" id="slice-max" step="1"></label></div><input id="slice-min-range" class="range-input" type="range" step="1" aria-label="Slice minimum"><input id="slice-max-range" class="range-input" type="range" step="1" aria-label="Slice maximum"><div id="slice-summary" class="slice-summary">All blocks visible</div></section>
      <section id="build-log" class="build-log" aria-label="Build log"><div id="log-drag" class="log-heading" tabindex="0" aria-label="Move build log with arrow keys"><span>BUILD LOG</span><button id="log-toggle" class="text-button" aria-expanded="true">Collapse</button></div><div id="log-body" class="log-body"><div class="step-eyebrow" id="log-step">STEP 1</div><h2 id="log-title"></h2><p id="log-description"></p><div id="change-list" class="change-list"></div></div></section>
    </div>
    <footer class="step-navigation"><button id="previous">Previous</button><div class="current-step"><span id="current-step">Step 1</span><div class="step-progress"><div id="progress-fill"></div></div></div><button id="next" class="accent">Next step</button></footer>
  </section>
  <section id="source-panel" class="source-panel" aria-label="Guide source"><div class="panel-heading"><span>GUIDE SOURCE</span><div><button id="fold-all" class="text-button">Fold</button><button id="unfold-all" class="text-button">Unfold</button></div></div><div id="editor" class="editor"></div><div class="validation-heading"><strong id="validation-status">Checking source…</strong><span>MCGUIDE 1</span></div><div id="diagnostics" class="diagnostics" role="status" aria-live="polite"></div></section>
</main>
<dialog id="assets-dialog" class="assets-dialog"><form id="assets-form"><div class="dialog-heading"><div><span class="section-label">LOCAL GAME ASSETS</span><h2>Bring your Minecraft.</h2></div><button id="close-assets" type="button" class="quiet" aria-label="Close asset settings">Close</button></div><p>Models, textures, and icons come from your Java 26.3 client JAR. Files are read in your browser and never uploaded.</p><label class="file-label">Base game · required<input id="base-file" type="file" accept=".jar,.zip"><span id="base-name">Choose the 26.3 client JAR from your Minecraft versions folder.</span></label><label class="file-label">Resource packs · optional<input id="pack-files" type="file" accept=".zip" multiple><span id="pack-names">Ordinary Java packs. First selected pack has highest priority.</span></label><label class="remember-label"><input id="remember-assets" type="checkbox" checked> Remember assets on this device</label><p id="asset-status" class="asset-status" role="status"></p><div class="dialog-footer"><button id="forget-assets" type="button" class="quiet">Forget saved assets</button><button id="apply-assets" type="submit" class="accent">Load assets</button></div></form></dialog>
<div id="toast" class="toast" role="status" hidden></div>
`;
