import { useEffect, useRef, useState } from "react";

// Chat backend (Cloudflare Worker). Can be overridden with VITE_CHAT_API_URL in .env / Vercel.
const API_URL = import.meta.env.VITE_CHAT_API_URL || "https://sk-ortho-chat.skortho.workers.dev/chat";

const WHATSAPP = "923002278196";
const WA_LINK = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
  "Hello Dr. Shoaib, I would like to book an appointment.",
)}`;

type Msg = { role: "user" | "assistant"; content: string; handoff?: boolean };

const SUGGESTIONS = [
  "Which treatments does the doctor offer?",
  "What are the doctor's qualifications?",
  "Do you offer online consultation?",
  "How can I book an appointment?",
  "ڈاکٹر صاحب کن بیماریوں کا علاج کرتے ہیں؟",
  "کلینک کہاں ہے؟",
];

// Show the WhatsApp button when the reply points to WhatsApp or says the bot doesn't know.
const NEEDS_WHATSAPP =
  /whats\s?app|واٹس\s?ایپ|don'?t have|do not have|not available|no information|معلومات نہیں|معلومات دستیاب نہیں|maloomat nahi/i;

const showWhatsApp = (m: Msg) => m.role === "assistant" && (m.handoff || NEEDS_WHATSAPP.test(m.content));

// Random visitor ID for the per-visitor daily limit (many mobile users share one IP).
// Kept in localStorage; if storage is blocked, a new ID is made for each page load.
// It is not linked to any personal data and no chat history is saved.
const VISITOR_KEY = "sk_chat_visitor_id";

function newId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  }
}

let visitorId: string | null = null;

function getVisitorId(): string {
  if (visitorId) return visitorId;
  try {
    const saved = localStorage.getItem(VISITOR_KEY);
    if (saved && saved.length <= 64) {
      visitorId = saved;
    } else {
      visitorId = newId();
      localStorage.setItem(VISITOR_KEY, visitorId);
    }
  } catch {
    visitorId = visitorId ?? newId();
  }
  return visitorId;
}

// Bot icon: body uses the text colour (currentColor); eyes and smile use the site's primary blue.
const BotIcon = ({ className = "h-8 w-8" }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} fill="none" aria-hidden="true">
    <line x1="16" y1="4.5" x2="16" y2="8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    <circle cx="16" cy="4" r="2" fill="currentColor" />
    <rect x="6" y="8" width="20" height="16" rx="5" fill="currentColor" />
    <rect x="3" y="13" width="3" height="6" rx="1.5" fill="currentColor" />
    <rect x="26" y="13" width="3" height="6" rx="1.5" fill="currentColor" />
    <circle cx="12" cy="15" r="2.2" className="fill-primary" />
    <circle cx="20" cy="15" r="2.2" className="fill-primary" />
    <path d="M12.5 19.5c1 1 2.2 1.5 3.5 1.5s2.5-.5 3.5-1.5" className="stroke-primary" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

// Small round avatar shown beside the bot's messages.
const BotAvatar = () => (
  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
    <BotIcon className="h-5 w-5" />
  </span>
);

const GREETING: Msg = {
  role: "assistant",
  content:
    "Assalam o Alaikum! I can help with the doctor's services, clinic location and booking. You can write in English or Urdu.",
};

const ChatWidget = () => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([GREETING]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function send(text: string) {
    const clean = text.trim().slice(0, 500);
    if (!clean || loading) return;
    const next: Msg[] = [...messages, { role: "user", content: clean }];
    setMessages(next);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Send only the conversation, without the greeting, last 6 turns.
        body: JSON.stringify({
          messages: next.slice(1).slice(-6).map(({ role, content }) => ({ role, content })),
          visitorId: getVisitorId(),
        }),
      });
      const data = await res.json();
      setMessages((m) => [
        ...m,
        { role: "assistant", content: data.reply ?? "Please message the clinic on WhatsApp.", handoff: !!data.handoff },
      ]);
    } catch {
      setMessages((m) => [
        ...m,
        { role: "assistant", content: "Connection problem. Please message the clinic on WhatsApp.", handoff: true },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      {open && (
        <div
          role="dialog"
          aria-label="Clinic chat assistant"
          className="fixed bottom-40 right-4 z-50 flex h-[min(560px,calc(100dvh-180px))] w-[min(380px,calc(100vw-32px))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-1 bg-primary px-3 py-3 text-primary-foreground">
            <div>
              <p className="flex items-center gap-1.5 text-[15px] font-semibold leading-tight">
                <BotIcon className="h-5 w-5 shrink-0" />
                SK Orthopaedics Assistant
              </p>
              <p className="text-xs opacity-80">Clinic info · English & اردو</p>
            </div>
            <div className="flex items-center gap-1">
              <a
                href={WA_LINK}
                target="_blank"
                rel="noopener noreferrer"
                className="whitespace-nowrap rounded-full px-2.5 py-1.5 text-xs font-semibold ring-1 ring-white/60 hover:bg-white/10"
              >
                Talk to staff
              </a>
              <button
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="grid h-9 w-9 place-items-center rounded-full text-xl hover:bg-white/10"
              >
                ×
              </button>
            </div>
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-3 py-4" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex items-end justify-start gap-2"}>
                {m.role === "assistant" && <BotAvatar />}
                <div
                  dir="auto"
                  className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200"
                  }`}
                >
                  {m.content}
                  {showWhatsApp(m) && (
                    <a
                      href={WA_LINK}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 block rounded-lg bg-[#1f8f4e] px-3 py-2 text-center text-sm font-semibold text-white"
                    >
                      Message on WhatsApp
                    </a>
                  )}
                </div>
              </div>
            ))}

            {messages.length === 1 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    dir="auto"
                    className="rounded-full bg-white px-3 py-1.5 text-xs text-primary ring-1 ring-primary/30 hover:bg-primary/5"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {loading && (
              <div className="flex items-end justify-start gap-2">
                <BotAvatar />
                <div className="rounded-2xl rounded-bl-md bg-white px-4 py-3 text-sm text-slate-500 ring-1 ring-slate-200">
                  Typing…
                </div>
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
            className="border-t border-slate-200 bg-white p-3"
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send(input);
                  }
                }}
                rows={1}
                maxLength={500}
                dir="auto"
                placeholder="Ask a question…"
                aria-label="Type your question"
                className="max-h-28 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || loading}
                className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
              >
                Send
              </button>
            </div>
            <p className="mt-2 text-center text-[11px] leading-snug text-slate-500">
              AI assistant for clinic information only, not medical advice. Please don't share personal medical
              details. Emergency? Call 1122.
            </p>
          </form>
        </div>
      )}

      {/* Floating button: centred directly above the WhatsApp bubble (Footer.tsx: bottom-6 right-6, 60px) */}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? "Close chat assistant" : "Open chat assistant"}
        aria-expanded={open}
        className="fixed bottom-24 right-[26px] z-50 grid h-14 w-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg hover:bg-primary/90"
      >
        {open ? (
          <span className="text-2xl">×</span>
        ) : (
          <BotIcon className="h-8 w-8" />
        )}
      </button>
    </>
  );
};

export default ChatWidget;
