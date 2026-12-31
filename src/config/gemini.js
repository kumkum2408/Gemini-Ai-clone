export const GEMINI_MODEL = "gemini-3.5-flash-lite";

const REQUEST_TIMEOUT_MS = 100_000;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export class GeminiRequestError extends Error {
  constructor(message, { status = 0, code = "REQUEST_FAILED" } = {}) {
    super(message);
    this.name = "GeminiRequestError";
    this.status = status;
    this.code = code;
  }
}

async function fileToBase64(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";

  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }

  return btoa(binary);
}

function readEvent(line, onChunk, state) {
  if (!line.trim()) return;

  let event;
  try {
    event = JSON.parse(line);
  } catch {
    throw new GeminiRequestError("The chatbot server returned an invalid response.");
  }

  if (event.type === "text" && typeof event.text === "string") {
    state.text += event.text;
    onChunk(event.text);
  } else if (event.type === "error") {
    throw new GeminiRequestError(event.message || "Gemini could not complete this request.", {
      status: event.status,
      code: event.code,
    });
  } else if (event.type === "done") {
    state.finished = true;
  }
}

export async function getData(
  prompt,
  image = null,
  { onChunk = () => {}, timeoutMs = REQUEST_TIMEOUT_MS } = {},
) {
  if (image && image.size > MAX_IMAGE_BYTES) {
    throw new GeminiRequestError("Please choose an image smaller than 10 MB.", {
      status: 413,
      code: "IMAGE_TOO_LARGE",
    });
  }

  let imageData = null;
  if (image) {
    try {
      imageData = {
        mimeType: image.type,
        data: await fileToBase64(image),
      };
    } catch {
      throw new GeminiRequestError("The selected image could not be read. Please choose it again.", {
        code: "IMAGE_READ_FAILED",
      });
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch("/api/generate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, image: imageData }),
      signal: controller.signal,
    });

    if (!response.ok) {
      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new GeminiRequestError("The chatbot server returned an invalid error response.", {
          status: response.status,
          code: "INVALID_ERROR_RESPONSE",
        });
      }

      throw new GeminiRequestError(
        payload?.error?.message || "Gemini could not complete this request.",
        {
          status: payload?.error?.status ?? response.status,
          code: payload?.error?.code,
        },
      );
    }

    if (!response.body) {
      throw new GeminiRequestError("The chatbot server did not provide a response stream.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const state = { text: "", finished: false };
    let buffer = "";

    try {
      while (!state.finished) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        let newlineIndex = buffer.indexOf("\n");
        while (newlineIndex !== -1 && !state.finished) {
          readEvent(buffer.slice(0, newlineIndex), onChunk, state);
          buffer = buffer.slice(newlineIndex + 1);
          newlineIndex = buffer.indexOf("\n");
        }
      }

      buffer += decoder.decode();
      if (buffer.trim() && !state.finished) readEvent(buffer, onChunk, state);
    } finally {
      reader.releaseLock();
    }

    if (!state.finished) {
      throw new GeminiRequestError("The response stream ended before Gemini finished.", {
        code: "STREAM_INTERRUPTED",
      });
    }
    if (!state.text.trim()) {
      throw new GeminiRequestError("Gemini returned an empty response. Please try again.", {
        code: "EMPTY_RESPONSE",
      });
    }

    return state.text;
  } catch (error) {
    if (error instanceof GeminiRequestError) throw error;
    if (timedOut || error?.name === "AbortError" || error?.name === "TimeoutError") {
      throw new GeminiRequestError("The request timed out. Please try again.", {
        code: "TIMEOUT",
      });
    }
    throw new GeminiRequestError(
      "Could not reach the chatbot server. Check your connection and try again.",
      { code: "NETWORK_ERROR" },
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
