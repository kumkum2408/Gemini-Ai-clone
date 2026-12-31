import { useEffect, useRef, useState } from "react";
import { getData } from "../../config/gemini";
import Top from "./Top";
import ChatArea from "./ChatArea";
import Bottom from "./Bottom";

let messageIdSequence = 0;

const createMessageId = () => {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  messageIdSequence += 1;
  return `${Date.now()}-${messageIdSequence}`;
};

const Chat = ({
  currentChat,
  setCurrentChat,
  onOpenSidebar,
  theme,
  onToggleTheme,
}) => {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [image, setImage] = useState(null);
  const requestInFlight = useRef(false);
  const retryImages = useRef(new Map());

  useEffect(() => {
    const preview = image?.preview;
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [image]);

  const handleSend = async (promptOverride, retryOptions = null) => {
    const prompt =
      typeof promptOverride === "string" ? promptOverride.trim() : input.trim();
    const selectedFile = retryOptions
      ? retryOptions.imageFile
      : image?.file ?? null;
    if (requestInFlight.current || (!prompt && !selectedFile)) return;

    requestInFlight.current = true;
    const assistantId = retryOptions?.assistantId ?? createMessageId();
    const userMessageId = createMessageId();
    let streamedText = "";

    if (retryOptions) {
      setCurrentChat((previous) =>
        previous.map((message) =>
          message.id === assistantId
            ? { ...message, Text: "", loading: true, error: false }
            : message,
        ),
      );
    } else {
      setCurrentChat((previous) => [
        ...previous,
        {
          id: userMessageId,
          role: "user",
          Text: prompt,
          image: image?.preview ?? null,
        },
        {
          id: assistantId,
          role: "ai",
          Text: "",
          loading: true,
          retryPrompt: prompt,
        },
      ]);
      setInput("");
    }

    setLoading(true);

    try {
      const result = await getData(prompt, selectedFile, {
        onChunk: (chunk) => {
          streamedText += chunk;
          setCurrentChat((previous) =>
            previous.map((message) =>
              message.id === assistantId
                ? { ...message, Text: streamedText, loading: true }
                : message,
            ),
          );
        },
      });

      retryImages.current.delete(assistantId);
      setCurrentChat((previous) =>
        previous.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                Text: result,
                loading: false,
                error: false,
                retryPrompt: undefined,
              }
            : message,
        ),
      );
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Gemini could not complete this request. Please try again.";

      if (selectedFile) retryImages.current.set(assistantId, selectedFile);
      setCurrentChat((previous) =>
        previous.map((chatMessage) =>
          chatMessage.id === assistantId
            ? {
                ...chatMessage,
                Text: streamedText
                  ? `${streamedText}\n\n${errorMessage}`
                  : errorMessage,
                loading: false,
                error: true,
                retryPrompt: prompt,
              }
            : chatMessage,
        ),
      );
    } finally {
      requestInFlight.current = false;
      setLoading(false);
      if (!retryOptions) setImage(null);
    }
  };

  const handleRetry = (message) =>
    handleSend(message.retryPrompt ?? "", {
      assistantId: message.id,
      imageFile: retryImages.current.get(message.id) ?? null,
    });

  const canRetry = (message) =>
    Boolean(message.retryPrompt?.trim() || retryImages.current.has(message.id));

  const handleImage = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setImage({
      file,
      preview: URL.createObjectURL(file),
    });
    event.target.value = "";
  };

  const startListening = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      alert("Speech Recognition is not supported in this browser");
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.start();

    recognition.onresult = (event) => {
      let transcript = "";
      for (
        let index = event.resultIndex;
        index < event.results.length;
        index += 1
      ) {
        transcript += event.results[index][0].transcript;
      }
      setInput(transcript);
    };

    recognition.onerror = (event) => {
      console.error("Speech recognition failed:", event.error);
    };
  };

  const activeTitle =
    currentChat.find((message) => message.role === "user")?.Text ||
    "New conversation";

  return (
    <section className="chat-panel" aria-label="Gemini chat">
      <Top
        title={activeTitle}
        onOpenSidebar={onOpenSidebar}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />
      <ChatArea
        message={currentChat}
        onSuggestion={setInput}
        onRetry={handleRetry}
        canRetry={canRetry}
      />
      <Bottom
        handleImage={handleImage}
        startListening={startListening}
        input={input}
        handleSend={() => handleSend()}
        setInput={setInput}
        image={image}
        setImage={setImage}
        loading={loading}
      />
    </section>
  );
};

export default Chat;
