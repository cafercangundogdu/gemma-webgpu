import { type UIMessage } from "ai";

interface ChatMessageProps {
  message: UIMessage;
}

export function ChatMessage({ message }: ChatMessageProps) {
  const isUser = message.role === "user";

  const images = message.parts
    .filter(
      (
        p,
      ): p is Extract<
        typeof p,
        { type: "file"; url: string; mediaType: string }
      > =>
        p.type === "file" &&
        "url" in p &&
        "mediaType" in p &&
        (p as { mediaType: string }).mediaType.startsWith("image/"),
    )
    .map((p, i) => ({
      key: `img-${message.id}-${i}`,
      url: p.url,
    }));

  const text = message.parts
    .filter((p): p is Extract<typeof p, { type: "text" }> => p.type === "text")
    .map((p) => p.text)
    .join("");

  if (!text && images.length === 0) return null;

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[80%] rounded-2xl px-4 py-3 ${
          isUser
            ? "bg-(--color-user-bg) text-(--color-text)"
            : "bg-(--color-assistant-bg) text-(--color-text)"
        }`}
      >
        <p className="text-xs font-medium mb-1 text-(--color-text-muted)">
          {isUser ? "You" : "Gemma"}
        </p>
        {images.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-2">
            {images.map((img) => (
              <img
                key={img.key}
                src={img.url}
                alt=""
                className="max-h-48 rounded-lg object-contain"
              />
            ))}
          </div>
        )}
        {text && (
          <div className="text-sm leading-relaxed whitespace-pre-wrap">
            {text}
          </div>
        )}
      </div>
    </div>
  );
}
