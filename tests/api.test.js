import assert from "node:assert/strict";
import { test } from "node:test";
import vercelGenerate from "../api/generate.js";
import { handleGenerate } from "../server/api.js";

function createRequest(method, body) {
  return {
    method,
    body,
    once() {},
    async *[Symbol.asyncIterator]() {},
  };
}

function createResponse() {
  const chunks = [];
  const headers = {};
  return {
    chunks,
    headers,
    status: 0,
    writableEnded: false,
    destroyed: false,
    setHeader(name, value) {
      headers[name] = value;
    },
    writeHead(status, values = {}) {
      this.status = status;
      Object.assign(headers, values);
    },
    write(chunk) {
      chunks.push(chunk);
      return true;
    },
    end(chunk = "") {
      if (chunk) chunks.push(chunk);
      this.writableEnded = true;
    },
    once() {},
  };
}

test("Vercel function delegates parsed empty requests to the shared API handler", async () => {
  const response = createResponse();
  await vercelGenerate(createRequest("POST", {}), response);

  assert.equal(response.status, 400);
  assert.equal(
    JSON.parse(response.chunks[0]).error.code,
    "EMPTY_REQUEST",
  );
});

test("shared API handler streams NDJSON from Vercel-parsed requests", async () => {
  const response = createResponse();
  let receivedPrompt;

  await handleGenerate(
    createRequest("POST", { prompt: "  hello  " }),
    response,
    async ({ prompt, onText }) => {
      receivedPrompt = prompt;
      await onText("hello back");
    },
  );

  assert.equal(receivedPrompt, "hello");
  assert.equal(response.status, 200);
  assert.match(response.headers["Content-Type"], /application\/x-ndjson/);
  assert.deepEqual(
    response.chunks.map((chunk) => JSON.parse(chunk).type),
    ["text", "done"],
  );
  assert.equal(response.writableEnded, true);
});

test("shared API handler streams and validates local Node request bodies", async () => {
  const response = createResponse();
  const request = createRequest("POST", undefined);
  request[Symbol.asyncIterator] = async function* () {
    yield Buffer.from(JSON.stringify({ prompt: "   " }));
  };

  await handleGenerate(request, response, async () => {
    assert.fail("Gemini should not run for an empty prompt.");
  });

  assert.equal(response.status, 400);
  assert.equal(
    JSON.parse(response.chunks[0]).error.code,
    "EMPTY_REQUEST",
  );
});
