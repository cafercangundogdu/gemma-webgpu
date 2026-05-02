import { type ToolDefinition } from "./manager";

export type ModelId = "gemma-4-e2b" | "gemma-4-e4b";

export type DeviceType = "webgpu" | "wasm";

export type ProgressStatus = "downloading" | "loading" | "ready" | "error";

export interface ModelConfig {
  readonly id: ModelId;
  readonly hfModelId: string;
  readonly displayName: string;
}

export type ModelStatus = "idle" | ProgressStatus;

export interface ModelState {
  readonly config: ModelConfig;
  status: ModelStatus;
  progress: number;
  error: string | undefined;
}

export interface GenerateOptions {
  readonly maxNewTokens?: number;
  readonly temperature?: number;
  readonly topP?: number;
  readonly signal?: AbortSignal;
  readonly tools?: ToolDefinition[];
}

export interface ProgressInfo {
  readonly modelId: ModelId;
  readonly status: ProgressStatus;
  readonly file: string | undefined;
  readonly progress: number | undefined;
  readonly loaded: number | undefined;
  readonly total: number | undefined;
}
