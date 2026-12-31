import { GoogleGenAI } from "@google/genai";
import { GEMINI_MODEL } from "../src/config/gemini.js";
import { getGeminiApiKey } from "./config.js";

const MAX_RETRIES = 2;
const UPSTREAM_TIMEOUT_MS = 30_000;

export class GeminiServerError extends Error {
  constructor(message, { status = 502, code = "UPSTREAM_ERROR" } = {}) {
    super(message);
    this.name = "GeminiServerError";
    this.status = status;
    this.code = code;
  }
}

function createClient() {
  try {
    return new GoogleGenAI({ apiKey: getGeminiApiKey() });
  } catch {
    throw new GeminiServerError("The server is missing its Gemini API key.", {
      status: 500,
      code: "SERVER_CONFIGURATION",
    });
  }
}

export function getIndiaDateTime(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  })
    .formatToParts(now)
    .reduce((result, part) => {
      if (part.type !== "literal") result[part.type] = part.value;
      return result;
    }, {});

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    year: parts.year,
    day: parts.weekday,
    time: `${parts.hour}:${parts.minute}:${parts.second} IST`,
  };
}

export function buildSystemInstruction(now = new Date()) {
  const current = getIndiaDateTime(now);
  return [
    "You are Gemini, a helpful and accurate AI assistant.",
    "For questions about the current date or time, use only the server-provided Asia/Kolkata values below.",
    "Do not guess or infer today's date, year, weekday, or time from training data.",
    "If asked for current date or time, answer directly using these values.",
    "Current date (Asia/Kolkata): " + current.date,
    "Current year: " + current.year,
    "Day of week: " + current.day,
    "Current time (Asia/Kolkata): " + current.time,
  ].join("\n");
}

function getStatus(error) {
  const rawStatus =
    error?.status ??
    error?.response?.status ??
    error?.error?.code ??
    error?.code;
  const numericStatus = Number.parseInt(String(rawStatus), 10);
  if (numericStatus >= 400 && numericStatus <= 599) return numericStatus;

  const message = `${rawStatus ?? ""} ${error?.message ?? ""}`.toUpperCase();
  if (/\bUNAUTHENTICATED\b/.test(message)) return 401;
  if (/\bPERMISSION_DENIED\b/.test(message)) return 403;
  if (/\bINVALID_ARGUMENT\b/.test(message)) return 400;
  if (/\bRESOURCE_EXHAUSTED\b/.test(message)) return 429;
  if (/\bUNAVAILABLE\b/.test(message)) return 503;

  return 502;
}

function getErrorDetails(error) {
  const details = error?.error?.details ?? error?.details ?? "";
  let serializedDetails;
  try {
    serializedDetails = JSON.stringify(details);
  } catch {
    serializedDetails = String(details);
  }
  return `${error?.message ?? ""} ${serializedDetails}`.toLowerCase();
}

function shouldRetry(error, status) {
  if (status === 503) return true;
  if (status !== 429) return false;

  const details = getErrorDetails(error);
  const longTermQuota =
    /\b(daily|per day|per month|monthly|billing|total quota|quota exhausted)\b/.test(details);
  const transientRateLimit =
    /rate.?limit|per.?minute|per.?second|too many requests|retry.?after|retry.?delay/.test(
      details,
    );

  return transientRateLimit && !longTermQuota;
}

function getRetryDelay(error, attempt) {
  const details = getErrorDetails(error);
  const retryAfter = details.match(/retry(?:\s+in|\s+after)\s+(\d+(?:\.\d+)?)\s*s/);
  if (retryAfter) return Math.min(Number(retryAfter[1]) * 1000, 5_000);

  const retryAfterHeader = error?.response?.headers?.get?.("retry-after");
  const retryAfterSeconds = Number(retryAfterHeader);
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return Math.min(retryAfterSeconds * 1000, 5_000);
  }

  return 500 * 2 ** attempt + Math.floor(Math.random() * 250);
}

export function toPublicError(error) {
  const parsedStatus = Number.parseInt(String(error?.status), 10);
  const status =
    parsedStatus >= 400 && parsedStatus <= 599 ? parsedStatus : getStatus(error);
  const providedCode =
    typeof error?.code === "string" &&
    /^[A-Z0-9_]{1,64}$/.test(error.code)
      ? error.code
      : null;
  const code = providedCode ?? `HTTP_${status}`;
  const messages = {
    400: "Gemini rejected the request. Check the message or image and try again.",
    401: "The Gemini API key is invalid or expired. Check the server configuration.",
    403: "Gemini access is forbidden. Check the API key restrictions and project permissions.",
    429: "Gemini is rate-limited or the project quota is exhausted. Wait a little and try again.",
    500: "The chatbot server is missing its Gemini API key configuration.",
    502: "Gemini could not be reached. Please try again.",
    503: "Gemini is temporarily busy. Please try again shortly.",
    504: "Gemini took too long to respond. Please try again.",
  };

  return {
    status,
    code,
    message: messages[status] || "The chatbot could not complete this request. Please try again.",
  };
}

export async function streamGeminiContent({
  prompt,
  image,
  onText,
  signal,
  client = createClient(),
  timeoutMs = UPSTREAM_TIMEOUT_MS,
  now = () => new Date(),
  wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
}) {
  const parts = [];
  if (image) parts.push({ inlineData: image });
  if (prompt) parts.push({ text: prompt });
  const contents = [{ role: "user", parts }];
  let hasEmittedText = false;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const requestSignal = signal
      ? AbortSignal.any([signal, timeoutSignal])
      : timeoutSignal;

    try {
      const stream = await client.models.generateContentStream({
        model: GEMINI_MODEL,
        contents,
        config: {
          systemInstruction: buildSystemInstruction(now()),
          abortSignal: requestSignal,
          httpOptions: {
            timeout: timeoutMs,
            retryOptions: { attempts: 1 },
          },
        },
      });

      for await (const chunk of stream) {
        const text = chunk.text || "";
        if (text) {
          hasEmittedText = true;
          await onText(text);
        }
      }
      return;
    } catch (error) {
      if (signal?.aborted) {
        throw new GeminiServerError("The request was cancelled.", {
          status: 499,
          code: "REQUEST_CANCELLED",
        });
      }
      if (timeoutSignal.aborted) {
        throw new GeminiServerError("Gemini took too long to respond.", {
          status: 504,
          code: "UPSTREAM_TIMEOUT",
        });
      }

      const status = getStatus(error);
      if (
        !hasEmittedText &&
        attempt < MAX_RETRIES &&
        shouldRetry(error, status)
      ) {
        await wait(getRetryDelay(error, attempt));
        continue;
      }

      if (status === 502 && error instanceof TypeError) {
        throw new GeminiServerError("Could not connect to Gemini.", {
          status: 502,
          code: "UPSTREAM_NETWORK_ERROR",
        });
      }

      throw new GeminiServerError(error?.message || "Gemini request failed.", {
        status,
        code: error?.code || `HTTP_${status}`,
      });
    }
  }
}
