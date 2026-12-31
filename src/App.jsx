import { useEffect, useState } from "react";
import "./App.css";
import {
  readChatTheme,
  readCurrentChat,
  readCurrentChatId,
  readSavedChats,
  writeChatStorage,
} from "./chatStorage";
import Chat from "./components/ChattingArea/Chat";
import Sidebar from "./components/MenuArea/Sidebar";

const App = () => {
  const [chats, setChats] = useState(readSavedChats);
  const [currentChat, setCurrentChat] = useState(readCurrentChat);
  const [activeChatId, setActiveChatId] = useState(() => {
    const savedChatId = readCurrentChatId();
    if (chats.some((chat) => chat.id === savedChatId)) return savedChatId;
    return (
      chats.find(
        (chat) =>
          JSON.stringify(chat.messages) === JSON.stringify(currentChat),
      )?.id ?? null
    );
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [theme, setTheme] = useState(readChatTheme);

  const handleNewChat = () => {
    if (currentChat.length > 0) {
      let id = globalThis.crypto?.randomUUID?.() ?? Date.now();
      while (chats.some((chat) => chat.id === id)) id = `${id}-1`;
      setChats((previous) => [
        {
          id,
          title: currentChat.find((message) => message.role === "user")?.Text ||
            "New conversation",
          messages: currentChat,
        },
        ...previous,
      ]);
    }

    setCurrentChat([]);
    setActiveChatId(null);
    setMobileSidebarOpen(false);
  };

  const handleDeleteChat = (id) => {
    const chatIndex = chats.findIndex((chat) => chat.id === id);
    if (chatIndex === -1) return;

    const remainingChats = chats.filter((_, index) => index !== chatIndex);
    setChats(remainingChats);
    if (activeChatId === id) {
      const nextChat = remainingChats[0];
      setActiveChatId(nextChat?.id ?? null);
      setCurrentChat(nextChat?.messages ?? []);
      setMobileSidebarOpen(false);
    }
  };

  const handleThemeToggle = () => {
    setTheme((previous) => (previous === "light" ? "dark" : "light"));
  };

  useEffect(() => {
    writeChatStorage("chats", chats);
  }, [chats]);

  useEffect(() => {
    writeChatStorage("currentChat", currentChat);
  }, [currentChat]);

  useEffect(() => {
    writeChatStorage("currentChatId", activeChatId);
  }, [activeChatId]);

  useEffect(() => {
    writeChatStorage("chatTheme", theme);
  }, [theme]);

  return (
    <div className={`app-shell theme-${theme}`}>
      <Sidebar
        chats={chats}
        activeChatId={activeChatId}
        setActiveChatId={setActiveChatId}
        handleNewChat={handleNewChat}
        setCurrentChat={setCurrentChat}
        handleDeleteChat={handleDeleteChat}
        mobileOpen={mobileSidebarOpen}
        setMobileOpen={setMobileSidebarOpen}
      />
      <Chat
        currentChat={currentChat}
        setCurrentChat={setCurrentChat}
        onOpenSidebar={() => setMobileSidebarOpen(true)}
        theme={theme}
        onToggleTheme={handleThemeToggle}
      />
    </div>
  );
};

export default App;
