const INTERRUPTED_MESSAGE =
  "This response was interrupted. Send another message to continue.";
const MAX_SAVED_CHATS = 500;
const MAX_MESSAGES_PER_CHAT = 1_000;

function warnAboutStoredData() {
  console.warn("Malformed saved chat data was ignored.");
}

function parseJson(serialized) {
  if (typeof serialized !== "string") return null;
  try {
    return JSON.parse(serialized);
  } catch {
    warnAboutStoredData();
    return null;
  }
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages)) return null;

  const normalized = messages
    .slice(0, MAX_MESSAGES_PER_CHAT)
    .map((message, index) => {
      if (
        !message ||
        typeof message !== "object" ||
        !["user", "ai"].includes(message.role) ||
        typeof message.Text !== "string"
      ) {
        return null;
      }

      return {
        id:
          typeof message.id === "string" || typeof message.id === "number"
            ? message.id
            : `restored-${index}`,
        role: message.role,
        Text: message.Text,
        ...(typeof message.image === "string" ? { image: message.image } : {}),
        ...(message.loading === true ? { loading: true } : {}),
        ...(message.error === true ? { error: true } : {}),
        ...(typeof message.retryPrompt === "string"
          ? { retryPrompt: message.retryPrompt }
          : {}),
      };
    })
    .filter(Boolean);

  if (normalized.length !== messages.length) warnAboutStoredData();
  return normalized;
}

function restoreMessages(messages) {
  return messages.map((message) => {
    if (!message.loading) return message;
    return {
      ...message,
      Text: message.Text
        ? `${message.Text}\n\n${INTERRUPTED_MESSAGE}`
        : INTERRUPTED_MESSAGE,
      loading: false,
      error: true,
    };
  });
}

export function parseStoredChats(serialized) {
  if (serialized === null || serialized === undefined) return [];
  const stored = parseJson(serialized);
  if (!Array.isArray(stored)) {
    if (stored !== null) warnAboutStoredData();
    return [];
  }

  const chats = stored.slice(0, MAX_SAVED_CHATS).flatMap((chat) => {
    if (
      !chat ||
      typeof chat !== "object" ||
      (typeof chat.id !== "string" &&
        !(typeof chat.id === "number" && Number.isFinite(chat.id)))
    ) {
      return [];
    }
    const messages = normalizeMessages(chat.messages);
    if (!messages?.length) return [];
    return [
      {
        id: chat.id,
        title:
          typeof chat.title === "string"
            ? chat.title
            : messages.find((message) => message.role === "user")?.Text ||
              "New conversation",
        messages: restoreMessages(messages),
      },
    ];
  });

  if (chats.length !== stored.length) warnAboutStoredData();
  return chats;
}

export function parseStoredCurrentChat(serialized) {
  if (serialized === null || serialized === undefined) return [];
  const stored = parseJson(serialized);
  const messages = normalizeMessages(stored);
  if (!messages) {
    if (stored !== null) warnAboutStoredData();
    return [];
  }
  return restoreMessages(messages);
}

export function loadStoredChats(storage) {
  try {
    return parseStoredChats((storage ?? globalThis.localStorage).getItem("chats"));
  } catch {
    console.warn("Saved chat history could not be read from local storage.");
    return [];
  }
}

export function loadStoredCurrentChat(storage) {
  try {
    return parseStoredCurrentChat(
      (storage ?? globalThis.localStorage).getItem("currentChat"),
    );
  } catch {
    console.warn("The current chat could not be read from local storage.");
    return [];
  }
}

export function loadStoredTheme(storage) {
  try {
    return (storage ?? globalThis.localStorage).getItem("chatTheme") === "dark"
      ? "dark"
      : "light";
  } catch {
    console.warn("The chat theme could not be read from local storage.");
    return "light";
  }
}

export function saveStoredValue(key, value, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(key, JSON.stringify(value));
  } catch {
    console.warn("Chat data could not be saved to local storage.");
  }
}
