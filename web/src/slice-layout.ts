const icon = (path: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const opacity = (id: string) =>
  `<label class="outside-opacity" for="${id}"><span>Outside opacity</span><input id="${id}" type="range" min="0" max="100" step="1" value="0"><output id="${id}-value" for="${id}">0%</output></label>`;

/** Fixed application markup; guide content is never interpolated here. */
export const sliceMarkup = `
<div class="viewport-tools" role="group" aria-label="Viewport tools">
  <button id="tool-navigation" class="tool-button" aria-label="Navigation" aria-pressed="true" title="Navigation">${icon('<path d="M8 12V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6c0 4-2.5 7-6.5 7h-1c-2.5 0-4-1.5-5.5-3.5L4 13a1.5 1.5 0 0 1 2.4-1.8L8 13"/>')}</button>
  <button id="tool-slices" class="tool-button" aria-label="Slices" aria-pressed="false" aria-keyshortcuts="Alt+1" aria-controls="slice-options slice-panel" title="Slices (Alt+1)">${icon('<path d="m12 2 9 5-9 5-9-5 9-5Zm-9 5v10l9 5 9-5V7M12 12v10"/><path d="m3 12 9 5 9-5"/>')}</button>
</div>
<div id="slice-options" class="slice-options" role="group" aria-label="Slice tool settings" hidden>
  <span class="slice-tool-name">Slices</span>
  ${opacity("slice-opacity")}
  <div class="slice-option-actions"><button id="slice-reset" class="text-button">Reset</button><button id="slice-properties" class="compact" aria-controls="slice-panel" aria-expanded="false" aria-pressed="false">Properties</button></div>
</div>
<section id="slice-panel" class="slice-panel" hidden aria-label="Slice properties">
  <div class="slice-heading"><strong>Slice properties</strong><button id="slice-properties-close" class="text-button" aria-label="Close slice properties">Close</button></div>
  <div class="slice-axes">
    ${["X", "Y", "Z"]
      .map(
        (name, axis) => `
      <div class="slice-axis" data-slice-axis="${axis}">
        <div class="slice-axis-inputs"><span class="slice-axis-name" title="${["East / West", "Height", "North / South"][axis]}">${name}</span>
          ${["Min", "Max"].map((label, side) => `<label>${label}<input id="slice-${axis}-${side}-input" type="text" inputmode="numeric" autocomplete="off" spellcheck="false" value="0" aria-label="${name} ${label}" aria-describedby="slice-${axis}-error"></label>`).join("")}
        </div>
        <div class="dual-range">
          ${["Min", "Max"].map((label, side) => `<input id="slice-${axis}-${side}-range" type="range" min="0" max="0" step="1" value="0" aria-label="${name} ${label} boundary">`).join("")}
        </div>
        <span id="slice-${axis}-error" class="slice-input-error" aria-live="polite"></span>
      </div>`,
      )
      .join("")}
  </div>
  <div class="slice-properties-opacity">${opacity("slice-opacity-properties")}</div>
  <div id="slice-summary" class="slice-summary">All layers visible</div>
</section>
<div id="slice-updating" class="slice-updating" role="status" hidden>Updating slice…</div>
<div id="slice-empty" class="slice-empty" role="status" hidden>No blocks, items, or mobs in this slice. Adjust the ranges or Reset.</div>
`;
