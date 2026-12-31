import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { getData, GeminiRequestError } from "../src/config/gemini.js";
import {
  buildSystemInstruction,
  getIndiaDateTime,
  GeminiServerError,
  streamGeminiContent,
  toPublicError,
} from "../server/gemini.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

function createClient(steps, onRequest = () => {}) {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    models: {
      generateContentStream: async (request) => {
        calls += 1;
        onRequest(request);
        const step = steps.shift();
        if (step instanceof Error) throw step;
        return step;
      },
    },
  };
}

function makeStream(...chunks) {
  return (async function* stream() {
    for (const chunk of chunks) yield { text: chunk };
  })();
}

test("retries 503 before streaming and emits each response chunk once", async () => {
  const unavailable = Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });
  const client = createClient([unavailable, makeStream("Hello ", "again")]);
  const received = [];

  await streamGeminiContent({
    prompt: "Hi",
    onText: (text) => received.push(text),
    client,
    wait: async () => {},
  });

  assert.equal(client.calls, 2);
  assert.deepEqual(received, ["Hello ", "again"]);
});

test("retries transient 429 rate limits but not daily quota exhaustion", async () => {
  const rateLimit = Object.assign(
    new Error("Rate limit exceeded; retry after 1s"),
    { status: 429 },
  );
  const client = createClient([rateLimit, makeStream("Recovered")]);
  const received = [];

  await streamGeminiContent({
    prompt: "Hi",
    onText: (text) => received.push(text),
    client,
    wait: async () => {},
  });

  assert.equal(client.calls, 2);
  assert.deepEqual(received, ["Recovered"]);

  const quotaError = Object.assign(new Error("Daily quota exhausted"), { status: 429 });
  const quotaClient = createClient([quotaError, makeStream("Should not run")]);
  await assert.rejects(
    streamGeminiContent({
      prompt: "Hi",
      onText: () => {},
      client: quotaClient,
      wait: async () => {},
    }),
    (error) => error.status === 429,
  );
  assert.equal(quotaClient.calls, 1);
});

test("does not retry permanent errors or restart a stream after partial output", async () => {
  const unauthorized = Object.assign(new Error("401 UNAUTHENTICATED"), { status: 401 });
  const unauthorizedClient = createClient([unauthorized, makeStream("Should not run")]);
  await assert.rejects(
    streamGeminiContent({
      prompt: "Hi",
      onText: () => {},
      client: unauthorizedClient,
      wait: async () => {},
    }),
    (error) => error.status === 401,
  );
  assert.equal(unauthorizedClient.calls, 1);

  const interrupted = (async function* stream() {
    yield { text: "Partial answer" };
    throw Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });
  })();
  const interruptedClient = createClient([interrupted, makeStream("Duplicate answer")]);
  const received = [];

  await assert.rejects(
    streamGeminiContent({
      prompt: "Hi",
      onText: (text) => received.push(text),
      client: interruptedClient,
      wait: async () => {},
    }),
    (error) => error.status === 503,
  );
  assert.equal(interruptedClient.calls, 1);
  assert.deepEqual(received, ["Partial answer"]);
});

test("limits temporary retries to two attempts after the original request", async () => {
  const unavailable = () => Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });
  const client = createClient([unavailable(), unavailable(), unavailable()]);

  await assert.rejects(
    streamGeminiContent({
      prompt: "Hi",
      onText: () => {},
      client,
      wait: async () => {},
    }),
    (error) => error.status === 503,
  );
  assert.equal(client.calls, 3);
});

test("times out stalled upstream calls and handles network exceptions", async () => {
  const stalledClient = {
    models: {
      generateContentStream: ({ config }) =>
        new Promise((resolve, reject) => {
          config.abortSignal.addEventListener(
            "abort",
            () => reject(new Error("aborted")),
            { once: true },
          );
        }),
    },
  };

  await assert.rejects(
    streamGeminiContent({
      prompt: "Hi",
      onText: () => {},
      client: stalledClient,
      timeoutMs: 5,
      wait: async () => {},
    }),
    (error) => error.status === 504,
  );

  const networkClient = createClient([new TypeError("network failed")]);
  await assert.rejects(
    streamGeminiContent({
      prompt: "Hi",
      onText: () => {},
      client: networkClient,
      wait: async () => {},
    }),
    (error) => error.status === 502,
  );
});

test("sends text and image input through the streaming browser API", async () => {
  let requestBody;
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return new Response(
      [
        JSON.stringify({ type: "text", text: "An " }),
        JSON.stringify({ type: "text", text: "image" }),
        JSON.stringify({ type: "done" }),
      ].join("\n"),
      { headers: { "Content-Type": "application/x-ndjson" } },
    );
  };

  const image = new File([Buffer.from("image bytes")], "photo.png", {
    type: "image/png",
  });
  const chunks = [];
  const result = await getData("Describe this", image, {
    onChunk: (chunk) => chunks.push(chunk),
  });

  assert.equal(requestBody.prompt, "Describe this");
  assert.deepEqual(Object.keys(requestBody).sort(), ["image", "prompt"]);
  assert.equal(requestBody.image.mimeType, "image/png");
  assert.equal(Buffer.from(requestBody.image.data, "base64").toString(), "image bytes");
  assert.equal(result, "An image");
  assert.deepEqual(chunks, ["An ", "image"]);
});

test("surfaces server errors and maps network failures to a useful message", async () => {
  globalThis.fetch = async () =>
    Response.json(
      { error: { status: 429, code: "RATE_LIMIT", message: "Please wait and retry." } },
      { status: 429 },
    );

  await assert.rejects(
    getData("Hi"),
    (error) =>
      error instanceof GeminiRequestError &&
      error.status === 429 &&
      error.message === "Please wait and retry.",
  );

  globalThis.fetch = async () => {
    throw new TypeError("Failed to fetch");
  };
  await assert.rejects(
    getData("Hi"),
    (error) =>
      error instanceof GeminiRequestError &&
      error.code === "NETWORK_ERROR" &&
      error.message.includes("Check your connection"),
  );
});

test("aborts a stalled browser request and reports a timeout", async () => {
  globalThis.fetch = async (_url, options) =>
    new Promise((_resolve, reject) => {
      options.signal.addEventListener(
        "abort",
        () => reject(new DOMException("Aborted", "AbortError")),
        { once: true },
      );
    });

  await assert.rejects(
    getData("Hi", null, { timeoutMs: 5 }),
    (error) => error instanceof GeminiRequestError && error.code === "TIMEOUT",
  );
});

test("maps client, authentication, authorization, and service errors to public messages", () => {
  const expectedMessages = new Map([
    [400, /request/],
    [401, /API key/],
    [403, /permissions/],
    [429, /quota/],
    [503, /temporarily busy/],
  ]);

  for (const [status, expected] of expectedMessages) {
    const error = toPublicError(new GeminiServerError("upstream details", { status }));
    assert.equal(error.status, status);
    assert.match(error.message, expected);
    assert.doesNotMatch(error.message, /upstream details/);
  }

  assert.equal(
    toPublicError(Object.assign(new Error("authentication failed"), {
      status: "UNAUTHENTICATED",
    })).status,
    401,
  );
});

test("formats the server clock in Asia/Kolkata across a UTC year boundary", () => {
  const current = getIndiaDateTime(new Date("2026-12-31T18:30:12.000Z"));
  assert.deepEqual(current, {
    date: "2027-01-01",
    year: "2027",
    day: "Friday",
    time: "00:00:12 IST",
  });
  const instructions = buildSystemInstruction(
    new Date("2026-12-31T18:30:12.000Z"),
  );
  assert.match(instructions, /Current date \(Asia\/Kolkata\): 2027-01-01/);
  assert.match(instructions, /Current year: 2027/);
  assert.match(instructions, /Day of week: Friday/);
  assert.match(instructions, /Current time \(Asia\/Kolkata\): 00:00:12 IST/);
  assert.match(instructions, /Do not guess or infer today's date/);
});

test("sends fresh server date and time instructions with every Gemini attempt", async () => {
  const dates = [
    new Date("2026-12-31T18:30:12.000Z"),
    new Date("2026-12-31T18:30:13.000Z"),
  ];
  const requests = [];
  const unavailable = Object.assign(new Error("503 UNAVAILABLE"), { status: 503 });
  const client = createClient(
    [unavailable, makeStream("ok")],
    (request) => requests.push(request),
  );

  await streamGeminiContent({
    prompt: "What time is it in India?",
    onText: () => {},
    client,
    now: () => dates.shift(),
    wait: async () => {},
  });

  assert.equal(requests.length, 2);
  assert.match(requests[0].config.systemInstruction, /00:00:12 IST/);
  assert.match(requests[1].config.systemInstruction, /00:00:13 IST/);
});

test("API key configuration accepts only the server-side variable", async () => {
  const { getGeminiApiKey, validateServerConfiguration } = await import(
    "../server/config.js"
  );
  assert.equal(getGeminiApiKey({ GEMINI_API_KEY: "server-key" }), "server-key");
  assert.throws(
    () => getGeminiApiKey({ VITE_GEMINI_API_KEY: "legacy-key" }),
    (error) =>
      error.message.includes("GEMINI_API_KEY") &&
      !error.message.includes("legacy-key"),
  );
  assert.throws(
    () => validateServerConfiguration({}),
    /GEMINI_API_KEY is missing or invalid/,
  );
});
