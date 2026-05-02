import { useEffect, useRef } from "react";

interface ChatMessagesProps {
  children: React.ReactNode;
  messageCount: number;
  isStreaming: boolean;
}

export function ChatMessages({
  children,
  messageCount,
  isStreaming,
}: ChatMessagesProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const prevCount = useRef(0);

  useEffect(() => {
    const hasNewMessages = messageCount !== prevCount.current;
    prevCount.current = messageCount;

    if (hasNewMessages || isStreaming) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messageCount, isStreaming]);

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      {children}
      {isStreaming && (
        <div className="flex justify-start">
          <div className="bg-(--color-assistant-bg) rounded-2xl px-4 py-3">
            <div className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-(--color-accent) animate-bounce [animation-delay:0ms]" />
              <span className="h-1.5 w-1.5 rounded-full bg-(--color-accent) animate-bounce [animation-delay:150ms]" />
              <span className="h-1.5 w-1.5 rounded-full bg-(--color-accent) animate-bounce [animation-delay:300ms]" />
            </div>
          </div>
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
}
