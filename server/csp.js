import { randomBytes } from "node:crypto";

export const DEV_CSP_NONCE =
  process.env.CHATBOT_DEV_CSP_NONCE || randomBytes(24).toString("base64");

export function createContentSecurityPolicy({
  development = false,
  nonce = "",
} = {}) {
  const scriptSource =
    development && nonce
      ? `script-src 'self' 'nonce-${nonce}'`
      : "script-src 'self'";
  const styleSource =
    development && nonce
      ? `style-src 'self' 'nonce-${nonce}'`
      : "style-src 'self'";
  const connectSource = development
    ? "connect-src 'self' ws: wss:"
    : "connect-src 'self'";

  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' blob: data:",
    scriptSource,
    styleSource,
    "style-src-attr 'unsafe-inline'",
    connectSource,
  ].join("; ");
}
