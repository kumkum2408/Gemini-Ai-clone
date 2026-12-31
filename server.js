import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer as createHttpServer } from "node:http";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { createApiHandler } from "./server/api.js";
import { validateServerConfiguration } from "./server/config.js";
import { applySecurityHeaders } from "./server/security.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const DIST = resolve(ROOT, "dist");
const isProduction = process.argv.includes("--production");
let serverConfiguration;
try {
  serverConfiguration = validateServerConfiguration(process.env);
} catch (error) {
  console.error(`Startup blocked: ${error.message}`);
  process.exit(1);
}

const apiHandler = createApiHandler({
  trustedOrigins: serverConfiguration.corsAllowedOrigins,
  production: isProduction,
});

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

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
  applySecurityHeaders(response, { production: isProduction });
  try {
    const pathname = new URL(request.url, "http://localhost").pathname;
    if (pathname === "/api/generate") {
      await apiHandler(request, response);
      return;
    }
    if (pathname.startsWith("/api/")) {
      response.writeHead(404, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      response.end(JSON.stringify({
        error: { code: "NOT_FOUND", message: "API route not found." },
      }));
      return;
    }

    if (vite) {
      vite.middlewares(request, response, (error) => {
        if (error) {
          console.error("Vite middleware failed", { name: error.name });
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
    console.error("Server request failed", { name: error?.name || "Error" });
    if (!response.headersSent) response.writeHead(500).end("Internal server error.");
  }
});

const port = Number(process.env.PORT) || (isProduction ? 3000 : 5173);
const host = process.env.HOST || (isProduction ? "0.0.0.0" : "127.0.0.1");

server.requestTimeout = 15_000;
server.headersTimeout = 20_000;
server.keepAliveTimeout = 5_000;
server.timeout = 120_000;
server.maxRequestsPerSocket = 100;

server.listen(port, host, () => {
  console.log(`Gemini chatbot listening on http://${host}:${port}`);
});

server.on("close", () => {
  void vite?.close();
});
