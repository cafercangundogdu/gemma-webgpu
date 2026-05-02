import { type LanguageModelV3 } from "@ai-sdk/provider";
import {
  type ChatMessage,
  type ContentPart,
  getModelManager,
} from "../models/manager";
import { type GenerateOptions, type ModelId } from "../models/types";

type V3Usage =
  Awaited<ReturnType<LanguageModelV3["doGenerate"]>> extends {
    usage: infer U;
  }
    ? U
    : never;

function createUsage(input: number, output: number): V3Usage {
  return {
    inputTokens: {
      total: input,
      noCache: input,
      cacheRead: undefined,
      cacheWrite: undefined,
    },
    outputTokens: {
      total: output,
      text: output,
      reasoning: undefined,
    },
  };
}

function extractContentFromParts(
  parts: Array<{
    type: string;
    text?: string;
    data?: string | URL | Uint8Array;
    mediaType?: string;
  }>,
): string | ContentPart[] {
  const contentParts: ContentPart[] = [];

  for (const p of parts) {
    if (p.type === "text" && p.text) {
      contentParts.push({ type: "text", text: p.text });
    } else if (
      p.type === "file" &&
      p.data &&
      p.mediaType?.startsWith("image/")
    ) {
      contentParts.push({
        type: "image",
        data: typeof p.data === "string" ? p.data : p.data.toString(),
        mimeType: p.mediaType,
      });
    } else if (p.type === "image" && p.data) {
      contentParts.push({
        type: "image",
        data: typeof p.data === "string" ? p.data : p.data.toString(),
        mimeType: p.mediaType ?? "image/png",
      });
    }
  }

  if (contentParts.length === 0) return "";
  const hasOnlyText = contentParts.every((p) => p.type === "text");
  if (hasOnlyText) {
    return contentParts
      .filter(
        (p): p is Extract<typeof p, { type: "text" }> => p.type === "text",
      )
      .map((p) => p.text)
      .join("\n");
  }
  return contentParts;
}

function promptToMessages(
  prompt: Parameters<LanguageModelV3["doGenerate"]>[0]["prompt"],
): ChatMessage[] {
  const messages: ChatMessage[] = [];

  for (const msg of prompt) {
    if (msg.role === "system") {
      messages.push({ role: "system", content: msg.content });
      continue;
    }

    if (msg.role === "user") {
      const content = extractContentFromParts(msg.content);
      messages.push({ role: "user", content });
      continue;
    }

    if (msg.role === "assistant") {
      const content = extractContentFromParts(msg.content);
      if (
        typeof content === "string" ? content.length > 0 : content.length > 0
      ) {
        messages.push({ role: "assistant", content });
      }
    }
  }

  return messages;
}

function toGenerateOptions(
  options: Parameters<LanguageModelV3["doGenerate"]>[0],
): GenerateOptions {
  return {
    ...(options.maxOutputTokens !== undefined
      ? { maxNewTokens: options.maxOutputTokens }
      : {}),
    ...(options.temperature !== undefined
      ? { temperature: options.temperature }
      : {}),
    ...(options.topP !== undefined ? { topP: options.topP } : {}),
    ...(options.abortSignal !== undefined
      ? { signal: options.abortSignal }
      : {}),
  };
}

export function createGemmaLanguageModel(modelId: ModelId): LanguageModelV3 {
  return {
    specificationVersion: "v3",
    provider: "gemma-webgpu",
    modelId,
    supportedUrls: {},

    async doGenerate(options) {
      const manager = getModelManager();

      if (!manager.isReady() || manager.getLoadedModelId() !== modelId) {
        throw new Error(
          `Model "${modelId}" is not loaded. Load it before generating.`,
        );
      }

      const messages = promptToMessages(options.prompt);
      const result = await manager.generate(
        messages,
        toGenerateOptions(options),
      );

      return {
        content: [{ type: "text", text: result.text }],
        finishReason: { unified: "stop", raw: undefined },
        usage: createUsage(result.inputTokenCount, result.outputTokenCount),
        warnings: [],
      };
    },

    async doStream(options) {
      const manager = getModelManager();

      if (!manager.isReady() || manager.getLoadedModelId() !== modelId) {
        throw new Error(
          `Model "${modelId}" is not loaded. Load it before generating.`,
        );
      }

      const messages = promptToMessages(options.prompt);
      const textId = `txt-${Date.now()}`;
      const genOpts = toGenerateOptions(options);

      const stream = new ReadableStream({
        async start(controller) {
          controller.enqueue({
            type: "stream-start",
            warnings: [],
          });

          controller.enqueue({
            type: "text-start",
            id: textId,
          });

          try {
            const result = await manager.streamGenerate(
              messages,
              (tokenText) => {
                controller.enqueue({
                  type: "text-delta",
                  id: textId,
                  delta: tokenText,
                });
              },
              genOpts,
            );

            controller.enqueue({
              type: "text-end",
              id: textId,
            });

            controller.enqueue({
              type: "finish",
              usage: createUsage(
                result.inputTokenCount,
                result.outputTokenCount,
              ),
              finishReason: { unified: "stop", raw: undefined },
            });
          } catch (error) {
            controller.enqueue({
              type: "error",
              error:
                error instanceof Error
                  ? error
                  : new Error(
                      typeof error === "string" ? error : "Generation failed",
                    ),
            });
          } finally {
            controller.close();
          }
        },
      });

      return { stream };
    },
  };
}
