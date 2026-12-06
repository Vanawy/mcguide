/** Desktop-style menus with native buttons and ordinary DOM focus. */
export function setupApplicationMenus(root: HTMLElement) {
  const triggers = [
    ...root.querySelectorAll<HTMLButtonElement>("[data-menu-trigger]"),
  ];
  const entries = triggers.map((trigger) => {
    const popup = document.getElementById(trigger.dataset.menuTrigger!);
    if (!popup) throw new Error(`Missing menu: ${trigger.dataset.menuTrigger}`);
    return { trigger, popup };
  });
  let active: (typeof entries)[number] | undefined;
  const items = (popup: HTMLElement) => [
    ...popup.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)'),
  ];

  function close(restoreFocus = false) {
    if (!active) return;
    const { trigger, popup } = active;
    active = undefined;
    popup.hidden = true;
    trigger.setAttribute("aria-expanded", "false");
    trigger.classList.remove("selected");
    if (restoreFocus) trigger.focus();
  }
  function open(entry: (typeof entries)[number], last = false) {
    close();
    active = entry;
    entry.popup.hidden = false;
    entry.trigger.setAttribute("aria-expanded", "true");
    entry.trigger.classList.add("selected");
    const bounds = entry.trigger.getBoundingClientRect();
    entry.popup.style.left = `${Math.max(8, Math.min(bounds.left, window.innerWidth - entry.popup.offsetWidth - 8))}px`;
    entry.popup.style.top = `${bounds.bottom + 6}px`;
    const buttons = items(entry.popup);
    (last ? buttons.at(-1) : buttons[0])?.focus();
  }
  for (const entry of entries) {
    entry.trigger.addEventListener("click", () => {
      if (active === entry) close(true);
      else open(entry);
    });
    entry.trigger.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        event.stopPropagation();
        open(entry, event.key === "ArrowUp");
      }
    });
    entry.popup.addEventListener("click", (event) => {
      const item = (event.target as HTMLElement).closest<HTMLElement>(
        '[role^="menuitem"]',
      );
      if (item) close(!item.hasAttribute("data-editor-action"));
    });
  }
  root.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && active) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      close(true);
      return;
    }
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      event.stopPropagation();
      const current = active?.trigger ?? document.activeElement;
      const index = triggers.findIndex((trigger) => trigger === current);
      const next =
        entries[
          (index + (event.key === "ArrowRight" ? 1 : -1) + entries.length) %
            entries.length
        ];
      if (active) open(next);
      else next.trigger.focus();
      return;
    }
    if (!active) return;
    const buttons = items(active.popup);
    const index = buttons.findIndex(
      (button) => button === document.activeElement,
    );
    if (event.key === " " && buttons[index]?.tagName === "A") {
      event.preventDefault();
      buttons[index].click();
      return;
    }
    let next: number;
    if (event.key === "ArrowDown") next = (index + 1) % buttons.length;
    else if (event.key === "ArrowUp")
      next = (index - 1 + buttons.length) % buttons.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = buttons.length - 1;
    else return;
    event.preventDefault();
    event.stopPropagation();
    buttons[next]?.focus();
  });
  document.addEventListener("pointerdown", (event) => {
    if (!root.contains(event.target as Node)) close();
  });
  root.addEventListener("focusout", (event) => {
    if (!root.contains(event.relatedTarget as Node | null)) close();
  });
  window.addEventListener("resize", () => close(true));
}
