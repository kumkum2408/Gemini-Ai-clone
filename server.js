import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { createContentSecurityPolicy, DEV_CSP_NONCE } from "./server/csp.js";
import {
  GeminiServerError,
  streamGeminiContent,
  toPublicError,
} from "./server/gemini.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const DIST = resolve(ROOT, "dist");
const BODY_LIMIT = 15 * 1024 * 1024;
const isProduction = process.argv.includes("--production");
if (!isProduction) {
  process.env.CHATBOT_DEV_CSP_NONCE = DEV_CSP_NONCE;
}

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > BODY_LIMIT) {
      throw new GeminiServerError(
        "The request is too large. Please use a smaller image.",
        {
          status: 413,
          code: "REQUEST_TOO_LARGE",
        },
      );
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

function writeJson(response, status, body) {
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

async function handleGenerate(request, response) {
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
    await streamGeminiContent({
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

async function serveStatic(request, response) {
  let requestedPath;
  try {
    requestedPath = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  } catch {
    response.writeHead(400).end("Invalid URL");
    return;
  }

  const filePath = resolve(DIST, `.${requestedPath}`);
  if (filePath !== DIST && !filePath.startsWith(`${DIST}${sep}`)) {
    response.writeHead(403).end("Forbidden");
    return;
  }

  let resolvedPath = filePath;
  try {
    const fileInfo = await stat(resolvedPath);
    if (fileInfo.isDirectory()) resolvedPath = resolve(resolvedPath, "index.html");
  } catch {
    resolvedPath = resolve(DIST, "index.html");
  }

  try {
    const fileInfo = await stat(resolvedPath);
    if (!fileInfo.isFile()) throw new Error("Not a file");
    response.writeHead(200, {
      "Content-Length": fileInfo.size,
      "Content-Type": contentTypes[extname(resolvedPath)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
    });
    createReadStream(resolvedPath).pipe(response);
  } catch {
    response.writeHead(404).end("Build output not found. Run npm run build first.");
  }
}

const vite = isProduction
  ? null
  : await createViteServer({
      configFile: resolve(ROOT, "vite.config.js"),
      server: { middlewareMode: true },
      appType: "spa",
    });

const server = createHttpServer(async (request, response) => {
  response.setHeader(
    "Content-Security-Policy",
    createContentSecurityPolicy({
      development: !isProduction,
      nonce: DEV_CSP_NONCE,
    }),
  );

  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/api/generate") {
      await handleGenerate(request, response);
      return;
    }
    if (pathname.startsWith("/api/")) {
      writeJson(response, 404, {
        error: { code: "NOT_FOUND", message: "API route not found." },
      });
      return;
    }

    if (vite) {
      vite.middlewares(request, response, (error) => {
        if (error) {
          console.error(error.message);
          if (!response.headersSent) response.writeHead(500).end("Development server error.");
        }
      });
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(405).end("Method not allowed");
      return;
    }
    await serveStatic(request, response);
  } catch (error) {
    console.error(`Server request failed: ${error.message}`);
    if (!response.headersSent) response.writeHead(500).end("Internal server error.");
  }
});

const port = Number(process.env.PORT) || (isProduction ? 3000 : 5173);
const host = process.env.HOST || (isProduction ? "0.0.0.0" : "127.0.0.1");

server.listen(port, host, () => {
  console.log(`Gemini chatbot listening on http://${host}:${port}`);
});

server.on("close", () => {
  void vite?.close();
});
