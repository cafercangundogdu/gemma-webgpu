import { useAtomValue, useSetAtom } from "jotai";
import {
  activeModelAtom,
  loadingModelIdAtom,
  loadModelAtom,
  type ModelId,
  modelStatesAtom,
} from "../lib/models";

const MODEL_OPTIONS: Array<{ id: ModelId; label: string }> = [
  { id: "gemma-4-e2b", label: "Gemma 4 E2B" },
  { id: "gemma-4-e4b", label: "Gemma 4 E4B" },
];

export function ModelSelector() {
  const activeModel = useAtomValue(activeModelAtom);
  const loadingId = useAtomValue(loadingModelIdAtom);
  const modelStates = useAtomValue(modelStatesAtom);
  const loadModel = useSetAtom(loadModelAtom);

  if (activeModel?.status === "ready" && !loadingId) {
    return (
      <div className="flex items-center gap-2 text-sm text-(--color-text-muted)">
        <span className="inline-block h-2 w-2 rounded-full bg-green-500" />
        {activeModel.config.displayName} loaded
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      {MODEL_OPTIONS.map((opt) => {
        const state = modelStates[opt.id];
        const isLoading = loadingId === opt.id;
        const isAnyLoading = loadingId !== undefined;

        return (
          <button
            key={opt.id}
            onClick={() => loadModel(opt.id)}
            disabled={isAnyLoading}
            className="rounded-lg border border-(--color-border) bg-(--color-surface) px-3 py-1.5 text-sm text-(--color-text) transition-colors hover:bg-(--color-surface-hover) hover:border-(--color-border-focus) disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading
              ? `Loading ${Math.round((state?.progress ?? 0) * 100)}%`
              : opt.label}
          </button>
        );
      })}
    </div>
  );
}
