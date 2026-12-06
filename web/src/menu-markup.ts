interface MenuToggle {
  id: string;
  label: string;
  checked?: boolean;
  shortcut?: string;
  keyshortcuts?: string;
  controls?: string;
}

/** Trusted application labels only. Guide text never enters menu markup. */
export function menuToggleMarkup({
  id,
  label,
  checked = false,
  shortcut,
  keyshortcuts,
  controls,
}: MenuToggle) {
  return `<button id="${id}" role="menuitemcheckbox" aria-checked="${checked}"${keyshortcuts ? ` aria-keyshortcuts="${keyshortcuts}"` : ""}${controls ? ` aria-controls="${controls}"` : ""}>
    <span>${label}</span><span class="menu-item-meta">${shortcut ? `<kbd>${shortcut}</kbd>` : ""}<svg class="menu-check" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8 3 3 7-7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
  </button>`;
}
