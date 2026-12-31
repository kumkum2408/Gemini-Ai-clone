import { useEffect, useState } from "react";
import "./App.css";
import {
  loadStoredChats,
  loadStoredCurrentChat,
  loadStoredTheme,
  saveStoredValue,
} from "./chatStorage";
import Chat from "./components/ChattingArea/Chat";
import Sidebar from "./components/MenuArea/Sidebar";

const App = () => {
  const [chats, setChats] = useState(loadStoredChats);
  const [currentChat, setCurrentChat] = useState(loadStoredCurrentChat);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [theme, setTheme] = useState(loadStoredTheme);

  const handleNewChat = () => {
    if (currentChat.length > 0) {
      setChats((previous) => [
        {
          id: Date.now(),
          title: currentChat.find((message) => message.role === "user")?.Text ||
            "New conversation",
          messages: currentChat,
        },
        ...previous,
      ]);
    }

    setCurrentChat([]);
    setMobileSidebarOpen(false);
  };

  const handleDeleteChat = (id) => {
    const deletedChat = chats.find((chat) => chat.id === id);
    setChats((previous) => previous.filter((chat) => chat.id !== id));
    if (
      deletedChat &&
      JSON.stringify(deletedChat.messages) === JSON.stringify(currentChat)
    ) {
      setCurrentChat([]);
    }
  };

  const handleThemeToggle = () => {
    setTheme((previous) => (previous === "light" ? "dark" : "light"));
  };

  useEffect(() => {
    saveStoredValue("chats", chats);
  }, [chats]);

  useEffect(() => {
    saveStoredValue("currentChat", currentChat);
  }, [currentChat]);

  useEffect(() => {
    saveStoredValue("chatTheme", theme);
  }, [theme]);

  return (
    <div className={`app-shell theme-${theme}`}>
      <Sidebar
        chats={chats}
        currentChat={currentChat}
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
