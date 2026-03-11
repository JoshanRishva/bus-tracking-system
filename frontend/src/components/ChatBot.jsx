import { useEffect, useRef, useState } from "react";

const quickActions = [
  "Where is my bus?",
  "Show bus route",
  "Check ETA",
  "Nearest stop",
];

export default function BusChatbot({ onSendMessage }) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hi! I’m your bus assistant. Ask me about bus location, routes, stops, or ETA.",
    },
  ]);

  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  }, [isOpen]);

  const addAssistantMessage = (text) => {
    setMessages((prev) => [...prev, { role: "assistant", text }]);
  };

  const sendMessage = async (customText) => {
    const finalMessage = (customText || input).trim();
    if (!finalMessage || loading) return;

    setMessages((prev) => [...prev, { role: "user", text: finalMessage }]);
    setInput("");
    setLoading(true);

    try {
      if (onSendMessage) {
        const reply = await onSendMessage(finalMessage, messages);

        addAssistantMessage(
          typeof reply === "string" && reply.trim()
            ? reply
            : "I received your message."
        );
      } else {
        addAssistantMessage(
          "Frontend is ready. Connect the backend to start getting live responses."
        );
      }
    } catch (error) {
      addAssistantMessage("Something went wrong while sending your message.");
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") {
      sendMessage();
    }
  };

  const clearChat = () => {
    setMessages([
      {
        role: "assistant",
        text: "Hi! I’m your bus assistant. Ask me about bus location, routes, stops, or ETA.",
      },
    ]);
  };

  return (
    <>
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-5 right-5 z-[9999] flex items-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-xl transition hover:scale-105 hover:bg-blue-700"
        >
          <span className="text-base">🚌</span>
          <span>Bus Assistant</span>
        </button>
      )}

      {isOpen && (
        <div className="fixed bottom-4 right-4 z-[9999] flex h-[580px] w-[380px] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl max-sm:bottom-2 max-sm:right-2 max-sm:h-[78vh] max-sm:w-[calc(100vw-16px)]">
          <div className="bg-blue-600 px-5 py-4 text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-xl">
                  🚌
                </div>
                <div>
                  <h2 className="text-base font-bold">Bus Assistant</h2>
                  <p className="mt-1 text-xs text-blue-100">
                    Bus tracking help, routes, stops and ETA
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={clearChat}
                  className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium transition hover:bg-white/20"
                >
                  Clear
                </button>
                <button
                  onClick={() => setIsOpen(false)}
                  className="rounded-lg bg-white/10 px-2.5 py-1 text-xl leading-none transition hover:bg-white/20"
                >
                  ×
                </button>
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto bg-slate-50 px-4 py-4">
            <div className="space-y-3">
              {messages.map((msg, index) => (
                <div
                  key={index}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                      msg.role === "user"
                        ? "rounded-br-md bg-blue-600 text-white"
                        : "rounded-bl-md border border-slate-200 bg-white text-slate-800"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl rounded-bl-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">
                    Typing...
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </div>

          <div className="border-t border-slate-200 bg-white p-3">
            <div className="mb-3 flex flex-wrap gap-2">
              {quickActions.map((item, index) => (
                <button
                  key={index}
                  onClick={() => sendMessage(item)}
                  className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-200"
                >
                  {item}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2">
              <input
                ref={inputRef}
                type="text"
                placeholder="Ask something..."
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                className="flex-1 bg-transparent px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400"
              />

              <button
                onClick={() => sendMessage()}
                disabled={loading || !input.trim()}
                className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}