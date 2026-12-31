import assert from "node:assert/strict";
import { test } from "node:test";
import {
  readChatTheme,
  readCurrentChat,
  readCurrentChatId,
  readSavedChats,
  writeChatStorage,
} from "../src/chatStorage.js";

function withLocalStorage(values, run) {
  const original = globalThis.localStorage;
  const storage = {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
  };
  globalThis.localStorage = storage;
  try {
    run(values);
  } finally {
    if (original === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = original;
  }
}

test("malformed or unavailable saved JSON falls back without throwing", () => {
  withLocalStorage(
    { chats: "{invalid", currentChat: "{invalid", chatTheme: "not-json" },
    (values) => {
      assert.deepEqual(readSavedChats(), []);
      assert.deepEqual(readCurrentChat(), []);
      assert.equal(readCurrentChatId(), null);
      assert.equal(readChatTheme(), "light");
      values.chats = "null";
      assert.deepEqual(readSavedChats(), []);
    },
  );
});

test("restores valid conversations and recovers interrupted responses", () => {
  withLocalStorage(
    {
      chats: JSON.stringify([
        {
          id: 1,
          title: "Saved chat",
          messages: [
            { id: "user-1", role: "user", Text: "Question" },
            { id: "ai-1", role: "ai", Text: "", loading: true },
            { role: "invalid", Text: 42 },
          ],
        },
        { id: 2, messages: "invalid" },
      ]),
      currentChat: JSON.stringify([
        { id: "user-2", role: "user", Text: "Current" },
      ]),
      currentChatId: JSON.stringify("saved-chat-id"),
      chatTheme: "dark",
    },
    () => {
      const chats = readSavedChats();
      assert.equal(chats.length, 1);
      assert.equal(chats[0].title, "Saved chat");
      assert.equal(chats[0].messages.length, 2);
      assert.equal(chats[0].messages[1].loading, false);
      assert.equal(chats[0].messages[1].error, true);
      assert.match(chats[0].messages[1].Text, /interrupted/i);
      assert.equal(readCurrentChat()[0].Text, "Current");
      assert.equal(readCurrentChatId(), "saved-chat-id");
      assert.equal(readChatTheme(), "dark");
    },
  );
});

test("preserves chats when saving succeeds and tolerates storage write failures", () => {
  withLocalStorage({}, (values) => {
    const chats = [{ id: 3, title: "Keep me", messages: [] }];
    writeChatStorage("chats", chats);
    assert.deepEqual(JSON.parse(values.chats), chats);
    writeChatStorage("currentChatId", "chat-id");
    assert.equal(JSON.parse(values.currentChatId), "chat-id");
  });

  const original = globalThis.localStorage;
  globalThis.localStorage = {
    getItem() {
      throw new Error("Storage blocked");
    },
    setItem() {
      throw new Error("Storage full");
    },
  };
  try {
    assert.deepEqual(readSavedChats(), []);
    writeChatStorage("chats", []);
  } finally {
    if (original === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = original;
  }
});
