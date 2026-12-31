import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  createApiHandler,
  MAX_IMAGE_BYTES,
  validateImage,
} from "../server/api.js";
import { parseCorsAllowedOrigins } from "../server/config.js";
import { RequestLimiter } from "../server/security.js";
import { parseStoredChats, parseStoredCurrentChat } from "../src/chatStorage.js";

const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jk8sAAAAASUVORK5CYII=";

async function withApiServer(options, run) {
  const server = createServer(createApiHandler(options));
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

function jsonRequest(body, extra = {}) {
  const { headers = {}, ...options } = extra;
  return {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
    ...options,
  };
}

test("serves a streamed response with defensive HTTP headers", async () => {
  await withApiServer(
    {
      streamContent: async ({ onText }) => onText("Safe response"),
      logger: () => {},
    },
    async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "hello" }),
      );
      const frames = (await response.text())
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line));

      assert.equal(response.status, 200);
      assert.deepEqual(frames, [
        { type: "text", text: "Safe response" },
        { type: "done" },
      ]);
      assert.equal(response.headers.get("x-content-type-options"), "nosniff");
      assert.equal(response.headers.get("x-frame-options"), "DENY");
      assert.equal(
        response.headers.get("content-security-policy")?.includes(
          "frame-ancestors 'none'",
        ),
        true,
      );
    },
  );
});

test("handles multiple sequential text requests without retaining prior prompts", async () => {
  const receivedPrompts = [];
  await withApiServer(
    {
      streamContent: async ({ prompt, onText }) => {
        receivedPrompts.push(prompt);
        await onText(`Response to ${prompt}`);
      },
      logger: () => {},
    },
    async (baseUrl) => {
      for (const prompt of ["first message", "second message"]) {
        const response = await fetch(
          `${baseUrl}/api/generate`,
          jsonRequest({ prompt }),
        );
        assert.equal(response.status, 200);
        const frames = (await response.text())
          .trim()
          .split("\n")
          .map((line) => JSON.parse(line));
        assert.equal(frames[0].text, `Response to ${prompt}`);
      }
      assert.deepEqual(receivedPrompts, ["first message", "second message"]);
    },
  );
});

test("rejects empty, malformed, wrong-content-type and invalid image requests", async () => {
  let calls = 0;
  await withApiServer(
    {
      streamContent: async () => {
        calls += 1;
      },
      logger: () => {},
    },
    async (baseUrl) => {
      const empty = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "  " }),
      );
      assert.equal(empty.status, 400);
      assert.equal((await empty.json()).error.code, "EMPTY_REQUEST");

      const malformed = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest("{not-json"),
      );
      assert.equal(malformed.status, 400);

      const wrongType = await fetch(`${baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: "hello",
      });
      assert.equal(wrongType.status, 415);

      for (const image of [
        { mimeType: "image/svg+xml", data: "PHN2Zz4=" },
        { mimeType: "image/png", data: "bm90IGFuIGltYWdl" },
      ]) {
        const invalid = await fetch(
          `${baseUrl}/api/generate`,
          jsonRequest({ prompt: "", image }),
        );
        assert.equal(invalid.status, 400);
        assert.equal((await invalid.json()).error.code, "INVALID_IMAGE");
      }

      assert.equal(calls, 0);
    },
  );
});

test("rejects oversized bodies before invoking Gemini", async () => {
  let calls = 0;
  await withApiServer(
    {
      maxBodyBytes: 32,
      streamContent: async () => {
        calls += 1;
      },
      logger: () => {},
    },
    async (baseUrl) => {
      const body = JSON.stringify({ prompt: "x".repeat(100) });
      const response = await fetch(`${baseUrl}/api/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(Buffer.byteLength(body)),
        },
        body,
      });
      assert.equal(response.status, 413);
      assert.equal((await response.json()).error.code, "REQUEST_TOO_LARGE");
      assert.equal(calls, 0);
    },
  );
});

test("rejects images above the decoded size limit", () => {
  const base64Bytes = Math.ceil((MAX_IMAGE_BYTES + 1) / 3) * 4;
  assert.throws(
    () =>
      validateImage({
        mimeType: "image/png",
        data: "A".repeat(base64Bytes),
      }),
    (error) => error.status === 413 && error.code === "IMAGE_TOO_LARGE",
  );
});

test("accepts a validated image prompt and forwards it to Gemini", async () => {
  let received;
  await withApiServer(
    {
      streamContent: async (payload) => {
        received = payload;
        await payload.onText("Image received");
      },
      logger: () => {},
    },
    async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({
          prompt: "",
          image: { mimeType: "image/png", data: PNG_BASE64 },
        }),
      );
      assert.equal(response.status, 200);
      assert.equal(received.image.mimeType, "image/png");
      assert.equal(received.image.data, PNG_BASE64);
      assert.deepEqual(
        (await response.text())
          .trim()
          .split("\n")
          .map((frame) => JSON.parse(frame).type),
        ["text", "done"],
      );
    },
  );
});

test("validates trusted CORS origins and rejects untrusted browser origins", async () => {
  assert.deepEqual(
    parseCorsAllowedOrigins("https://chat.example, http://localhost:5173/"),
    ["https://chat.example", "http://localhost:5173"],
  );
  assert.throws(() => parseCorsAllowedOrigins("https://chat.example/path"));

  await withApiServer(
    {
      trustedOrigins: ["https://chat.example"],
      streamContent: async () => {},
      logger: () => {},
    },
    async (baseUrl) => {
      const sameOrigin = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "same origin" }, { headers: { Origin: baseUrl } }),
      );
      assert.equal(sameOrigin.status, 200);

      const preflight = await fetch(`${baseUrl}/api/generate`, {
        method: "OPTIONS",
        headers: {
          Origin: "https://chat.example",
          "Access-Control-Request-Method": "POST",
        },
      });
      assert.equal(preflight.status, 204);
      assert.equal(
        preflight.headers.get("access-control-allow-origin"),
        "https://chat.example",
      );

      const allowed = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest(
          { prompt: "trusted origin" },
          { headers: { Origin: "https://chat.example" } },
        ),
      );
      assert.equal(allowed.status, 200);
      assert.equal(
        allowed.headers.get("access-control-allow-origin"),
        "https://chat.example",
      );

      const denied = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest(
          { prompt: "hello" },
          { headers: { Origin: "https://untrusted.example" } },
        ),
      );
      assert.equal(denied.status, 403);
      assert.equal(
        denied.headers.get("access-control-allow-origin"),
        null,
      );
    },
  );
});

test("rate-limits clients and includes a retry delay", async () => {
  let calls = 0;
  await withApiServer(
    {
      limiter: new RequestLimiter({ limit: 1, windowMs: 60_000 }),
      streamContent: async () => {
        calls += 1;
      },
      logger: () => {},
    },
    async (baseUrl) => {
      const first = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "first" }),
      );
      const second = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "second" }),
      );
      assert.equal(first.status, 200);
      assert.equal(second.status, 429);
      assert.ok(Number(second.headers.get("retry-after")) >= 1);
      assert.equal(calls, 1);
    },
  );
});

test("limits simultaneous work for one client and releases the slot", async () => {
  let markStarted;
  let releaseWork;
  const started = new Promise((resolve) => {
    markStarted = resolve;
  });
  const waitForRelease = new Promise((resolve) => {
    releaseWork = resolve;
  });

  await withApiServer(
    {
      limiter: new RequestLimiter({
        limit: 10,
        maxConcurrentPerClient: 1,
      }),
      streamContent: async ({ onText }) => {
        markStarted();
        await waitForRelease;
        await onText("finished");
      },
      logger: () => {},
    },
    async (baseUrl) => {
      const firstRequest = fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "first" }),
      );
      await started;
      const second = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "second" }),
      );
      assert.equal(second.status, 429);

      releaseWork();
      const first = await firstRequest;
      assert.equal(first.status, 200);
      await first.text();
      const next = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "after release" }),
      );
      assert.equal(next.status, 200);
    },
  );
});

test("does not expose upstream error details in responses or logs", async () => {
  const logEntries = [];
  await withApiServer(
    {
      streamContent: async () => {
        throw Object.assign(
          new Error("internal detail with a private prompt and credential"),
          { status: 503, code: "PRIVATE DETAIL" },
        );
      },
      logger: (...entry) => logEntries.push(entry),
    },
    async (baseUrl) => {
      const response = await fetch(
        `${baseUrl}/api/generate`,
        jsonRequest({ prompt: "private user content" }),
      );
      const body = await response.text();
      const logs = JSON.stringify(logEntries);
      assert.equal(response.status, 503);
      assert.doesNotMatch(body, /internal detail|private prompt|credential/i);
      assert.doesNotMatch(logs, /private user content|credential|private prompt/i);
    },
  );
});

test("ignores malformed local chat data without losing valid saved history", () => {
  assert.deepEqual(parseStoredChats("{broken"), []);
  assert.deepEqual(parseStoredCurrentChat("not-json"), []);
  assert.deepEqual(parseStoredChats(JSON.stringify([{ id: 1 }])), []);

  const chats = parseStoredChats(
    JSON.stringify([
      {
        id: 4,
        title: "Saved",
        messages: [
          { id: "u1", role: "user", Text: "Question" },
          { id: "a1", role: "ai", Text: "Interrupted", loading: true },
        ],
      },
      { id: "invalid", messages: "not a list" },
    ]),
  );
  assert.equal(chats.length, 1);
  assert.equal(chats[0].messages[1].loading, false);
  assert.equal(chats[0].messages[1].error, true);
});

test("server startup rejects a missing server-side key without echoing key values", () => {
  const serverPath = fileURLToPath(new URL("../server.js", import.meta.url));
  const result = spawnSync(process.execPath, [serverPath], {
    encoding: "utf8",
    timeout: 10_000,
    env: {
      ...process.env,
      GEMINI_API_KEY: "",
      VITE_GEMINI_API_KEY: "legacy-test-value",
    },
  });
  const output = `${result.stdout || ""}${result.stderr || ""}`;

  assert.equal(result.status, 1);
  assert.match(output, /Startup blocked: GEMINI_API_KEY is missing or invalid/);
  assert.doesNotMatch(output, /legacy-test-value/);
});
