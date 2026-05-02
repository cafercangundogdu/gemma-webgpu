import type { UIMessage } from "ai";

const DB_NAME = "gemma-webgpu";
const DB_VERSION = 1;

export interface Conversation {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
}

interface MessageRecord {
  id: string;
  conversationId: string;
  messages: UIMessage[];
}

let dbPromise: Promise<IDBDatabase> | undefined;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("conversations")) {
        db.createObjectStore("conversations", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("messages")) {
        db.createObjectStore("messages", { keyPath: "conversationId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function withStore<T>(
  stores: string[],
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(stores, mode);
        const store = transaction.objectStore(stores[0]!);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export async function createConversation(
  id: string,
  title: string,
): Promise<void> {
  const now = Date.now();
  await withStore(["conversations"], "readwrite", (store) =>
    store.add({ id, title, createdAt: now, updatedAt: now }),
  );
}

export async function listConversations(): Promise<Conversation[]> {
  const all = await withStore<Conversation[]>(["conversations"], "readonly", (store) =>
    store.getAll(),
  );
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getMessages(
  conversationId: string,
): Promise<UIMessage[]> {
  const record = await withStore<MessageRecord | undefined>(
    ["messages"],
    "readonly",
    (store) => store.get(conversationId),
  );
  return record?.messages ?? [];
}

export async function saveMessages(
  conversationId: string,
  messages: UIMessage[],
): Promise<void> {
  await withStore(["messages"], "readwrite", (store) =>
    store.put({ id: conversationId, conversationId, messages }),
  );
}

export async function updateConversationTitle(
  id: string,
  title: string,
): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("conversations", "readwrite");
    const store = transaction.objectStore("conversations");
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const conv = getReq.result;
      if (!conv) { resolve(); return; }
      conv.title = title;
      conv.updatedAt = Date.now();
      const putReq = store.put(conv);
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}

export async function deleteConversation(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(["conversations", "messages"], "readwrite");
    transaction.objectStore("conversations").delete(id);
    transaction.objectStore("messages").delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function touchConversation(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("conversations", "readwrite");
    const store = transaction.objectStore("conversations");
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const conv = getReq.result;
      if (!conv) { resolve(); return; }
      conv.updatedAt = Date.now();
      const putReq = store.put(conv);
      putReq.onsuccess = () => resolve();
      putReq.onerror = () => reject(putReq.error);
    };
    getReq.onerror = () => reject(getReq.error);
  });
}
