import type { Core, CoreJob } from "./core";
import type { Compilation, PreparedGuide } from "./types";
import type { GuideHandle } from "./storage";
import { openGuide } from "./storage";
import { filenameSuggestion } from "./filenames";
import { appLink, copyText, parseLocator } from "./sharing";
import { externalURL } from "./remote";
import { transportJob } from "./background";

const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
export interface ImportIdentity {
  kind: "local" | "shared" | "current";
  filename?: string;
  handle?: GuideHandle;
  baseline?: string;
  hash?: string;
}
interface Context {
  core: Core;
  disclosureReady: Promise<unknown>;
  state(): {
    source: string;
    savedSource: string;
    filename: string;
    budget: number;
  };
  accept(
    job: CoreJob,
    result: PreparedGuide,
    budget: number,
    identity: ImportIdentity,
  ): Promise<void>;
  openInvalid(
    source: string,
    compilation: Compilation,
    identity: ImportIdentity,
    budget: number,
  ): void;
  approveCurrentBudget(budget: number): void;
  toast(message: string): void;
}
export function downloadSource(source: string, existing?: string) {
  const { filename: name, warning } = filenameSuggestion(source, existing);
  const url = URL.createObjectURL(
    new Blob([source.replace(/\r\n/g, "\n")], {
      type: "text/plain;charset=utf-8",
    }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return warning;
}
const aborted = (error: unknown) =>
  error instanceof DOMException && error.name === "AbortError";

/** Candidate workers own their worlds until acceptance. Dialogs carry source
 * snapshots, never authority to replace edits that happened later. */
export function createGuideTransfers(ctx: Context) {
  function download(source: string, existing?: string) {
    const warning = downloadSource(source, existing);
    if (warning) ctx.toast(warning);
  }
  const operation = el<HTMLDialogElement>("operation-dialog");
  let sequence = 0,
    cancelWork = () => {},
    shareSource = "",
    remoteHash = "";
  function cancel() {
    sequence++;
    cancelWork();
    cancelWork = () => {};
    if (operation.open) operation.close();
  }
  function review() {
    if (operation.matches(":modal")) return;
    if (operation.open) operation.close();
    operation.showModal();
  }
  function begin(title: string) {
    cancel();
    const ticket = sequence;
    el("operation-title").textContent = title;
    el("operation-status").textContent = "Working in the background…";
    for (const id of [
      "operation-diagnostics",
      "candidate-inspection",
      "operation-download",
      "download-current",
      "operation-unsaved",
      "raise-budget",
      "accept-guide",
    ])
      el(id).hidden = true;
    operation.show();
    return ticket;
  }
  function diagnostics(compilation: Compilation) {
    el("operation-diagnostics").hidden = false;
    el("operation-diagnostics").textContent = compilation.diagnostics
      .map((d) => `Line ${d.span.line}: ${d.message}`)
      .join("\n");
  }
  function inspect(source: string, incoming: boolean) {
    el("candidate-inspection").hidden = false;
    el<HTMLTextAreaElement>("candidate-source").value = source;
    el("operation-download").hidden = false;
    el("operation-download").textContent = incoming
      ? "Download incoming guide"
      : "Download guide";
    el("candidate-inspection").querySelector("summary")!.textContent = incoming
      ? "Preview incoming source"
      : "View source";
    el("operation-download").classList.add("text-button");
    el("operation-download").onclick = () => download(source);
  }
  function clearLocator(identity: ImportIdentity) {
    if (!identity.hash || location.hash !== identity.hash) return;
    const url = new URL(location.href),
      params = new URLSearchParams(url.hash.slice(1));
    params.delete("guide");
    params.delete("url");
    url.hash = params.toString();
    history.replaceState(history.state, "", url);
  }
  async function stage(
    raw: string,
    identity: ImportIdentity,
    ticket: number,
    budget = 100000,
    migrate = true,
  ) {
    if (ticket !== sequence) return;
    for (const id of [
      "operation-diagnostics",
      "raise-budget",
      "accept-guide",
      "download-current",
    ])
      el(id).hidden = true;
    inspect(raw, identity.kind !== "current");
    el("operation-status").textContent = "Validating guide…";
    const job = ctx.core.prepare(raw, budget, migrate);
    cancelWork = job.cancel;
    const result = await job.result;
    if (ticket !== sequence) {
      job.cancel();
      return;
    }
    const compilation = result.compilation;
    if (!compilation.guide || result.source === null) {
      review();
      diagnostics(compilation);
      job.cancel();
      const needsBudget = compilation.diagnostics.some(
        (d) => d.code === "operation-budget",
      );
      el("operation-status").textContent = needsBudget
        ? `Guide has ${compilation.operations} operations; approved limit ${budget}.${compilation.requested_budget ? ` Requested limit: ${compilation.requested_budget}.` : " Inspect source before raising the limit."}`
        : "Guide content is invalid. The active workspace is unchanged.";
      if (needsBudget) {
        el("raise-budget").hidden = false;
        el("raise-budget").onclick = () => {
          const actual = BigInt(compilation.operations),
            requested = BigInt(compilation.requested_budget ?? "0");
          const proposed = requested > actual ? requested : actual;
          const input = window.prompt(
            `Approve a limit for this guide/session? Actual operations: ${actual}. Requested: ${requested || "none"}.`,
            String(proposed),
          );
          if (input === null) return;
          const limit = Number(input);
          if (
            !Number.isSafeInteger(limit) ||
            limit < 1 ||
            BigInt(limit) < actual
          ) {
            el("operation-status").textContent =
              "Enter a positive safe integer at least as large as the actual operation count.";
            return;
          }
          if (identity.kind === "current") ctx.approveCurrentBudget(limit);
          el("raise-budget").hidden = true;
          void stage(raw, identity, ticket, limit, migrate).catch((error) =>
            failure(error, ticket),
          );
        };
      }
      if (identity.kind === "local") {
        if (ctx.state().source !== ctx.state().savedSource) {
          el("operation-status").append(
            document.createTextNode(
              " Open for editing replaces your unsaved source.",
            ),
          );
          el("download-current").hidden = false;
          el("operation-unsaved").hidden = false;
          el("download-current").onclick = () =>
            download(ctx.state().source, ctx.state().filename);
        }
        el("accept-guide").hidden = false;
        el("accept-guide").textContent = "Open for editing";
        el("accept-guide").onclick = () => {
          if (ticket !== sequence) return;
          ctx.openInvalid(raw, compilation, identity, budget);
          operation.close();
        };
      }
      return;
    }
    const accept = async () => {
      if (ticket !== sequence) return;
      // Recheck at activation, not only before downloading or validating.
      if (identity.kind === "current" && ctx.state().source !== raw) {
        job.cancel();
        el("operation-status").textContent =
          "Current source changed. Retry this action.";
        return;
      }
      await ctx.accept(job, result, budget, identity);
      if (ticket !== sequence) return;
      clearLocator(identity);
      operation.close();
      cancelWork = () => {};
      if (result.notices.length) ctx.toast(result.notices.join(" "));
    };
    const dirty = ctx.state().source !== ctx.state().savedSource;
    if (identity.kind !== "current" && dirty) {
      review();
      el("operation-title").textContent =
        identity.kind === "shared"
          ? "Open shared guide?"
          : "Open incoming guide?";
      el("operation-status").textContent =
        `${compilation.guide.title} · ${compilation.guide.steps.length} steps`;
      el("operation-unsaved").hidden = false;
      el("download-current").hidden = false;
      el("download-current").onclick = () =>
        download(ctx.state().source, ctx.state().filename);
      el("accept-guide").hidden = false;
      el("accept-guide").textContent = "Open guide";
      el("accept-guide").onclick = () =>
        void accept().catch((error) => failure(error, ticket));
    } else await accept();
  }
  function failure(error: unknown, ticket: number) {
    if (ticket !== sequence || aborted(error)) return;
    review();
    el("operation-status").textContent =
      error instanceof Error ? error.message : String(error);
  }
  el("cancel-operation").onclick = cancel;
  operation.oncancel = (event) => {
    event.preventDefault();
    cancel();
  };
  el("open").onclick = () => {
    cancel();
    void (async () => {
      const file = await openGuide();
      if (!file) return;
      const ticket = begin("Open guide");
      try {
        const source = new TextDecoder("utf-8", {
          fatal: true,
          ignoreBOM: true,
        }).decode(await file.file.arrayBuffer());
        await stage(
          source,
          {
            kind: "local",
            filename: file.file.name,
            handle: file.handle,
            baseline: source,
          },
          ticket,
        );
      } catch (error) {
        failure(error, ticket);
      }
    })().catch((error) => ctx.toast(String(error)));
  };
  el("migrate-guide").onclick = () => {
    const ticket = begin("Migrate current guide");
    void stage(
      ctx.state().source,
      { kind: "current" },
      ticket,
      ctx.state().budget,
      true,
    ).catch((error) => failure(error, ticket));
  };
  function raiseCurrent() {
    const ticket = begin("Review guide limit");
    void stage(
      ctx.state().source,
      { kind: "current" },
      ticket,
      ctx.state().budget,
      false,
    ).catch((error) => failure(error, ticket));
  }

  function showShare(link: string) {
    operation.close();
    el<HTMLDialogElement>("share-dialog").showModal();
    el<HTMLTextAreaElement>("share-link").value = link;
    const long = link.length > 8000,
      local =
        /^(localhost|127\.|\[::1\])/.test(location.hostname) ||
        location.protocol !== "https:";
    el("share-status").textContent =
      `${link.length.toLocaleString()} characters.${long ? " Compatibility may vary above 8,000. Download .mcguide is recommended." : ""}${local ? " This app address is local or may not be publicly reachable." : ""}`;
    el("share-copy").textContent = long ? "Copy long link anyway" : "Copy";
    if (!long)
      void copyText(link)
        .then(() =>
          el("share-status").append(document.createTextNode(" Copied.")),
        )
        .catch(() =>
          el("share-status").append(
            document.createTextNode(" Select the link or press Copy."),
          ),
        );
  }
  el("share-guide").onclick = () => {
    const source = ctx.state().source,
      ticket = begin("Prepare share link");
    shareSource = source;
    const job = ctx.core.prepare(source, ctx.state().budget);
    cancelWork = job.cancel;
    void (async () => {
      const prepared = await job.result;
      job.cancel();
      if (ticket !== sequence) return;
      if (!prepared.compilation.guide) {
        inspect(source, false);
        diagnostics(prepared.compilation);
        el("operation-status").textContent =
          "Fix current source diagnostics before sharing.";
        return;
      }
      const codec = transportJob({
        kind: "encode",
        source,
        address: location.href,
      });
      cancelWork = codec.cancel;
      const link = await codec.result;
      if (ticket !== sequence) return;
      if (ctx.state().source !== source)
        throw new Error("Source changed while preparing. Generate a new link.");
      cancelWork = () => {};
      showShare(link);
    })().catch((error) => failure(error, ticket));
  };
  el("share-copy").onclick = () =>
    void copyText(el<HTMLTextAreaElement>("share-link").value)
      .then(() =>
        el("share-status").append(document.createTextNode(" Copied.")),
      )
      .catch(() => {
        el("share-link").focus();
        el<HTMLTextAreaElement>("share-link").select();
      });
  el("share-download").onclick = () => download(shareSource);
  el("share-close").onclick = () =>
    el<HTMLDialogElement>("share-dialog").close();

  function remoteChanged() {
    try {
      const url = externalURL(el<HTMLInputElement>("remote-input").value);
      el("remote-host").textContent = `Host: ${url.host}`;
      el<HTMLButtonElement>("remote-load").disabled = el<HTMLButtonElement>(
        "remote-copy",
      ).disabled = false;
    } catch (error) {
      el("remote-host").textContent = String(
        error instanceof Error ? error.message : error,
      );
      el<HTMLButtonElement>("remote-load").disabled = el<HTMLButtonElement>(
        "remote-copy",
      ).disabled = true;
    }
    el("remote-link").hidden = true;
    el("remote-status").textContent = "";
  }
  function openRemote(value = "", hash = "") {
    cancel();
    remoteHash = hash;
    el<HTMLInputElement>("remote-input").value = value;
    remoteChanged();
    el<HTMLDialogElement>("remote-dialog").showModal();
  }
  el("open-url").onclick = () => openRemote();
  el("remote-input").oninput = remoteChanged;
  el("remote-copy").onclick = () => {
    try {
      const value = externalURL(
          el<HTMLInputElement>("remote-input").value,
        ).href,
        link = appLink(location.href, "url", value),
        area = el<HTMLTextAreaElement>("remote-link");
      area.value = link;
      area.hidden = false;
      if (
        link.length > 8000 &&
        !window.confirm(
          `This URL is ${link.length} characters. Copy long link anyway?`,
        )
      )
        return;
      void copyText(link)
        .then(
          () =>
            (el("remote-status").textContent =
              `Copied · ${link.length} characters.`),
        )
        .catch(() => {
          area.focus();
          area.select();
          el("remote-status").textContent = "Select and copy the app link.";
        });
    } catch (error) {
      el("remote-status").textContent = String(error);
    }
  };
  el("remote-load").onclick = () => {
    let value: string;
    try {
      value = externalURL(el<HTMLInputElement>("remote-input").value).href;
    } catch {
      return;
    }
    el<HTMLDialogElement>("remote-dialog").close();
    const ticket = begin("Download guide"),
      task = transportJob({ kind: "fetch", value });
    cancelWork = task.cancel;
    void task.result
      .then((source) =>
        stage(source, { kind: "shared", hash: remoteHash }, ticket),
      )
      .catch((error) => failure(error, ticket));
  };
  el("remote-close").onclick = () =>
    el<HTMLDialogElement>("remote-dialog").close();
  async function handleHash(onNavigation = false) {
    const hash = location.hash;
    await ctx.disclosureReady;
    const disclosure = document.querySelector<HTMLDialogElement>(
      "#ai-disclosure[open]",
    );
    if (disclosure)
      await new Promise<void>((resolve) =>
        disclosure.addEventListener("close", () => resolve(), { once: true }),
      );
    if (location.hash !== hash) return;
    let ticket = sequence;
    try {
      const locator = parseLocator(hash);
      if (!locator) {
        if (onNavigation) cancel();
        return;
      }
      cancel();
      ticket = sequence;
      for (const dialog of document.querySelectorAll<HTMLDialogElement>(
        "dialog[open]",
      ))
        dialog.close();
      if (locator.kind === "url") {
        openRemote(locator.value, hash);
        return;
      }
      ticket = begin("Decode shared guide");
      const task = transportJob({ kind: "decode", value: locator.value });
      cancelWork = task.cancel;
      await stage(await task.result, { kind: "shared", hash }, ticket);
    } catch (error) {
      if (ticket === sequence && location.hash === hash && !aborted(error)) {
        begin("Shared link error");
        el("operation-status").textContent =
          error instanceof Error ? error.message : String(error);
      }
    }
  }
  window.addEventListener("hashchange", () => void handleHash(true));
  return { handleHash, raiseCurrent, cancel };
}
