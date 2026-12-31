import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createContentSecurityPolicy,
  DEV_CSP_NONCE,
} from "../server/csp.js";

test("development CSP allows Vite scripts only with its configured nonce", () => {
  const policy = createContentSecurityPolicy({
    development: true,
    nonce: DEV_CSP_NONCE,
  });

  assert.ok(policy.includes(`script-src 'self' 'nonce-${DEV_CSP_NONCE}'`));
  assert.match(policy, /connect-src 'self' ws: wss:/);
  assert.doesNotMatch(policy, /script-src[^;]*unsafe-inline/);
});

test("production CSP keeps scripts same-origin without a development nonce", () => {
  const policy = createContentSecurityPolicy();

  assert.match(policy, /script-src 'self'/);
  assert.doesNotMatch(policy, /script-src[^;]*nonce-/);
  assert.doesNotMatch(policy, /script-src[^;]*unsafe-inline/);
  assert.match(policy, /connect-src 'self'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /frame-ancestors 'none'/);
});
