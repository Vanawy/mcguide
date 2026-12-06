import { encodeGuide, decodeGuide } from "./sharing";
import { fetchGuide } from "./remote";
self.onmessage = async ({ data }) => {
  try {
    const result =
      data.kind === "encode"
        ? await encodeGuide(data.source, data.address)
        : data.kind === "decode"
          ? await decodeGuide(data.value)
          : await fetchGuide(data.value);
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
