import { useChat } from "@ai-sdk/react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useEffect, useRef, useState } from "react";
import { ChatInput } from "./components/chat-input";
import { ChatMessage } from "./components/chat-message";
import { ChatMessages } from "./components/chat-messages";
import { GenerationSettings } from "./components/generation-settings";
import { ModelSelector } from "./components/model-selector";
import { Sidebar } from "./components/sidebar";
import { createGemmaTransport } from "./lib/ai";
import {
  activeConversationIdAtom,
  createConversationAtom,
  loadConversationsAtom,
  renameConversationAtom,
} from "./lib/conversations";
import { getMessages, saveMessages, touchConversation } from "./lib/db";
import { activeModelAtom } from "./lib/models";

const transport = createGemmaTransport();

export function App() {
  const activeModel = useAtomValue(activeModelAtom);
  const modelReady = activeModel?.status === "ready";

  const [activeId] = useAtom(activeConversationIdAtom);
  const [initialMessages, setInitialMessages] = useState<
    import("ai").UIMessage[] | undefined
  >(undefined);
  const [chatKey, setChatKey] = useState(0);
  const loadConvs = useSetAtom(loadConversationsAtom);
  const createConv = useSetAtom(createConversationAtom);
  const renameConv = useSetAtom(renameConversationAtom);

  const prevActiveIdRef = useRef<string | undefined>(undefined);

  const chatOpts: Parameters<typeof useChat>[0] = { transport };
  if (activeId) chatOpts.id = activeId;
  if (initialMessages && initialMessages.length > 0) chatOpts.messages = initialMessages;

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { messages, sendMessage, status, stop } = useChat(chatOpts);

  const isStreaming = status === "streaming";

  // Load conversations on mount
  useEffect(() => {
    loadConvs();
  }, [loadConvs]);

  // Auto-create first conversation
  useEffect(() => {
    if (activeId === undefined) {
      createConv();
    }
  }, [activeId, createConv]);

  // Load messages when switching conversations
  useEffect(() => {
    if (activeId && activeId !== prevActiveIdRef.current) {
      prevActiveIdRef.current = activeId;
      getMessages(activeId).then((msgs) => {
        setInitialMessages(msgs.length > 0 ? msgs : undefined);
        setChatKey((k) => k + 1);
      });
    }
  }, [activeId]);

  // Persist messages on change
  const prevLenRef = useRef(0);
  useEffect(() => {
    if (activeId && messages.length > 0) {
      saveMessages(activeId, messages);
      touchConversation(activeId);

      // Auto-title from first user message
      if (prevLenRef.current === 0 && messages.length > 0) {
        const firstText = messages[0]?.parts
          ?.filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
          .map((p) => p.text)
          .join("")
          .trim();
        if (firstText) {
          const title = firstText.length > 50 ? firstText.slice(0, 47) + "..." : firstText;
          renameConv({ id: activeId, title });
        }
      }
    }
    prevLenRef.current = messages.length;
  }, [activeId, messages, renameConv]);

  return (
    <div className="flex h-full">
      <Sidebar />

      <div className="flex flex-col flex-1 min-w-0">
        <header className="border-b border-(--color-border) px-4 py-3 flex items-center justify-between shrink-0">
          <h1 className="text-base font-semibold text-(--color-text)">
            Gemma WebGPU
          </h1>
          <div className="flex items-center gap-3">
            <GenerationSettings />
            <ModelSelector />
          </div>
        </header>

        <ChatMessages key={chatKey} messageCount={messages.length} isStreaming={isStreaming}>
          {messages.length === 0 && (
            <div className="flex items-center justify-center h-full">
              <div className="text-center space-y-3">
                <p className="text-lg text-(--color-text-muted)">
                  {modelReady ? "Start a conversation" : "Load a model to begin"}
                </p>
                {!modelReady && (
                  <p className="text-sm text-(--color-text-dim)">
                    Select a model from the header above
                  </p>
                )}
              </div>
            </div>
          )}
          {messages.map((msg) => (
            <ChatMessage
              key={msg.id}
              message={msg}
              isStreaming={isStreaming && msg === messages[messages.length - 1]}
            />
          ))}
        </ChatMessages>

        <ChatInput
          onSend={(text, images) => {
            const fileParts = images.map((img) => ({
              type: "file" as const,
              mediaType: img.mimeType,
              url: img.dataUrl,
            }));

            sendMessage({
              text: text || "Describe this image",
              files: fileParts,
            });
          }}
          onStop={stop}
          disabled={!modelReady}
          isStreaming={isStreaming}
        />
      </div>
    </div>
  );
}
