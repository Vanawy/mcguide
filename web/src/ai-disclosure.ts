import disclosureSource from "../../AI_DISCLOSURE.md?raw";
import aiXIcon from "./assets/ai-x-light.svg";
import { recall, remember } from "./storage";

const acknowledgmentKey = "ai-disclosure-acknowledged";
const tipKey = "ai-usage-tip-seen";

/** Render the disclosure's plain paragraphs and links without interpreting HTML. */
function appendTextWithLinks(parent: HTMLElement, text: string) {
  let from = 0;
  for (const match of text.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) {
    parent.append(document.createTextNode(text.slice(from, match.index)));
    const link = document.createElement("a");
    link.textContent = match[1];
    link.href = match[2];
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    parent.append(link);
    from = match.index! + match[0].length;
  }
  parent.append(document.createTextNode(text.slice(from)));
}

export async function setupAiDisclosure(trigger: HTMLAnchorElement) {
  const dialog = document.createElement("dialog");
  dialog.id = "ai-disclosure";
  dialog.className = "assets-dialog ai-disclosure-dialog";
  dialog.setAttribute("aria-labelledby", "ai-disclosure-title");
  dialog.setAttribute("aria-describedby", "ai-disclosure-content");

  const title = document.createElement("h2");
  title.id = "ai-disclosure-title";
  title.textContent = "AI usage disclosure";
  const content = document.createElement("div");
  content.id = "ai-disclosure-content";
  for (const paragraph of disclosureSource.trim().split(/\n\s*\n/)) {
    if (paragraph.startsWith("# ")) continue;
    const text = document.createElement("p");
    if (!content.childElementCount) {
      text.className = "ai-disclosure-level";
      const icon = document.createElement("img");
      icon.src = aiXIcon;
      icon.alt = "";
      icon.className = "ai-disclosure-icon";
      text.append(icon);
    }
    appendTextWithLinks(text, paragraph.replace(/\s*\n\s*/g, " "));
    content.append(text);
  }

  const form = document.createElement("form");
  form.method = "dialog";
  form.className = "dialog-footer";
  const button = document.createElement("button");
  button.className = "accent";
  button.value = "continue";
  button.autofocus = true;
  button.textContent = "Close";
  form.append(button);
  dialog.append(title, content, form);
  document.body.append(dialog);
  let returnTo: HTMLElement = trigger;
  let modalActive = false;
  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "continue") {
      void remember(acknowledgmentKey, disclosureSource).catch(() => {
        // Storage denial does not stop the app; the notice appears next visit.
      });
    }
    if (returnTo === trigger) focusTrigger();
    else returnTo.focus();
    queueMicrotask(() => {
      modalActive = false;
    });
  });
  function open(from: HTMLElement = trigger) {
    if (dialog.open) return;
    hideTip();
    modalActive = true;
    returnTo = from;
    dialog.returnValue = "";
    dialog.showModal();
  }
  const tip = document.createElement("div");
  tip.id = "ai-usage-tip";
  tip.className = "ai-usage-tip";
  tip.hidden = true;
  tip.setAttribute("role", "note");
  tip.setAttribute("aria-label", "AI usage summary");
  const heading = document.createElement("div");
  heading.className = "ai-tip-heading";
  const label = document.createElement("strong");
  label.textContent = "AI:X · AI made";
  const dismiss = document.createElement("button");
  dismiss.className = "text-button ai-tip-dismiss";
  dismiss.setAttribute("aria-label", "Dismiss AI usage summary");
  dismiss.innerHTML =
    '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 4 8 8m0-8-8 8"/></svg>';
  heading.append(label, dismiss);
  const summary = document.createElement("p");
  summary.textContent =
    "AI tools generated substantial portions of this app. A human directs the requirements and curates the results.";
  const details = document.createElement("button");
  details.className = "text-button";
  details.textContent = "Full disclosure";
  tip.append(heading, summary, details);
  document.body.append(tip);
  let pinned = false,
    interacted = false,
    hideTimer = 0,
    restoringFocus = false;
  function focusTrigger() {
    restoringFocus = true;
    trigger.focus();
    restoringFocus = false;
  }
  function positionTip() {
    const anchor = trigger.getBoundingClientRect();
    const left = Math.max(
      12,
      Math.min(anchor.left - 18, window.innerWidth - tip.offsetWidth - 12),
    );
    tip.style.left = `${left}px`;
    tip.style.top = `${anchor.bottom + 12}px`;
    tip.style.setProperty(
      "--tip-anchor",
      `${Math.max(14, anchor.left + anchor.width / 2 - left - 5)}px`,
    );
  }
  function showTip(pin = false) {
    if (dialog.open || modalActive) return;
    interacted = true;
    pinned ||= pin;
    window.clearTimeout(hideTimer);
    tip.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    positionTip();
    void remember(tipKey, disclosureSource).catch(() => undefined);
  }
  function hideTip() {
    tip.hidden = true;
    pinned = false;
    trigger.setAttribute("aria-expanded", "false");
  }
  function leave() {
    hideTimer = window.setTimeout(() => {
      if (
        !pinned &&
        !tip.matches(":hover") &&
        !trigger.matches(":hover") &&
        !tip.contains(document.activeElement) &&
        document.activeElement !== trigger
      )
        hideTip();
    }, 180);
  }
  trigger.addEventListener("pointerenter", () => showTip());
  trigger.addEventListener("pointerleave", leave);
  trigger.addEventListener("focus", () => {
    if (!restoringFocus) showTip();
  });
  tip.addEventListener("pointerenter", () => window.clearTimeout(hideTimer));
  tip.addEventListener("pointerleave", leave);
  for (const element of [trigger, tip])
    element.addEventListener("focusout", () => {
      window.setTimeout(() => {
        if (
          !tip.contains(document.activeElement) &&
          document.activeElement !== trigger
        )
          hideTip();
      }, 0);
    });
  dismiss.onclick = () => {
    hideTip();
    focusTrigger();
  };
  details.onclick = () => open();
  const about = document.getElementById("about-ai-usage")!;
  about.onclick = () => open(document.getElementById("about-menu-trigger")!);
  document.addEventListener("pointerdown", (event) => {
    if (
      !tip.contains(event.target as Node) &&
      !trigger.contains(event.target as Node)
    )
      hideTip();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !tip.hidden) {
      event.preventDefault();
      event.stopPropagation();
      const focused = tip.contains(document.activeElement);
      hideTip();
      if (focused) focusTrigger();
    }
  });
  window.addEventListener("resize", () => {
    if (!tip.hidden) positionTip();
  });
  trigger.addEventListener("click", (event) => {
    event.preventDefault();
    if (!tip.hidden && pinned) hideTip();
    else showTip(true);
  });
  const [acknowledged, seen] = await Promise.all([
    recall<string>(acknowledgmentKey).catch(() => undefined),
    recall<string>(tipKey).catch(() => undefined),
  ]);
  if (location.hash === "#ai-disclosure") open();
  else if (
    !interacted &&
    seen !== disclosureSource &&
    acknowledged !== disclosureSource
  )
    showTip();
}
