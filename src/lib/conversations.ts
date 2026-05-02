import { atom } from "jotai";
import { generateId } from "ai";
import {
  type Conversation,
  createConversation,
  deleteConversation as dbDelete,
  listConversations,
  updateConversationTitle,
} from "./db";

export { type Conversation };

export const conversationsAtom = atom<Conversation[]>([]);

export const activeConversationIdAtom = atom<string | undefined>(undefined);

export const loadConversationsAtom = atom(undefined, async (_get, set) => {
  const list = await listConversations();
  set(conversationsAtom, list);
});

export const createConversationAtom = atom(
  undefined,
  async (_get, set, title?: string) => {
    const id = generateId();
    const t = title ?? "New conversation";
    await createConversation(id, t);
    set(conversationsAtom, (prev) => [
      { id, title: t, createdAt: Date.now(), updatedAt: Date.now() },
      ...prev,
    ]);
    set(activeConversationIdAtom, id);
    return id;
  },
);

export const deleteConversationAtom = atom(
  undefined,
  async (get, set, id: string) => {
    await dbDelete(id);
    set(conversationsAtom, (prev) => prev.filter((c) => c.id !== id));
    const current = get(activeConversationIdAtom);
    if (current === id) {
      const remaining: Conversation[] = get(conversationsAtom);
      set(
        activeConversationIdAtom,
        remaining.length > 0 ? remaining[0]!.id : undefined,
      );
    }
  },
);

export const renameConversationAtom = atom(
  undefined,
  async (_get, set, { id, title }: { id: string; title: string }) => {
    await updateConversationTitle(id, title);
    set(conversationsAtom, (prev) =>
      prev.map((c) =>
        c.id === id ? { ...c, title, updatedAt: Date.now() } : c,
      ),
    );
  },
);
