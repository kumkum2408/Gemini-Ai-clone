import {
  GeminiServerError,
  streamGeminiContent,
  toPublicError,
} from "./gemini.js";
import { applyCors, applySecurityHeaders, RequestLimiter } from "./security.js";

export const MAX_REQUEST_BODY_BYTES = 15 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_PROMPT_LENGTH = 20_000;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/heic",
  "image/heif",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function writeJson(response, status, body, headers = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request, maxBodyBytes) {
  const contentLength = Number(request.headers["content-length"]);
  if (Number.isFinite(contentLength) && contentLength > maxBodyBytes) {
    request.resume();
    throw new GeminiServerError("The request is too large.", {
      status: 413,
      code: "REQUEST_TOO_LARGE",
    });
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBodyBytes) {
      throw new GeminiServerError("The request is too large.", {
        status: 413,
        code: "REQUEST_TOO_LARGE",
      });
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new GeminiServerError("The request body must be valid JSON.", {
      status: 400,
      code: "INVALID_REQUEST",
    });
  }
}

export function validateImage(image) {
  if (
    !image ||
    typeof image !== "object" ||
    Array.isArray(image) ||
    typeof image.mimeType !== "string" ||
    typeof image.data !== "string"
  ) {
    throw new GeminiServerError("The selected image is not valid.", {
      status: 400,
      code: "INVALID_IMAGE",
    });
  }

  const mimeType = image.mimeType.toLowerCase();
  const base64 = image.data;
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  const decodedSize = (base64.length / 4) * 3 - padding;

  if (
    decodedSize > MAX_IMAGE_BYTES ||
    base64.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4
  ) {
    throw new GeminiServerError("The selected image is too large.", {
      status: 413,
      code: "IMAGE_TOO_LARGE",
    });
  }

  let validBase64 = base64.length > 0 && base64.length % 4 === 0;
  const dataLength = base64.length - padding;
  if (
    (padding === 1 && dataLength % 4 !== 3) ||
    (padding === 2 && dataLength % 4 !== 2)
  ) {
    validBase64 = false;
  }
  for (let index = 0; validBase64 && index < dataLength; index += 1) {
    const character = base64.charCodeAt(index);
    const alphanumeric =
      (character >= 65 && character <= 90) ||
      (character >= 97 && character <= 122) ||
      (character >= 48 && character <= 57);
    if (!alphanumeric && character !== 43 && character !== 47) {
      validBase64 = false;
    }
  }
  for (let index = dataLength; validBase64 && index < base64.length; index += 1) {
    if (base64.charCodeAt(index) !== 61) validBase64 = false;
  }

  if (
    !ALLOWED_IMAGE_TYPES.has(mimeType) ||
    !validBase64 ||
    decodedSize <= 0
  ) {
    throw new GeminiServerError("The selected image is not valid.", {
      status: 400,
      code: "INVALID_IMAGE",
    });
  }

  const bytes = Buffer.from(base64, "base64");
  const isPng = bytes.subarray(0, 8).equals(
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  );
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp =
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP";
  const brand = bytes.toString("ascii", 8, 12);
  const isHeif =
    bytes.toString("ascii", 4, 8) === "ftyp" &&
    ["heic", "heix", "hevc", "hevx", "mif1", "msf1"].includes(brand);
  const matchesMimeType =
    (mimeType === "image/png" && isPng) ||
    (mimeType === "image/jpeg" && isJpeg) ||
    (mimeType === "image/webp" && isWebp) ||
    ((mimeType === "image/heic" || mimeType === "image/heif") && isHeif);

  if (!matchesMimeType) {
    throw new GeminiServerError("The selected image is not valid.", {
      status: 400,
      code: "INVALID_IMAGE",
    });
  }

  return { mimeType, data: base64 };
}

function validateRequestBody(body) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.keys(body).some((key) => key !== "prompt" && key !== "image")
  ) {
    throw new GeminiServerError("The request body must contain a prompt or image.", {
      status: 400,
      code: "INVALID_REQUEST",
    });
  }

  if (body.prompt !== undefined && typeof body.prompt !== "string") {
    throw new GeminiServerError("The message must be text.", {
      status: 400,
      code: "INVALID_PROMPT",
    });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (prompt.length > MAX_PROMPT_LENGTH) {
    throw new GeminiServerError("The message is too long. Please shorten it and try again.", {
      status: 413,
      code: "PROMPT_TOO_LARGE",
    });
  }
  const containsUnsupportedControl = [...prompt].some((character) => {
    const codePoint = character.charCodeAt(0);
    return (
      codePoint <= 0x08 ||
      codePoint === 0x0b ||
      codePoint === 0x0c ||
      (codePoint >= 0x0e && codePoint <= 0x1f)
    );
  });
  if (containsUnsupportedControl) {
    throw new GeminiServerError("The message contains unsupported characters.", {
      status: 400,
      code: "INVALID_PROMPT",
    });
  }

  let image = null;
  if (body.image !== undefined && body.image !== null) {
    image = validateImage(body.image);
  }
  if (!prompt && !image) {
    throw new GeminiServerError("Enter a message or attach an image.", {
      status: 400,
      code: "EMPTY_REQUEST",
    });
  }

  return { prompt, image };
}

async function writeFrame(response, frame) {
  const canContinue = response.write(`${JSON.stringify(frame)}\n`);
  if (!canContinue) {
    await new Promise((resolveDrain, rejectDrain) => {
      response.once("drain", resolveDrain);
      response.once("close", () =>
        rejectDrain(new Error("Client disconnected.")),
      );
    });
  }
}

function getClientKey(request) {
  return request.socket.remoteAddress || "unknown";
}

export function createApiHandler({
  streamContent = streamGeminiContent,
  trustedOrigins = [],
  limiter = new RequestLimiter(),
  maxBodyBytes = MAX_REQUEST_BODY_BYTES,
  production = false,
  logger = console.error,
} = {}) {
  return async function handleGenerate(request, response) {
    applySecurityHeaders(response, { production });
    if (!applyCors(request, response, trustedOrigins)) {
      writeJson(response, 403, {
        error: {
          code: "ORIGIN_NOT_ALLOWED",
          message: "This origin is not allowed to access the chatbot API.",
        },
      });
      return;
    }

    if (request.method === "OPTIONS") {
      const requestedMethod = request.headers["access-control-request-method"];
      if (requestedMethod && requestedMethod.toUpperCase() !== "POST") {
        writeJson(response, 405, {
          error: {
            code: "METHOD_NOT_ALLOWED",
            message: "Use POST for Gemini requests.",
          },
        });
        return;
      }
      response.writeHead(204, { "Cache-Control": "no-store" });
      response.end();
      return;
    }

    if (request.method !== "POST") {
      response.setHeader("Allow", "POST, OPTIONS");
      writeJson(response, 405, {
        error: {
          code: "METHOD_NOT_ALLOWED",
          message: "Use POST for Gemini requests.",
        },
      });
      return;
    }

    const reservation = limiter.acquire(getClientKey(request));
    if (!reservation.allowed) {
      writeJson(
        response,
        429,
        {
          error: {
            code:
              reservation.reason === "concurrency"
                ? "TOO_MANY_CONCURRENT_REQUESTS"
                : "RATE_LIMITED",
            message: "Too many requests. Please wait a moment and try again.",
          },
        },
        { "Retry-After": String(reservation.retryAfterSeconds) },
      );
      return;
    }

    try {
      const contentType = request.headers["content-type"]
        ?.split(";", 1)[0]
        .trim()
        .toLowerCase();
      if (contentType !== "application/json") {
        writeJson(response, 415, {
          error: {
            code: "UNSUPPORTED_MEDIA_TYPE",
            message: "Send the request as JSON.",
          },
        });
        return;
      }

      let requestBody;
      try {
        requestBody = await readJsonBody(request, maxBodyBytes);
      } catch (error) {
        writeJson(response, error.status || 400, {
          error: {
            code: error.code || "INVALID_REQUEST",
            message: error.message,
          },
        });
        return;
      }

      let payload;
      try {
        payload = validateRequestBody(requestBody);
      } catch (error) {
        writeJson(response, error.status || 400, {
          error: {
            code: error.code || "INVALID_REQUEST",
            message: error.message,
          },
        });
        return;
      }

      const requestController = new AbortController();
      request.once("aborted", () => requestController.abort());
      response.once("close", () => {
        if (!response.writableEnded) requestController.abort();
      });

      let headersSent = false;
      const startStream = () => {
        if (headersSent) return;
        response.writeHead(200, {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          "X-Accel-Buffering": "no",
        });
        headersSent = true;
      };

      try {
        await streamContent({
          ...payload,
          signal: requestController.signal,
          onText: async (text) => {
            startStream();
            await writeFrame(response, { type: "text", text });
          },
        });

        startStream();
        await writeFrame(response, { type: "done" });
        response.end();
      } catch (error) {
        if (response.destroyed) return;

        const publicError = toPublicError(error);
        logger("Gemini request failed", {
          status: publicError.status,
          code: publicError.code,
        });

        if (!headersSent) {
          writeJson(response, publicError.status, {
            error: publicError,
          });
          return;
        }

        await writeFrame(response, { type: "error", ...publicError });
        response.end();
      }
    } finally {
      reservation.release();
    }
  };
}
