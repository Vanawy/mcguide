import disclosureSource from "../../AI_DISCLOSURE.md?raw";
import aiXIcon from "./assets/ai-x-light.svg";
import { recall, remember } from "./storage";

const acknowledgmentKey = "ai-disclosure-acknowledged";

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
  button.textContent = "Continue to MCGuide";
  form.append(button);
  dialog.append(title, content, form);
  document.body.append(dialog);
  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "continue") {
      void remember(acknowledgmentKey, disclosureSource).catch(() => {
        // Storage denial does not stop the app; the notice appears next visit.
      });
    }
  });
  function open() {
    if (dialog.open) return;
    dialog.returnValue = "";
    dialog.showModal();
  }
  trigger.addEventListener("click", (event) => {
    event.preventDefault();
    open();
  });
  const acknowledged = await recall<string>(acknowledgmentKey).catch(
    () => undefined,
  );
  // Remember the exact notice, so a changed disclosure is shown again.
  if (acknowledged !== disclosureSource || location.hash === "#ai-disclosure")
    open();
  if (dialog.open)
    await new Promise<void>((resolve) =>
      dialog.addEventListener("close", () => resolve(), { once: true }),
    );
}
