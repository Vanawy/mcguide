const database = "mcguide-local";

async function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
export async function remember(key: string, value: unknown): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("files", "readwrite");
      transaction.objectStore("files").put(value, key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () =>
        reject(transaction.error);
    });
  } finally {
    db.close();
  }
}
export async function recall<T>(key: string): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const request = db.transaction("files").objectStore("files").get(key);
      request.onsuccess = () => resolve(request.result as T | undefined);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
export async function forget(key: string): Promise<void> {
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("files", "readwrite");
      transaction.objectStore("files").delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = transaction.onabort = () =>
        reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

interface LocalHandle {
  name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<{
    write(data: string): Promise<void>;
    close(): Promise<void>;
  }>;
}
interface PickerWindow {
  showOpenFilePicker?(options: unknown): Promise<LocalHandle[]>;
  showSaveFilePicker?(options: unknown): Promise<LocalHandle>;
}
const pickers = window as Window & PickerWindow;
const guideType = [
  {
    description: "Minecraft build guide",
    accept: { "text/plain": [".mcguide"] },
  },
];

export async function openGuide(): Promise<{
  file: File;
  handle?: LocalHandle;
} | null> {
  if (pickers.showOpenFilePicker) {
    try {
      const [handle] = await pickers.showOpenFilePicker({
        types: guideType,
        multiple: false,
      });
      return { file: await handle.getFile(), handle };
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError")
        return null;
      throw error;
    }
  }
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".mcguide,text/plain";
    input.addEventListener(
      "change",
      () => resolve(input.files?.[0] ? { file: input.files[0] } : null),
      { once: true },
    );
    input.addEventListener("cancel", () => resolve(null), { once: true });
    input.click();
  });
}
export async function saveGuide(
  source: string,
  filename: string,
  handle?: LocalHandle,
  saveAs = false,
): Promise<{ handle?: LocalHandle; downloaded: boolean } | null> {
  let selected = saveAs ? undefined : handle;
  if (!selected && pickers.showSaveFilePicker) {
    try {
      selected = await pickers.showSaveFilePicker({
        types: guideType,
        suggestedName: filename,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError")
        return null;
      throw error;
    }
  }
  if (selected) {
    const writable = await selected.createWritable();
    await writable.write(source);
    await writable.close();
    return { handle: selected, downloaded: false };
  }
  const url = URL.createObjectURL(
    new Blob([source], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { downloaded: true };
}
export type GuideHandle = LocalHandle;
