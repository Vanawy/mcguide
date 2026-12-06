/** Disposable jobs make cancellation stop CPU work as well as ignore its result. */
export function transportJob(request: Record<string, unknown>) {
  const worker = new Worker(new URL("./transport.worker.ts", import.meta.url), {
    type: "module",
  });
  let rejectJob: (reason: unknown) => void = () => {};
  const result = new Promise<string>((resolve, reject) => {
    rejectJob = reject;
    worker.onmessage = ({ data }) => {
      worker.terminate();
      data.error ? reject(new Error(data.error)) : resolve(data.result);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(new Error("Background processing failed."));
    };
    worker.postMessage(request);
  });
  return {
    result,
    cancel() {
      worker.terminate();
      rejectJob(new DOMException("Canceled", "AbortError"));
    },
  };
}
