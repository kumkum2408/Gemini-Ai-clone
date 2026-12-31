export function getGeminiApiKey(environment = process.env) {
  const key = environment.GEMINI_API_KEY;
  if (typeof key !== "string" || !key.trim() || /[\r\n]/.test(key)) {
    throw new Error("GEMINI_API_KEY is missing or invalid.");
  }
  return key.trim();
}

export function parseCorsAllowedOrigins(value = "") {
  if (typeof value !== "string") {
    throw new Error("CORS_ALLOWED_ORIGINS must contain valid HTTP origins.");
  }

  return [...new Set(value.split(",").map((entry) => entry.trim()).filter(Boolean).map((origin) => {
    let parsed;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error("CORS_ALLOWED_ORIGINS must contain valid HTTP origins.");
    }

    if (
      !["http:", "https:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      (parsed.origin !== origin && `${parsed.origin}/` !== origin)
    ) {
      throw new Error("CORS_ALLOWED_ORIGINS must contain valid HTTP origins.");
    }
    return parsed.origin;
  }))];
}

export function validateServerConfiguration(environment = process.env) {
  getGeminiApiKey(environment);
  return {
    corsAllowedOrigins: parseCorsAllowedOrigins(
      environment.CORS_ALLOWED_ORIGINS,
    ),
  };
}
