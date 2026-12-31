export const DEFAULT_RATE_LIMIT = 20;
export const DEFAULT_RATE_WINDOW_MS = 60_000;
export const DEFAULT_MAX_CONCURRENT_PER_CLIENT = 2;
export const DEFAULT_MAX_CONCURRENT_TOTAL = 100;

export class RequestLimiter {
  constructor({
    limit = DEFAULT_RATE_LIMIT,
    windowMs = DEFAULT_RATE_WINDOW_MS,
    maxConcurrentPerClient = DEFAULT_MAX_CONCURRENT_PER_CLIENT,
    maxConcurrentTotal = DEFAULT_MAX_CONCURRENT_TOTAL,
    maxTrackedClients = 10_000,
    now = Date.now,
  } = {}) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.maxConcurrentPerClient = maxConcurrentPerClient;
    this.maxConcurrentTotal = maxConcurrentTotal;
    this.maxTrackedClients = maxTrackedClients;
    this.now = now;
    this.clients = new Map();
    this.activeTotal = 0;
  }

  acquire(clientKey) {
    const now = this.now();
    let client = this.clients.get(clientKey);

    if (client) {
      client.timestamps = client.timestamps.filter(
        (timestamp) => now - timestamp < this.windowMs,
      );
      if (client.timestamps.length === 0 && client.active === 0) {
        this.clients.delete(clientKey);
        client = undefined;
      }
    }

    if (!client && this.clients.size >= this.maxTrackedClients) {
      const inactiveClient = [...this.clients].find(([, entry]) => entry.active === 0);
      if (inactiveClient) this.clients.delete(inactiveClient[0]);
    }

    if (!client && this.clients.size >= this.maxTrackedClients) {
      return { allowed: false, retryAfterSeconds: 1, reason: "capacity" };
    }

    if (!client) {
      client = { timestamps: [], active: 0 };
      this.clients.set(clientKey, client);
    } else {
      this.clients.delete(clientKey);
      this.clients.set(clientKey, client);
    }

    if (client.timestamps.length >= this.limit) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil(
          (client.timestamps[0] + this.windowMs - now) / 1000,
        ),
      );
      return { allowed: false, retryAfterSeconds, reason: "rate" };
    }

    if (
      client.active >= this.maxConcurrentPerClient ||
      this.activeTotal >= this.maxConcurrentTotal
    ) {
      return { allowed: false, retryAfterSeconds: 1, reason: "concurrency" };
    }

    client.timestamps.push(now);
    client.active += 1;
    this.activeTotal += 1;
    let released = false;

    return {
      allowed: true,
      release: () => {
        if (released) return;
        released = true;
        client.active = Math.max(0, client.active - 1);
        this.activeTotal = Math.max(0, this.activeTotal - 1);
      },
    };
  }
}

export function applySecurityHeaders(response, { production = false } = {}) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("X-DNS-Prefetch-Control", "off");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(self), geolocation=()");
  response.setHeader(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "img-src 'self' blob: data:",
      "style-src 'self' 'unsafe-inline'",
      "script-src 'self'",
      production ? "connect-src 'self'" : "connect-src 'self' ws: wss:",
    ].join("; "),
  );
}

function getExpectedOrigin(request) {
  const protocol = request.socket.encrypted ? "https" : "http";
  return `${protocol}://${request.headers.host}`;
}

export function applyCors(request, response, allowedOrigins = []) {
  const origin = request.headers.origin;
  response.setHeader("Vary", "Origin");
  if (!origin) return true;

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  if (
    !["http:", "https:"].includes(parsedOrigin.protocol) ||
    parsedOrigin.origin !== origin
  ) {
    return false;
  }

  const isAllowed =
    parsedOrigin.origin === getExpectedOrigin(request) ||
    allowedOrigins.includes(parsedOrigin.origin);
  if (!isAllowed) return false;

  response.setHeader("Access-Control-Allow-Origin", parsedOrigin.origin);
  response.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type");
  response.setHeader("Access-Control-Max-Age", "600");
  return true;
}
