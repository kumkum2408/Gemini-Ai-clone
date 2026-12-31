# Gemini Chatbot

React + Vite chatbot with a same-origin Node API server. The browser streams
responses from `/api/generate`; the Gemini API key is read by the Node server
and is not sent to browser code.

## Setup

1. Set `GEMINI_API_KEY` in `.env` for local development. On Vercel, configure
   `GEMINI_API_KEY` in the project's Environment Variables for each environment
   you deploy. Keep it server-side; do not use a `VITE_`-prefixed key.
2. Run `npm install`.
3. Run `npm run dev`.

To build and serve the production app, run `npm run build` followed by
`npm start`. The server uses `PORT` and `HOST` if provided. Deploy the Node
server and configure the API key as a server-side secret. Vercel builds the Vite
frontend into `dist` and deploys the shared `/api/generate` handler as a
serverless function. After changing Vercel environment variables, redeploy.
Rotate keys that were previously included in a client-side build.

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

## Content Security Policy

The development server supplies Vite React Refresh with a generated CSP nonce;
it does not allow inline scripts. Production scripts are restricted to
same-origin files and do not use a development nonce. Inline style attributes
are permitted separately for the responsive composer behavior.

## Checks

- `npm test`
- `npm run lint`
- `npm run build`
