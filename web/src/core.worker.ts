import init, {
  load_with_budget,
  migrate_and_load,
  select_reader_step,
  preview_reader_step,
  resource_counts,
} from "./generated/mcguide_wasm";
const ready = init();
self.onmessage = async ({ data }) => {
  try {
    await ready;
    let result: unknown;
    if (data.kind === "load") {
      result = data.migrate
        ? migrate_and_load(data.source, data.budget)
        : {
            source: data.source,
            compilation: load_with_budget(data.source, data.budget),
            changed: false,
            notices: [],
          };
    } else if (data.kind === "select")
      result = select_reader_step(data.index, data.choices);
    else if (data.kind === "preview")
      result = preview_reader_step(data.index, data.choices);
    else if (data.kind === "resources")
      result = resource_counts(data.choices, data.temporary);
    else throw new Error("Unknown core worker request.");
    self.postMessage({ id: data.id, result });
  } catch (error) {
    self.postMessage({
      id: data.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
