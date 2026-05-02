import {
  type ChatTransport,
  isTextUIPart,
  type UIMessage,
  type UIMessageChunk,
} from "ai";
import { getDefaultStore } from "jotai";
import {
  type ChatMessage,
  type ContentPart,
  getModelManager,
} from "../models/manager";
import { generationSettingsAtom } from "../models/atoms";

const log = (...args: unknown[]) => console.log("[Transport]", ...args);
const logError = (...args: unknown[]) => console.error("[Transport]", ...args);

function uiMessagesToChatMessages(messages: UIMessage[]): ChatMessage[] {
  const result: ChatMessage[] = [];

  for (const msg of messages) {
    const parts: ContentPart[] = [];
    for (const part of msg.parts) {
      if (isTextUIPart(part)) {
        if (part.text.trim()) {
          parts.push({ type: "text", text: part.text });
        }
      } else if (part.type === "file" && "url" in part) {
        const filePart = part as {
          type: "file";
          mediaType: string;
          url: string;
        };
        const url = filePart.url;
        if (
          url.startsWith("data:") &&
          filePart.mediaType.startsWith("image/")
        ) {
          parts.push({
            type: "image",
            data: url,
            mimeType: filePart.mediaType,
          });
        }
      }
    }

    if (parts.length === 0) continue;

    const hasOnlyText = parts.every((p) => p.type === "text");
    if (hasOnlyText) {
      result.push({
        role: msg.role,
        content: parts
          .filter(
            (p): p is Extract<typeof p, { type: "text" }> => p.type === "text",
          )
          .map((p) => p.text)
          .join("\n"),
      });
    } else {
      result.push({ role: msg.role, content: parts });
    }
  }

  return result;
}

export class GemmaTransport implements ChatTransport<UIMessage> {
  async sendMessages(options: {
    trigger: "submit-message" | "regenerate-message";
    chatId: string;
    messageId: string | undefined;
    messages: UIMessage[];
    abortSignal: AbortSignal | undefined;
  }): Promise<ReadableStream<UIMessageChunk>> {
    log(
      "sendMessages called, trigger:",
      options.trigger,
      "messages:",
      options.messages.length,
    );

    const manager = getModelManager();
    const loadedId = manager.getLoadedModelId();
    log("Manager ready:", manager.isReady(), "loadedId:", loadedId);

    if (!manager.isReady() || !loadedId) {
      log("Model not ready, returning error stream");
      return new ReadableStream<UIMessageChunk>({
        start(controller) {
          controller.enqueue({
            type: "error",
            errorText: "No model loaded. Please load a model first.",
          });
          controller.close();
        },
      });
    }

    const chatMessages = uiMessagesToChatMessages(options.messages);
    log(
      "Converted to chat messages:",
      chatMessages.length,
      chatMessages.map((m) => m.role),
    );
    const textId = `txt-${Date.now()}`;
    const messageId = options.messageId ?? `msg-${Date.now()}`;

    log("Creating ReadableStream, textId:", textId, "messageId:", messageId);

    return new ReadableStream<UIMessageChunk>({
      async start(controller) {
        log("Stream start() called");
        controller.enqueue({
          type: "start",
          messageId,
        });

        controller.enqueue({
          type: "text-start",
          id: textId,
        });

        try {
          const settings = getDefaultStore().get(generationSettingsAtom);
          let tokenCount = 0;
          await manager.streamGenerate(
            chatMessages,
            (tokenText) => {
              tokenCount++;
              if (tokenCount <= 3 || tokenCount % 50 === 0) {
                log(
                  "Enqueueing text-delta #",
                  tokenCount,
                  "len:",
                  tokenText.length,
                );
              }
              controller.enqueue({
                type: "text-delta",
                id: textId,
                delta: tokenText,
              });
            },
            {
              maxNewTokens: settings.maxNewTokens,
              temperature: settings.temperature,
              topP: settings.topP,
              ...(options.abortSignal ? { signal: options.abortSignal } : {}),
            },
          );
          log("streamGenerate completed, total tokens:", tokenCount);

          controller.enqueue({
            type: "text-end",
            id: textId,
          });

          controller.enqueue({
            type: "finish",
            finishReason: "stop",
          });
          log("Stream finishing with stop");
        } catch (error) {
          logError("streamGenerate error:", error);
          controller.enqueue({
            type: "text-end",
            id: textId,
          });

          controller.enqueue({
            type: "error",
            errorText:
              error instanceof Error ? error.message : "Generation failed",
          });

          controller.enqueue({
            type: "finish",
            finishReason: "error",
          });
        } finally {
          controller.close();
          log("Stream closed");
        }
      },
    });
  }

  async reconnectToStream(): Promise<ReadableStream<UIMessageChunk> | null> {
    return null;
  }
}

export function createGemmaTransport(): GemmaTransport {
  return new GemmaTransport();
}
