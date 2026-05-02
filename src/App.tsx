import { useChat } from "@ai-sdk/react";
import { useAtomValue } from "jotai";
import { ChatInput } from "./components/chat-input";
import { ChatMessage } from "./components/chat-message";
import { ChatMessages } from "./components/chat-messages";
import { ModelSelector } from "./components/model-selector";
import { createGemmaTransport } from "./lib/ai";
import { activeModelAtom } from "./lib/models";

const transport = createGemmaTransport();

export function App() {
  const activeModel = useAtomValue(activeModelAtom);
  const modelReady = activeModel?.status === "ready";

  const { messages, sendMessage, status, stop } = useChat({ transport });

  console.log("[App] status:", status, "messages:", messages.length);

  const isStreaming = status === "streaming";

  return (
    <div className="flex flex-col h-full">
      <header className="border-b border-(--color-border) px-4 py-3 flex items-center justify-between">
        <h1 className="text-base font-semibold text-(--color-text)">
          Gemma WebGPU
        </h1>
        <ModelSelector />
      </header>

      <ChatMessages messageCount={messages.length} isStreaming={isStreaming}>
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
          <ChatMessage key={msg.id} message={msg} />
        ))}
      </ChatMessages>

      <ChatInput
        onSend={(text, images) => {
          console.log(
            "[App] sendMessage called, text:",
            text,
            "images:",
            images.length,
          );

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
  );
}
