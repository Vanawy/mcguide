/** Browser draft recovery. Large guide text stays in IndexedDB; sessionStorage
 * identifies the tab. Assets, disclosure acknowledgments, and preferences remain
 * shared. A copied tab must claim a different record before it can write. */
interface Persistence {
  recall<T>(key: string): Promise<T | undefined>;
  remember(key: string, value: unknown): Promise<void>;
}
interface Session {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
interface Environment {
  session: Session | undefined;
  locks: LockManager | undefined;
}
export interface DraftStore<T> {
  read(): Promise<T | undefined>;
  write(value: T): Promise<void>;
  close(): void;
}
const tabKey = "mcguide-draft-id";
const fallbackKey = "mcguide-draft";
const latestKey = "draft"; // Read/write compatibility with the original recovery record.

function browser(): Environment {
  let session: Session | undefined;
  try {
    session = window.sessionStorage;
  } catch {
    /* Storage can be denied. */
  }
  return { session, locks: navigator.locks };
}

/** Hold an exclusive native lock until this document closes. Reload releases the
 * old document's lock; Duplicate/Open in new tab can inherit sessionStorage but
 * cannot inherit ownership of the same writable recovery record. */
async function claim(
  locks: LockManager,
  id: string,
): Promise<(() => void) | undefined> {
  return new Promise((resolve, reject) => {
    void locks
      .request(`mcguide-draft:${id}`, { ifAvailable: true }, (lock) => {
        if (!lock) {
          resolve(undefined);
          return;
        }
        return new Promise<void>((release) => resolve(release));
      })
      .catch(reject);
  });
}

function sessionDraft<T>(
  persistence: Persistence,
  session: Session | undefined,
): DraftStore<T> {
  return {
    async read() {
      if (!session) return persistence.recall<T>(latestKey);
      const saved = session.getItem(fallbackKey);
      if (saved !== null) return JSON.parse(saved) as T;
      const previous = session.getItem(tabKey);
      return persistence.recall<T>(previous ? `draft:${previous}` : latestKey);
    },
    async write(value) {
      if (!session)
        throw new Error(
          "Tab storage is unavailable. Save your guide to keep changes after reload.",
        );
      // An independent per-tab copy is essential even without Web Locks. Never
      // fall back to writing only the shared record when this operation fails.
      session.setItem(fallbackKey, JSON.stringify(value));
      await persistence.remember(latestKey, value).catch(() => undefined);
    },
    close() {},
  };
}

export async function openDraft<T>(
  persistence: Persistence,
  environment: Environment = browser(),
): Promise<DraftStore<T>> {
  const { session, locks } = environment;
  if (!session || !locks) return sessionDraft(persistence, session);
  let release: (() => void) | undefined;
  try {
    const stored = session.getItem(tabKey);
    const previous =
      stored && /^[0-9a-f-]{36}$/i.test(stored) ? stored : undefined;
    let id = previous ?? crypto.randomUUID();
    release = await claim(locks, id);
    if (!release) {
      id = crypto.randomUUID();
      release = await claim(locks, id);
    }
    if (!release)
      throw new Error("Unable to claim this tab's recovery record.");
    const key = `draft:${id}`;
    const fallback = session.getItem(fallbackKey);
    if (id !== previous || fallback !== null) {
      const saved =
        fallback !== null
          ? (JSON.parse(fallback) as T)
          : await persistence.recall<T>(
              previous ? `draft:${previous}` : latestKey,
            );
      // Publish the pointer only after its seed is durable. Refresh during
      // initialization can still find the previous recovery record.
      if (saved !== undefined) await persistence.remember(key, saved);
      session.setItem(tabKey, id);
      session.removeItem(fallbackKey);
    }
    let pending = Promise.resolve();
    return {
      read: () => persistence.recall<T>(key),
      write(value) {
        const saved = structuredClone(value);
        const next = pending
          .catch(() => undefined)
          .then(async () => {
            await persistence.remember(key, saved);
            // A fresh tab can still reopen the last guide. Existing tabs always
            // recover their own record, never this shared convenience snapshot.
            await persistence.remember(latestKey, saved).catch(() => undefined);
          });
        pending = next;
        return next;
      },
      close: release,
    };
  } catch {
    release?.();
    return sessionDraft(persistence, session);
  }
}
