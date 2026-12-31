import { useState } from "react";
import { Check, Copy } from "lucide-react";

const copyText = async (text) => {
  if (!navigator.clipboard?.writeText) {
    throw new Error("Clipboard access is unavailable.");
  }
  await navigator.clipboard.writeText(text);
};

const CopyButton = ({ text, className = "code-copy-button" }) => {
  const [status, setStatus] = useState("copy");

  const handleCopy = async () => {
    try {
      await copyText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
    window.setTimeout(() => setStatus("copy"), 1800);
  };

  return (
    <button
      aria-label={status === "copied" ? "Copied to clipboard" : "Copy response"}
      className={className}
      onClick={handleCopy}
      type="button"
    >
      {status === "copied" ? <Check size={13} /> : <Copy size={13} />}
      {status === "copied"
        ? "Copied"
        : status === "failed"
          ? "Copy failed"
          : "Copy"}
    </button>
  );
};

const isBlockStart = (line) =>
  /^```/.test(line) ||
  /^#{1,6}\s/.test(line) ||
  /^\s*>\s?/.test(line) ||
  /^\s*[-*+]\s+/.test(line) ||
  /^\s*\d+\.\s+/.test(line);

const parseInline = (text) => {
  const tokenPattern =
    /(\[[^\]]+\]\([^)]+\)|`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;
  const parts = text.split(tokenPattern);

  return parts.map((part, index) => {
    if (!part) return null;
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    if (
      (part.startsWith("**") && part.endsWith("**")) ||
      (part.startsWith("__") && part.endsWith("__"))
    ) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (
      (part.startsWith("*") && part.endsWith("*")) ||
      (part.startsWith("_") && part.endsWith("_"))
    ) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if (link) {
      try {
        const url = new URL(link[2]);
        if (url.protocol === "https:" || url.protocol === "http:") {
          return (
            <a href={url.href} key={index} rel="noreferrer" target="_blank">
              {link[1]}
            </a>
          );
        }
      } catch {
        return part;
      }
    }
    return part;
  });
};

const MarkdownContent = ({ text }) => {
  const lines = text.split("\n");
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(/^```([\w-]*)\s*$/);
    if (fence) {
      const code = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index])) {
        code.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(
        <CodeBlock code={code.join("\n")} language={fence[1]} key={blocks.length} />,
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const Heading = `h${heading[1].length}`;
      blocks.push(
        <Heading key={blocks.length}>{parseInline(heading[2])}</Heading>,
      );
      index += 1;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const quote = [];
      while (index < lines.length && /^\s*>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^\s*>\s?/, ""));
        index += 1;
      }
      blocks.push(
        <blockquote key={blocks.length}>
          {quote.map((entry, quoteIndex) => (
            <p key={quoteIndex}>{parseInline(entry)}</p>
          ))}
        </blockquote>,
      );
      continue;
    }

    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+\.\s+(.+)$/);
    if (unordered || ordered) {
      const isOrdered = Boolean(ordered);
      const List = isOrdered ? "ol" : "ul";
      const items = [];
      while (index < lines.length) {
        const item = lines[index].match(
          isOrdered ? /^\s*\d+\.\s+(.+)$/ : /^\s*[-*+]\s+(.+)$/,
        );
        if (!item) break;
        items.push(item[1]);
        index += 1;
      }
      blocks.push(
        <List key={blocks.length}>
          {items.map((item, itemIndex) => (
            <li key={itemIndex}>{parseInline(item)}</li>
          ))}
        </List>,
      );
      continue;
    }

    const paragraph = [line];
    index += 1;
    while (
      index < lines.length &&
      lines[index].trim() &&
      !isBlockStart(lines[index])
    ) {
      paragraph.push(lines[index]);
      index += 1;
    }
    blocks.push(
      <p key={blocks.length}>
        {paragraph.map((entry, paragraphIndex) => (
          <span key={paragraphIndex}>
            {paragraphIndex > 0 && <br />}
            {parseInline(entry)}
          </span>
        ))}
      </p>,
    );
  }

  return <div className="markdown-content">{blocks}</div>;
};

const CodeBlock = ({ code, language }) => (
  <div className="code-block">
    <div className="code-header">
      <span>{language || "Code"}</span>
      <CopyButton text={code} />
    </div>
    <pre>
      <code>{code}</code>
    </pre>
  </div>
);

const MessageContent = ({ text }) => (
  <div className="message-text">
    <MarkdownContent text={text} />
  </div>
);

export default MessageContent;
