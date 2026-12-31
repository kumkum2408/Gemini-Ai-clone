import {
  GeminiServerError,
  streamGeminiContent,
  toPublicError,
} from "./gemini.js";

const BODY_LIMIT = 15 * 1024 * 1024;

function invalidJsonError() {
  return new GeminiServerError("The request body must be valid JSON.", {
    status: 400,
    code: "INVALID_REQUEST",
  });
}

function requestTooLargeError() {
  return new GeminiServerError(
    "The request is too large. Please use a smaller image.",
    {
      status: 413,
      code: "REQUEST_TOO_LARGE",
    },
  );
}

async function readJsonBody(request) {
  let parsedBody;
  try {
    parsedBody = request.body;
  } catch {
    throw invalidJsonError();
  }

  if (parsedBody !== undefined) {
    const serializedBody =
      typeof parsedBody === "string" || Buffer.isBuffer(parsedBody)
        ? parsedBody
        : JSON.stringify(parsedBody);
    if (Buffer.byteLength(serializedBody ?? "") > BODY_LIMIT) {
      throw requestTooLargeError();
    }

    if (typeof parsedBody === "string" || Buffer.isBuffer(parsedBody)) {
      try {
        return JSON.parse(parsedBody.toString());
      } catch {
        throw invalidJsonError();
      }
    }
    return parsedBody;
  }

  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw requestTooLargeError();
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw invalidJsonError();
  }
}

export function writeJson(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(body));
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

export async function handleGenerate(
  request,
  response,
  generate = streamGeminiContent,
) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    writeJson(response, 405, {
      error: {
        code: "METHOD_NOT_ALLOWED",
        message: "Use POST for Gemini requests.",
      },
    });
    return;
  }

  let body;
  try {
    body = await readJsonBody(request);
  } catch (error) {
    writeJson(response, error.status || 400, {
      error: { code: error.code || "INVALID_REQUEST", message: error.message },
    });
    return;
  }

  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const image = body?.image;
  if (!prompt && !image) {
    writeJson(response, 400, {
      error: {
        code: "EMPTY_REQUEST",
        message: "Enter a message or attach an image.",
      },
    });
    return;
  }
  if (
    image &&
    (typeof image.data !== "string" ||
      !/^image\/[a-z0-9.+-]+$/i.test(image.mimeType || "") ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(image.data))
  ) {
    writeJson(response, 400, {
      error: { code: "INVALID_IMAGE", message: "The selected image is not valid." },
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
      "X-Content-Type-Options": "nosniff",
    });
    headersSent = true;
  };

  try {
    await generate({
      prompt,
      image: image ? { mimeType: image.mimeType, data: image.data } : null,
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
    console.error(
      `Gemini request failed (${publicError.code}): ${publicError.message}`,
    );

    if (!headersSent) {
      writeJson(response, publicError.status, {
        error: publicError,
      });
      return;
    }

    await writeFrame(response, { type: "error", ...publicError });
    response.end();
  }
}
