# Gemini Chatbot

React + Vite chatbot with a same-origin Node API server. The browser streams
responses from `/api/generate`; the Gemini API key is read by the Node server
and is not sent to browser code.

## Setup

1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY` to a Gemini API key.
   The key is read only by the Node server; do not use a `VITE_` key name.
2. Set `CORS_ALLOWED_ORIGINS` to exact trusted frontend origins when needed,
   including the public HTTPS origin if TLS terminates at a reverse proxy.
   Direct same-origin requests work without adding an origin.
3. Run `npm install`.
4. Run `npm run dev`.

To build and serve the production app, run `npm run build` followed by
`npm start`. The server uses `PORT` and `HOST` if provided. Deploy the Node
server and configure the API key as a server-side secret; a static-only host
cannot serve the Gemini API route. Rotate keys that were previously included
in a client-side build.

## Gemini configuration

The model is selected in `src/config/gemini.js`. The default is
`gemini-3.5-flash-lite`, a stable, multimodal, low-latency Flash-Lite model.
Google currently lists free input/output token pricing for this model; actual
request quotas and project eligibility still apply. See the
[model documentation](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite)
and [pricing](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite#pricing).

The API server retries temporary 503 errors and transient 429 rate limits up
to two times with exponential backoff. Permanent key, permission, request, or
quota errors are returned without retrying. Responses are streamed as NDJSON.
Each Gemini request includes the current date, year, weekday, and time generated
on the server for `Asia/Kolkata`.

## Server protections

The Node server validates its configuration before listening, limits request
bodies and prompt/image sizes, validates image formats, applies per-client
rate and concurrency limits, restricts cross-origin requests, and sends
security headers. Rate limits are in-memory and apply per Node process; deploy
behind a trusted proxy or gateway if limits must be shared across instances.
Configure the server with `GEMINI_API_KEY` and, when needed,
`CORS_ALLOWED_ORIGINS`.

## Checks

- `npm test`
- `npm run lint`
- `npm run build`
