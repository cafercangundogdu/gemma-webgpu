import {
  AutoProcessor,
  env,
  Gemma4ForConditionalGeneration,
  type PretrainedModelOptions,
  type ProgressCallback,
  RawImage,
  TextStreamer,
} from "@huggingface/transformers";
import { getModelCache } from "./cache";
import { MODEL_CONFIGS } from "./definitions";
import {
  type DeviceType,
  type GenerateOptions,
  type ModelId,
  type ProgressInfo,
  type ProgressStatus,
} from "./types";

const log = (...args: unknown[]) => console.log("[Manager]", ...args);
const logError = (...args: unknown[]) => console.error("[Manager]", ...args);

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  name: string;
  arguments: string;
}

export interface TextPart {
  type: "text";
  text: string;
}

export interface ImagePart {
  type: "image";
  data: string;
  mimeType: string;
}

export type ContentPart = TextPart | ImagePart;

export interface ChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | ContentPart[];
  toolCalls?: ToolCall[];
  toolCallId?: string;
}

export interface GenerateResult {
  text: string;
  inputTokenCount: number;
  outputTokenCount: number;
  toolCalls: ToolCall[];
}

type OnProgress = (info: ProgressInfo) => void;

interface ProgressData {
  status?: string;
  file?: string;
  progress?: number;
  loaded?: number;
  total?: number;
}

interface LoadedModel {
  model: InstanceType<typeof Gemma4ForConditionalGeneration>;
  processor: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>;
  modelId: ModelId;
}

const EMPTY_PROGRESS: Omit<ProgressInfo, "modelId" | "status"> = {
  file: undefined,
  progress: undefined,
  loaded: undefined,
  total: undefined,
};

const SPECIAL_TOKENS = [
  "<eos>",
  "<bos>",
  "<end_of_turn>",
  "<start_of_turn>",
  "<|turn>",
  "<turn|>",
  "<|tool>",
  "<tool|>",
  "<|tool_call>",
  "<tool_call|>",
  "<|tool_response>",
  "<tool_response|>",
  "<|channel>",
  "<channel|>",
  "<|think|>",
  "<|image|>",
  "<image|>",
  '<|"|>',
];

function stripSpecialTokens(text: string): string {
  let result = text;
  for (const token of SPECIAL_TOKENS) {
    if (result.includes(token)) {
      result = result.split(token).join("");
    }
  }
  return result;
}

function parseToolCalls(text: string): ToolCall[] {
  const calls: ToolCall[] = [];
  const regex = /<\|tool_call>call:(\w+)(\{.*?\})<tool_call\|>/g;
  const matches = text.matchAll(regex);
  for (const match of matches) {
    calls.push({
      name: match[1]!,
      arguments: match[2]!.replace(/<\|"\|>/g, '"'),
    });
  }
  return calls;
}

async function findF16Adapter(): Promise<GPUAdapter | undefined> {
  const prefs: GPURequestAdapterOptions[] = [
    { powerPreference: "low-power" },
    { powerPreference: "high-performance" },
    {},
  ];

  const tried = new Set<string>();
  const allAdapters: { name: string; f16: boolean }[] = [];

  for (const options of prefs) {
    try {
      const adapter = await navigator.gpu.requestAdapter(options);
      if (!adapter) continue;
      const id =
        adapter.info?.description ??
        adapter.info?.device ??
        adapter.info?.vendor ??
        JSON.stringify(options);
      if (tried.has(id)) continue;
      tried.add(id);
      const hasF16 = adapter.features.has("shader-f16");
      allAdapters.push({ name: id, f16: hasF16 });
      log(
        "Adapter:",
        id,
        "| f16:",
        hasF16,
        "| pref:",
        options.powerPreference ?? "default",
      );
      if (hasF16) return adapter;
    } catch (e) {
      log("Adapter request failed:", e);
    }
  }

  log(
    "No f16 adapter. Checked:",
    allAdapters.map((a) => `${a.name} (f16:${a.f16})`).join(", "),
  );
  return undefined;
}

let cachedAdapter: GPUAdapter | undefined;

function patchWebGPU(adapter: GPUAdapter): void {
  const originalRequestAdapter = navigator.gpu.requestAdapter.bind(
    navigator.gpu,
  );

  navigator.gpu.requestAdapter = async (
    _options?: GPURequestAdapterOptions,
  ) => {
    log(
      "requestAdapter intercepted, returning cached adapter (f16:",
      adapter.features.has("shader-f16"),
      ")",
    );
    return adapter;
  };

  const originalRequestDevice = GPUAdapter.prototype.requestDevice;

  GPUAdapter.prototype.requestDevice = function (
    descriptor?: GPUDeviceDescriptor,
  ) {
    const features = [...(descriptor?.requiredFeatures ?? [])];
    if (
      this.features.has("shader-f16") &&
      !features.includes("shader-f16" as GPUFeatureName)
    ) {
      features.push("shader-f16" as GPUFeatureName);
      log("requestDevice: injected shader-f16 into requiredFeatures");
    }
    return originalRequestDevice.call(this, {
      ...descriptor,
      requiredFeatures: features,
    });
  };

  log("WebGPU monkeypatches installed");

  const restore = () => {
    navigator.gpu.requestAdapter = originalRequestAdapter;
    GPUAdapter.prototype.requestDevice = originalRequestDevice;
    log("WebGPU monkeypatches restored");
  };

  window.addEventListener("beforeunload", restore);
}

async function detectDevice(): Promise<DeviceType> {
  if (!navigator.gpu) return "wasm";
  try {
    const adapter = await findF16Adapter();
    if (adapter) {
      log("Using f16-capable WebGPU adapter:", adapter.info?.description);
      cachedAdapter = adapter;
      return "webgpu";
    }
    log("No f16-capable adapter found, falling back to WASM");
    return "wasm";
  } catch {
    return "wasm";
  }
}

function toProgressStatus(status: string | undefined): ProgressStatus {
  if (
    status === "downloading" ||
    status === "loading" ||
    status === "ready" ||
    status === "error"
  ) {
    return status;
  }
  return "loading";
}

const IMAGE_TOKEN = "\u2588";
const TOOL_DECL_PREFIX = "<|tool>declaration:";
const TOOL_DECL_SUFFIX = "<tool|>";
const TOOL_CALL_PREFIX = "<|tool_call>call:";
const TOOL_CALL_SUFFIX = "<tool_call|>";
const TOOL_RESP_PREFIX = "<|tool_response>response:";
const TOOL_RESP_SUFFIX = "<tool_response|>";
const QUOTE = '<|"|>';

function escapeToolString(value: string): string {
  return `${QUOTE}${value}${QUOTE}`;
}

function formatToolDeclarations(tools: ToolDefinition[]): string {
  return tools
    .map((tool) => {
      const params = JSON.stringify(tool.parameters);
      return `${TOOL_DECL_PREFIX}${tool.name}{description:${escapeToolString(tool.description)},parameters:${params}}${TOOL_DECL_SUFFIX}`;
    })
    .join("");
}

function formatToolCalls(calls: ToolCall[]): string {
  return calls
    .map(
      (call) =>
        `${TOOL_CALL_PREFIX}${call.name}${call.arguments}${TOOL_CALL_SUFFIX}`,
    )
    .join("");
}

function formatToolResponse(name: string, result: string): string {
  return `${TOOL_RESP_PREFIX}${name}{value:${escapeToolString(result)}}${TOOL_RESP_SUFFIX}`;
}

interface PreparedInput {
  prompt: string;
  images: Promise<RawImage>[];
  tools: ToolDefinition[];
}

function buildPrompt(
  messages: ChatMessage[],
  tools?: ToolDefinition[],
): PreparedInput {
  const images: Promise<RawImage>[] = [];
  const hasTools = tools && tools.length > 0;

  let prompt = "";

  if (hasTools) {
    const decl = formatToolDeclarations(tools);
    prompt += `<|turn>system\nYou are a helpful assistant.\n${decl}<turn|>\n`;
  }

  for (const msg of messages) {
    const role = msg.role === "assistant" ? "model" : msg.role;

    if (msg.role === "tool") {
      const toolName = msg.toolCallId ?? "unknown";
      const content =
        typeof msg.content === "string"
          ? msg.content
          : msg.content
              .filter((p): p is TextPart => p.type === "text")
              .map((p) => p.text)
              .join("");
      prompt += formatToolResponse(toolName, content);
      continue;
    }

    let text = "";
    if (typeof msg.content === "string") {
      text = msg.content;
    } else {
      for (const part of msg.content) {
        if (part.type === "text") {
          text += part.text;
        } else if (part.type === "image") {
          text += IMAGE_TOKEN;
          images.push(RawImage.fromURL(part.data));
        }
      }
    }

    let block = text;
    if (msg.role === "assistant" && msg.toolCalls && msg.toolCalls.length > 0) {
      block = formatToolCalls(msg.toolCalls) + text;
    }

    prompt += `<|turn>${role}\n${block}<turn|>\n`;
  }
  prompt += "<|turn>model\n";

  return { prompt, images, tools: tools ?? [] };
}

export class ModelManager {
  private loaded: LoadedModel | undefined;
  private onProgress: OnProgress | undefined;
  private abortController: AbortController | undefined;

  constructor() {
    const cache = getModelCache();
    env.useCustomCache = true;
    env.customCache = cache;
    env.allowLocalModels = false;
  }

  setProgressHandler(handler: OnProgress | undefined): void {
    this.onProgress = handler;
  }

  private emitProgress(info: ProgressInfo): void {
    this.onProgress?.(info);
  }

  private createProgressCallback(modelId: ModelId): ProgressCallback {
    return (data: ProgressData) => {
      this.emitProgress({
        ...EMPTY_PROGRESS,
        modelId,
        status: toProgressStatus(data.status),
        file: data.file,
        progress: data.progress,
        loaded: data.loaded,
        total: data.total,
      });
    };
  }

  async load(
    modelId: ModelId,
    options?: { readonly signal?: AbortSignal },
  ): Promise<void> {
    if (this.loaded?.modelId === modelId) {
      return;
    }

    await this.unload();

    this.abortController = new AbortController();
    const signal = options?.signal ?? this.abortController.signal;
    const config = MODEL_CONFIGS[modelId];
    const progressCallback = this.createProgressCallback(modelId);

    try {
      this.emitProgress({
        ...EMPTY_PROGRESS,
        modelId,
        status: "downloading",
        progress: 0,
      });

      const device = await detectDevice();
      log("Detected device:", device);

      if (device === "webgpu" && cachedAdapter) {
        patchWebGPU(cachedAdapter);
      }

      const loadOptions: PretrainedModelOptions = {
        dtype: "q4f16",
        progress_callback: progressCallback,
        ...(device === "webgpu" ? { device: "webgpu" } : {}),
      };

      log("Loading model:", config.hfModelId);

      const [model, processor] = await Promise.all([
        Gemma4ForConditionalGeneration.from_pretrained(
          config.hfModelId,
          loadOptions,
        ),
        AutoProcessor.from_pretrained(config.hfModelId),
      ]);

      log("Model loaded successfully");

      signal.throwIfAborted();

      this.loaded = {
        model: model as InstanceType<typeof Gemma4ForConditionalGeneration>,
        processor,
        modelId,
      };

      this.emitProgress({
        ...EMPTY_PROGRESS,
        modelId,
        status: "ready",
        progress: 1,
      });
    } catch (error) {
      logError("Model load failed:", error);
      const message =
        error instanceof Error ? error.message : "Unknown error loading model";
      this.emitProgress({
        ...EMPTY_PROGRESS,
        modelId,
        status: "error",
        progress: 0,
      });
      throw new Error(`Failed to load ${config.displayName}: ${message}`, {
        cause: error,
      });
    }
  }

  async unload(): Promise<void> {
    this.abortController?.abort();
    this.abortController = undefined;

    if (this.loaded) {
      await this.loaded.model.dispose();
      this.loaded = undefined;
    }
  }

  private async prepareInputs(
    messages: ChatMessage[],
    tools?: ToolDefinition[],
  ) {
    if (!this.loaded) {
      throw new Error("No model loaded. Call load() first.");
    }

    const { processor } = this.loaded;
    const tokenizer = processor.tokenizer;
    if (!tokenizer) {
      throw new Error("Tokenizer not available");
    }

    const hasImages = messages.some(
      (msg) =>
        typeof msg.content !== "string" &&
        msg.content.some((p) => p.type === "image"),
    );

    if (hasImages) {
      const templateMessages = [];
      const images: Promise<RawImage>[] = [];

      for (const msg of messages) {
        const role = msg.role === "assistant" ? "model" : msg.role;
        if (typeof msg.content === "string") {
          templateMessages.push({ role, content: msg.content });
        } else {
          const content: { type: string; text?: string }[] = [];
          for (const part of msg.content) {
            if (part.type === "text") {
              content.push({ type: "text", text: part.text });
            } else if (part.type === "image") {
              content.push({ type: "image" });
              images.push(RawImage.fromURL(part.data));
            }
          }
          templateMessages.push({ role, content });
        }
      }

      const prompt = processor.apply_chat_template(templateMessages, {
        add_generation_prompt: true,
      });

      log("Processing with", images.length, "images");
      const resolved = await Promise.all(images);
      const inputs = await processor(prompt, resolved, undefined, {
        add_special_tokens: false,
      });
      return inputs;
    }

    const { prompt } = buildPrompt(messages, tools);
    return tokenizer(prompt, { add_special_tokens: false });
  }

  async generate(
    messages: ChatMessage[],
    options?: GenerateOptions,
  ): Promise<GenerateResult> {
    if (!this.loaded) {
      throw new Error("No model loaded. Call load() first.");
    }

    const { model, processor } = this.loaded;
    const tokenizer = processor.tokenizer;
    if (!tokenizer) {
      throw new Error("Tokenizer not available");
    }
    const inputs = await this.prepareInputs(messages, options?.tools);

    const result = await model.generate({
      ...inputs,
      max_new_tokens: options?.maxNewTokens ?? 2048,
      temperature: options?.temperature ?? 1.0,
      top_p: options?.topP ?? 0.95,
      do_sample: true,
    });

    const outputIds: number[] =
      "tolist" in result
        ? ((result.tolist() as number[][])[0] ?? [])
        : Array.isArray(result)
          ? Array.isArray(result[0])
            ? result[0]
            : []
          : [];
    const decoded = tokenizer.decode(outputIds, {
      skip_special_tokens: false,
    });

    const toolCalls = parseToolCalls(decoded);
    const generatedText = stripSpecialTokens(decoded);
    return {
      text: generatedText.trim(),
      inputTokenCount: 0,
      outputTokenCount: 0,
      toolCalls,
    };
  }

  async streamGenerate(
    messages: ChatMessage[],
    onToken: (text: string) => void,
    options?: GenerateOptions,
  ): Promise<GenerateResult> {
    log("streamGenerate called, messages:", messages.length);
    if (!this.loaded) {
      throw new Error("No model loaded. Call load() first.");
    }

    const { model, processor } = this.loaded;
    const tokenizer = processor.tokenizer;
    if (!tokenizer) {
      throw new Error("Tokenizer not available");
    }

    const inputs = await this.prepareInputs(messages, options?.tools);

    let outputTokenCount = 0;
    let fullOutput = "";

    const streamer = new TextStreamer(tokenizer, {
      skip_prompt: true,
      skip_special_tokens: false,
      callback_function: (text: string) => {
        outputTokenCount++;
        fullOutput += text;
        if (outputTokenCount <= 3 || outputTokenCount % 50 === 0) {
          log(
            "Token #",
            outputTokenCount,
            "raw:",
            JSON.stringify(text.slice(0, 50)),
          );
        }
        const clean = stripSpecialTokens(text);
        if (clean) {
          onToken(clean);
        }
      },
    });

    log("Starting generation...");
    this.abortController = new AbortController();

    try {
      await model.generate({
        ...inputs,
        max_new_tokens: options?.maxNewTokens ?? 512,
        temperature: options?.temperature ?? 0.7,
        top_p: options?.topP ?? 0.9,
        do_sample: true,
        streamer,
      });
      log("Generation completed, tokens:", outputTokenCount);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        log("Generation aborted");
      } else {
        throw e;
      }
    } finally {
      this.abortController = undefined;
    }

    const toolCalls = parseToolCalls(fullOutput);
    return {
      text: "",
      inputTokenCount: 0,
      outputTokenCount,
      toolCalls,
    };
  }

  getLoadedModelId(): ModelId | undefined {
    return this.loaded?.modelId;
  }

  isReady(): boolean {
    return this.loaded !== undefined;
  }

  abort(): void {
    this.abortController?.abort();
    this.abortController = undefined;
  }
}

let managerInstance: ModelManager | undefined;

export function getModelManager(): ModelManager {
  if (!managerInstance) {
    managerInstance = new ModelManager();
  }
  return managerInstance;
}
