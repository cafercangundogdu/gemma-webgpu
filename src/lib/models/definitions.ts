import { type ModelConfig, type ModelId, type ModelState } from "./types";

export const MODEL_CONFIGS: Readonly<Record<ModelId, ModelConfig>> = {
  "gemma-4-e2b": {
    id: "gemma-4-e2b",
    hfModelId: "onnx-community/gemma-4-E2B-it-ONNX",
    displayName: "Gemma 4 E2B",
  },
  "gemma-4-e4b": {
    id: "gemma-4-e4b",
    hfModelId: "onnx-community/gemma-4-E4B-it-ONNX",
    displayName: "Gemma 4 E4B",
  },
};

export const ALL_MODEL_IDS: readonly ModelId[] = [
  "gemma-4-e2b",
  "gemma-4-e4b",
] as const;

export function createInitialStates(): Record<ModelId, ModelState> {
  return {
    "gemma-4-e2b": {
      config: MODEL_CONFIGS["gemma-4-e2b"],
      status: "idle",
      progress: 0,
      error: undefined,
    },
    "gemma-4-e4b": {
      config: MODEL_CONFIGS["gemma-4-e4b"],
      status: "idle",
      progress: 0,
      error: undefined,
    },
  };
}
