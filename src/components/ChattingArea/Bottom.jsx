import { useEffect, useRef } from "react";
import { ImagePlus, Mic, Send, X } from "lucide-react";

const Bottom = ({
  input,
  handleSend,
  setInput,
  startListening,
  handleImage,
  image,
  setImage,
  loading,
}) => {
  const fileRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = "auto";
    textarea.style.height = `${Math.min(textarea.scrollHeight, 190)}px`;
  }, [input]);

  const handleKeyDown = (event) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="composer-area">
      {image && (
        <div className="image-preview-wrap">
          <img
            alt="Selected image preview"
            className="image-preview"
            src={image.preview}
          />
          <button
            aria-label="Remove attached image"
            className="image-remove-button"
            disabled={loading}
            onClick={() => setImage(null)}
            type="button"
          >
            <X size={13} />
          </button>
        </div>
      )}
      <form
        className="composer"
        onSubmit={(event) => {
          event.preventDefault();
          handleSend();
        }}
      >
        <textarea
          aria-label="Message Gemini"
          autoComplete="off"
          disabled={loading}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask anything..."
          ref={textareaRef}
          rows={1}
          value={input}
        />
        <div className="composer-actions">
          <input
            accept="image/*"
            aria-label="Choose an image"
            className="visually-hidden"
            disabled={loading}
            onChange={handleImage}
            ref={fileRef}
            tabIndex={-1}
            type="file"
          />
          <button
            aria-label="Attach image"
            className="icon-button"
            disabled={loading}
            onClick={() => fileRef.current?.click()}
            title="Attach image"
            type="button"
          >
            <ImagePlus size={18} />
          </button>
          <button
            aria-label="Use voice input"
            className="icon-button"
            disabled={loading}
            onClick={startListening}
            title="Use voice input"
            type="button"
          >
            <Mic size={17} />
          </button>
          <button
            aria-label="Send message"
            className="icon-button send-button"
            disabled={loading || (!input.trim() && !image)}
            title="Send message"
            type="submit"
          >
            <Send size={17} />
          </button>
        </div>
      </form>
      <p className="composer-hint">
        Press Enter to send · Shift + Enter for a new line · Gemini can make
        mistakes, so check important details.
      </p>
    </div>
  );
};

export default Bottom;
