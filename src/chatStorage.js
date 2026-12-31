const INTERRUPTION =
  "This response was interrupted. Send another message to continue.";

function readJson(key, fallback) {
  try {
    const stored = localStorage.getItem(key);
    return stored === null ? fallback : JSON.parse(stored);
  } catch {
    console.warn(`Could not read saved ${key} data; using defaults.`);
    return fallback;
  }
}

function normalizeMessages(messages) {
  if (!Array.isArray(messages)) return null;

  return messages
    .filter(
      (message) =>
        message &&
        typeof message === "object" &&
        (message.role === "user" || message.role === "ai") &&
        typeof message.Text === "string",
    )
    .map((message) => {
      const restored = {
        ...message,
        loading: false,
      };
      if (message.loading) {
        restored.Text = message.Text
          ? `${message.Text}\n\n${INTERRUPTION}`
          : INTERRUPTION;
        restored.error = true;
      }
      return restored;
    });
}

export function readSavedChats() {
  const chats = readJson("chats", []);
  if (!Array.isArray(chats)) {
    console.warn("Could not read saved chats; using an empty chat list.");
    return [];
  }

  return chats.flatMap((chat) => {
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
        ...chat,
        title:
          typeof chat.title === "string"
            ? chat.title
            : messages.find((message) => message.role === "user")?.Text ||
              "New conversation",
        messages,
      },
    ];
  });
}

export function readCurrentChat() {
  const messages = normalizeMessages(readJson("currentChat", []));
  if (!messages) {
    console.warn("Could not read the current chat; using an empty conversation.");
    return [];
  }
  return messages;
}

export function readCurrentChatId() {
  const id = readJson("currentChatId", null);
  if (
    typeof id === "string" ||
    (typeof id === "number" && Number.isFinite(id))
  ) {
    return id;
  }
  return null;
}

export function readChatTheme() {
  try {
    return localStorage.getItem("chatTheme") === "dark" ? "dark" : "light";
  } catch {
    console.warn("Could not read the saved theme; using the light theme.");
    return "light";
  }
}

export function writeChatStorage(key, value) {
  try {
    localStorage.setItem(
      key,
      key === "chatTheme" ? value : JSON.stringify(value),
    );
  } catch {
    console.warn(`Could not save ${key} data to local storage.`);
  }
}
