const DB_NAME = "gemma-webgpu-model-cache";
const DB_VERSION = 1;
const RESPONSE_STORE = "responses";

interface CachedEntry {
  readonly key: string;
  readonly status: number;
  readonly statusText: string;
  readonly headers: Record<string, string>;
  readonly body: ArrayBuffer;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(RESPONSE_STORE)) {
        const store = db.createObjectStore(RESPONSE_STORE, {
          keyPath: "key",
        });
        store.createIndex("key", "key", { unique: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export class IdbCache {
  private dbPromise: Promise<IDBDatabase> | undefined;

  private getDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = openDatabase();
    }
    return this.dbPromise;
  }

  async match(request: string): Promise<Response | undefined> {
    const db = await this.getDb();
    return new Promise<Response | undefined>((resolve, reject) => {
      const tx = db.transaction(RESPONSE_STORE, "readonly");
      const store = tx.objectStore(RESPONSE_STORE);
      const req = store.get(request);
      req.onsuccess = () => {
        const entry = req.result as CachedEntry | undefined;
        if (!entry) {
          resolve(undefined);
          return;
        }
        const headers = new Headers();
        for (const [key, value] of Object.entries(entry.headers)) {
          headers.set(key, value);
        }
        resolve(
          new Response(entry.body, {
            status: entry.status,
            statusText: entry.statusText,
            headers,
          }),
        );
      };
      req.onerror = () => reject(req.error);
    });
  }

  async put(request: string, response: Response): Promise<void> {
    const db = await this.getDb();
    const body = await response.arrayBuffer();
    const headers: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      headers[key] = value;
    });

    const entry: CachedEntry = {
      key: request,
      status: response.status,
      statusText: response.statusText,
      headers,
      body,
    };

    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(RESPONSE_STORE, "readwrite");
      const store = tx.objectStore(RESPONSE_STORE);
      const req = store.put(entry);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async delete(request: string): Promise<boolean> {
    const db = await this.getDb();
    return new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(RESPONSE_STORE, "readwrite");
      const store = tx.objectStore(RESPONSE_STORE);
      const req = store.delete(request);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error);
    });
  }

  async keys(): Promise<string[]> {
    const db = await this.getDb();
    return new Promise<string[]>((resolve, reject) => {
      const tx = db.transaction(RESPONSE_STORE, "readonly");
      const store = tx.objectStore(RESPONSE_STORE);
      const req = store.getAllKeys();
      req.onsuccess = () => resolve(req.result as string[]);
      req.onerror = () => reject(req.error);
    });
  }

  async clear(): Promise<void> {
    const db = await this.getDb();
    return new Promise<void>((resolve, reject) => {
      const tx = db.transaction(RESPONSE_STORE, "readwrite");
      const store = tx.objectStore(RESPONSE_STORE);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async destroy(): Promise<void> {
    if (this.dbPromise) {
      const db = await this.dbPromise;
      db.close();
      this.dbPromise = undefined;
    }
    return new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
}

let cacheInstance: IdbCache | undefined;

export function getModelCache(): IdbCache {
  if (!cacheInstance) {
    cacheInstance = new IdbCache();
  }
  return cacheInstance;
}
