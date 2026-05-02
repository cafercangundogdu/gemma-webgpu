import { useAtom, useSetAtom } from "jotai";
import { type FormEvent, useState } from "react";
import {
  activeConversationIdAtom,
  createConversationAtom,
  deleteConversationAtom,
  conversationsAtom,
  renameConversationAtom,
  type Conversation,
} from "../lib/conversations";

export function Sidebar() {
  const [conversations] = useAtom(conversationsAtom);
  const [activeId, setActiveId] = useAtom(activeConversationIdAtom);
  const create = useSetAtom(createConversationAtom);
  const deleteConv = useSetAtom(deleteConversationAtom);

  return (
    <aside className="w-64 shrink-0 border-r border-(--color-border) flex flex-col bg-(--color-surface)">
      <div className="p-3 border-b border-(--color-border)">
        <button
          type="button"
          onClick={() => create()}
          className="w-full px-3 py-2 rounded-lg border border-(--color-border) text-sm text-(--color-text) hover:bg-(--color-surface-hover) transition-colors"
        >
          + New Chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {conversations.length === 0 && (
          <p className="text-xs text-(--color-text-dim) px-2 py-4 text-center">
            No conversations yet
          </p>
        )}
        {conversations.map((conv) => (
          <ConversationItem
            key={conv.id}
            conversation={conv}
            isActive={conv.id === activeId}
            onSelect={() => setActiveId(conv.id)}
            onDelete={() => deleteConv(conv.id)}
          />
        ))}
      </div>
    </aside>
  );
}

function ConversationItem({
  conversation,
  isActive,
  onSelect,
  onDelete,
}: {
  conversation: Conversation;
  isActive: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  const rename = useSetAtom(renameConversationAtom);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(conversation.title);

  const startEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setEditTitle(conversation.title);
    setEditing(true);
  };

  const submitEdit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = editTitle.trim();
    if (trimmed && trimmed !== conversation.title) {
      rename({ id: conversation.id, title: trimmed });
    }
    setEditing(false);
  };

  const timeAgo = relativeTime(conversation.updatedAt);

  return (
    <div
      onClick={onSelect}
      className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors ${
        isActive
          ? "bg-(--color-accent)/15 text-(--color-text)"
          : "text-(--color-text-muted) hover:bg-(--color-surface-hover) hover:text-(--color-text)"
      }`}
    >
      <div className="flex-1 min-w-0">
        {editing ? (
          <form onSubmit={submitEdit} onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onBlur={submitEdit}
              autoFocus
              className="w-full bg-transparent text-sm border-b border-(--color-accent) outline-none text-(--color-text) px-0 py-0"
            />
          </form>
        ) : (
          <>
            <p className="text-sm truncate">{conversation.title}</p>
            <p className="text-[10px] text-(--color-text-dim) mt-0.5">
              {timeAgo}
            </p>
          </>
        )}
      </div>

      {!editing && (
        <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={startEdit}
            className="p-1 rounded hover:bg-(--color-border) text-(--color-text-dim) hover:text-(--color-text)"
            title="Rename"
          >
            <SvgPen />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            className="p-1 rounded hover:bg-red-900/30 text-(--color-text-dim) hover:text-red-400"
            title="Delete"
          >
            <SvgTrash />
          </button>
        </div>
      )}
    </div>
  );
}

function relativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

function SvgPen() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    </svg>
  );
}

function SvgTrash() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    </svg>
  );
}
