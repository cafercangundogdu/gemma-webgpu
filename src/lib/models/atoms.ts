import { atom } from "jotai";
import { createInitialStates } from "./definitions";
import { getModelManager } from "./manager";
import { type ModelId, type ModelState } from "./types";

export interface GenerationSettings {
  maxNewTokens: number;
  temperature: number;
  topP: number;
}

export const generationSettingsAtom = atom<GenerationSettings>({
  maxNewTokens: 2048,
  temperature: 1.0,
  topP: 0.95,
});

export const modelStatesAtom = atom<Record<ModelId, ModelState>>(
  createInitialStates(),
);

export const activeModelIdAtom = atom<ModelId | undefined>(undefined);

export const loadingModelIdAtom = atom<ModelId | undefined>(undefined);

export const activeModelAtom = atom((get) => {
  const id = get(activeModelIdAtom);
  if (!id) return undefined;
  const states = get(modelStatesAtom);
  return states[id];
});

export const availableModelsAtom = atom((get) => {
  const states = get(modelStatesAtom);
  return Object.values(states);
});

function updateModelState(
  set: (a: typeof modelStatesAtom, v: Record<ModelId, ModelState>) => void,
  get: () => Record<ModelId, ModelState>,
  modelId: ModelId,
  patch: Partial<ModelState>,
): void {
  const states = get();
  const current = states[modelId];
  if (!current) return;
  set(modelStatesAtom, {
    ...states,
    [modelId]: { ...current, ...patch },
  });
}

export const loadModelAtom = atom(
  undefined,
  async (_get, set, modelId: ModelId) => {
    const manager = getModelManager();

    set(loadingModelIdAtom, modelId);

    manager.setProgressHandler((info) => {
      const current = _get(modelStatesAtom);
      const state = current[info.modelId];
      if (!state) return;

      const patch: Partial<ModelState> = {
        status: info.status,
      };

      if (info.progress !== undefined) {
        patch.progress =
          info.progress > 1 ? info.progress / 100 : info.progress;
      }

      if (info.status === "error") {
        patch.error = "Model loading failed";
      }

      set(modelStatesAtom, {
        ...current,
        [info.modelId]: { ...state, ...patch },
      });
    });

    updateModelState(
      (a, v) => set(a, v),
      () => _get(modelStatesAtom),
      modelId,
      { status: "downloading", progress: 0, error: undefined },
    );

    try {
      await manager.load(modelId);
      set(activeModelIdAtom, modelId);

      updateModelState(
        (a, v) => set(a, v),
        () => _get(modelStatesAtom),
        modelId,
        { status: "ready", progress: 1 },
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to load model";
      updateModelState(
        (a, v) => set(a, v),
        () => _get(modelStatesAtom),
        modelId,
        { status: "error", progress: 0, error: message },
      );
      throw error;
    } finally {
      set(loadingModelIdAtom, undefined);
    }
  },
);

export const unloadModelAtom = atom(undefined, async (get, set) => {
  const manager = getModelManager();
  const activeId = get(activeModelIdAtom);

  await manager.unload();

  if (activeId) {
    updateModelState(
      (a, v) => set(a, v),
      () => get(modelStatesAtom),
      activeId,
      { status: "idle", progress: 0, error: undefined },
    );
  }

  set(activeModelIdAtom, undefined);
});
