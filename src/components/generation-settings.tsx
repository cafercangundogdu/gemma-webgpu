import { useAtom } from "jotai";
import { useState } from "react";
import { generationSettingsAtom } from "../lib/models";

export function GenerationSettings() {
  const [settings, setSettings] = useAtom(generationSettingsAtom);
  const [open, setOpen] = useState(false);

  const update = (patch: Partial<typeof settings>) =>
    setSettings((s) => ({ ...s, ...patch }));

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm text-(--color-text-muted) hover:text-(--color-text) transition-colors"
        title="Generation settings"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-(--color-surface) border border-(--color-border) rounded-xl p-5 w-80 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-(--color-text)">
            Generation Settings
          </h3>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-(--color-text-muted) hover:text-(--color-text)"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="space-y-3">
          <SettingSlider
            label="Max Tokens"
            value={settings.maxNewTokens}
            min={128}
            max={8192}
            step={128}
            display={String(settings.maxNewTokens)}
            onChange={(v) => update({ maxNewTokens: v })}
          />
          <SettingSlider
            label="Temperature"
            value={settings.temperature}
            min={0}
            max={2}
            step={0.05}
            display={settings.temperature.toFixed(2)}
            onChange={(v) => update({ temperature: v })}
          />
          <SettingSlider
            label="Top P"
            value={settings.topP}
            min={0.1}
            max={1}
            step={0.05}
            display={settings.topP.toFixed(2)}
            onChange={(v) => update({ topP: v })}
          />
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() =>
              setSettings({ maxNewTokens: 2048, temperature: 1.0, topP: 0.95 })
            }
            className="flex-1 text-xs px-3 py-1.5 rounded-lg border border-(--color-border) text-(--color-text-muted) hover:text-(--color-text) hover:border-(--color-border-focus) transition-colors"
          >
            Reset to Default
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex-1 text-xs px-3 py-1.5 rounded-lg bg-(--color-accent) text-white hover:bg-(--color-accent-hover) transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function SettingSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between items-center mb-1">
        <span className="text-xs text-(--color-text-muted)">{label}</span>
        <span className="text-xs font-mono text-(--color-text)">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full h-1.5 rounded-full appearance-none bg-(--color-border) accent-(--color-accent) cursor-pointer"
      />
    </div>
  );
}
