import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpenText,
  Code2,
  Lightbulb,
  Sparkles,
  RotateCw,
  Copy,
} from "lucide-react";
import MessageContent from "./MessageContent";

const suggestions = [
  {
    title: "Explain a concept",
    detail: "Make a tricky idea easy to understand",
    prompt: "Explain a complex concept in a simple, intuitive way.",
    icon: Lightbulb,
  },
  {
    title: "Write something",
    detail: "Find the right words for your next draft",
    prompt: "Help me write a clear and engaging first draft about ",
    icon: BookOpenText,
  },
  {
    title: "Explore an idea",
    detail: "Think through a question or possibility",
    prompt: "Help me explore this idea and think through its possibilities: ",
    icon: Sparkles,
  },
  {
    title: "Build with code",
    detail: "Get a practical coding explanation",
    prompt: "Help me solve this coding problem: ",
    icon: Code2,
  },
];

const AssistantMark = () => (
  <span className="assistant-avatar" aria-hidden="true">
    <Sparkles size={15} />
  </span>
);

const ChatArea = ({ message, onSuggestion, onRetry, canRetry }) => {
  const endRef = useRef(null);

  useEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    endRef.current?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [message]);

  if (message.length === 0) {
    return (
      <main className="conversation-scroll">
        <section className="welcome-screen" aria-labelledby="welcome-title">
          <div className="welcome-eyebrow">
            <Sparkles size={13} />
            Your personal AI assistant
          </div>
          <h1 className="welcome-title" id="welcome-title">
            A fresh perspective,
            <br />
            <span>just a question away.</span>
          </h1>
          <p className="welcome-description">
            Explore an idea, get something done, or simply see where a good
            question takes you.
          </p>
          <div className="suggestion-grid">
            {suggestions.map(({ title, detail, prompt, icon: Icon }) => (
              <button
                className="suggestion-card"
                key={title}
                onClick={() => onSuggestion(prompt)}
                type="button"
              >
                <span className="suggestion-icon" aria-hidden="true">
                  <Icon size={15} />
                </span>
                <span className="suggestion-copy">
                  <strong>{title}</strong>
                  <span>{detail}</span>
                </span>
                <ArrowUpRight
                  aria-hidden="true"
                  className="suggestion-arrow"
                  size={14}
                />
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  return (
    <main
      aria-label="Conversation"
      className="conversation-scroll"
    >
      <div className="message-list">
        {message.map((msg, index) => (
          <article
            className={`message-row ${
              msg.role === "user" ? "is-user" : "is-assistant"
            }`}
            key={msg.id ?? index}
            role={msg.error ? "alert" : undefined}
          >
            {msg.role !== "user" && <AssistantMark />}
            <div className="message-content">
              {msg.role !== "user" && (
                <div className="message-header">
                  <span className="message-author">Gemini</span>
                  {msg.Text && !msg.loading && !msg.error && (
                    <CopyResponse text={msg.Text} />
                  )}
                </div>
              )}
              {msg.image && (
                <img
                  alt="Image attached to this message"
                  className="message-image"
                  src={msg.image}
                />
              )}
              {msg.Text &&
                (msg.role === "user" ? (
                  <div className="message-text">{msg.Text}</div>
                ) : msg.error ? (
                  <div className="message-text message-error">{msg.Text}</div>
                ) : (
                  <MessageContent text={msg.Text} />
                ))}
              {msg.loading && (
                <p className="thinking-indicator" aria-live="polite">
                  <span className="thinking-dots" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                  {msg.Text ? "Generating response" : "Thinking"}
                </p>
              )}
              {msg.error && canRetry(msg) && (
                <button
                  className="retry-button"
                  onClick={() => onRetry(msg)}
                  type="button"
                >
                  <RotateCw size={13} />
                  Try again
                </button>
              )}
            </div>
          </article>
        ))}
        <div ref={endRef} aria-hidden="true" />
      </div>
    </main>
  );
};

const CopyResponse = ({ text }) => {
  const [status, setStatus] = useState("copy");

  useEffect(() => {
    if (status === "copy") return undefined;
    const timeout = window.setTimeout(() => setStatus("copy"), 1600);
    return () => window.clearTimeout(timeout);
  }, [status]);

  return (
    <button
      aria-label={
        status === "copied"
          ? "Response copied"
          : status === "failed"
            ? "Copy failed"
            : "Copy response"
      }
      className="message-copy-button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setStatus("copied");
        } catch {
          setStatus("failed");
        }
      }}
      type="button"
    >
      {status === "copied" ? <Sparkles size={12} /> : <Copy size={12} />}
      {status === "copied"
        ? "Copied"
        : status === "failed"
          ? "Copy failed"
          : "Copy"}
    </button>
  );
};

export default ChatArea;
