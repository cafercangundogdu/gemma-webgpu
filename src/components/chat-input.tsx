import { type FormEvent, type KeyboardEvent, useRef, useState } from "react";

interface AttachedImage {
  id: string;
  dataUrl: string;
  mimeType: string;
  file: File;
}

interface ChatInputProps {
  onSend: (message: string, images: AttachedImage[]) => void;
  onStop: () => void;
  disabled: boolean;
  isStreaming: boolean;
}

export function ChatInput({
  onSend,
  onStop,
  disabled,
  isStreaming,
}: ChatInputProps) {
  const [input, setInput] = useState("");
  const [images, setImages] = useState<AttachedImage[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && images.length === 0) || disabled) return;
    onSend(trimmed, images);
    setInput("");
    setImages([]);
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleInput = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  };

  const handleImageSelect = async () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async () => {
    const files = fileInputRef.current?.files;
    if (!files) return;

    const newImages: AttachedImage[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/")) continue;
      const dataUrl = await readFileAsDataUrl(file);
      newImages.push({
        id: `img-${Date.now()}-${Math.random()}`,
        dataUrl,
        mimeType: file.type,
        file,
      });
    }

    setImages((prev) => [...prev, ...newImages]);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeImage = (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-(--color-border) p-4"
    >
      {images.length > 0 && (
        <div className="flex gap-2 mb-3 max-w-3xl mx-auto flex-wrap">
          {images.map((img) => (
            <div key={img.id} className="relative group">
              <img
                src={img.dataUrl}
                alt=""
                className="h-20 w-20 object-cover rounded-lg border border-(--color-border)"
              />
              <button
                type="button"
                onClick={() => removeImage(img.id)}
                className="absolute -top-1.5 -right-1.5 h-5 w-5 rounded-full bg-red-600 text-white text-xs flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                x
              </button>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-end gap-3 max-w-3xl mx-auto">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={handleImageSelect}
          disabled={disabled || isStreaming}
          className="rounded-xl border border-(--color-border) bg-(--color-surface) px-3 py-3 text-sm text-(--color-text-muted) transition-colors hover:bg-(--color-border) disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          title="Attach image"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <polyline points="21,15 16,10 5,21" />
          </svg>
        </button>
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onInput={handleInput}
          placeholder={disabled ? "Load a model first..." : "Type a message..."}
          disabled={disabled || isStreaming}
          rows={1}
          className="flex-1 resize-none rounded-xl border border-(--color-border) bg-(--color-surface) px-4 py-3 text-sm text-(--color-text) placeholder:text-(--color-text-dim) transition-colors focus:outline-none focus:border-(--color-accent) disabled:opacity-50 disabled:cursor-not-allowed"
        />
        {isStreaming ? (
          <button
            type="button"
            onClick={onStop}
            className="rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-red-700 shrink-0"
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            disabled={disabled || (!input.trim() && images.length === 0)}
            className="rounded-xl bg-(--color-accent) px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-(--color-accent-hover) disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          >
            Send
          </button>
        )}
      </div>
    </form>
  );
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
