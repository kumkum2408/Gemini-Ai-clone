import { useState } from "react";
import SidebarBottom from "./SidebarBottom";
import Recent from "./Recent";
import Top from "./Top";

const Sidebar = ({
  handleNewChat,
  chats,
  activeChatId,
  setActiveChatId,
  setCurrentChat,
  handleDeleteChat,
  mobileOpen,
  setMobileOpen,
}) => {
  const [extended, setExtended] = useState(true);

  return (
    <>
      {mobileOpen && (
        <button
          aria-label="Close navigation menu"
          className="app-overlay"
          onClick={() => setMobileOpen(false)}
          type="button"
        />
      )}
      <aside
        aria-label="Conversation navigation"
        className={`app-sidebar ${extended ? "" : "is-collapsed"} ${
          mobileOpen ? "mobile-open" : ""
        }`}
      >
        {/** Labels are restored while the mobile drawer is open, even when the
         * desktop sidebar was previously collapsed. */}
        <Top
          extended={extended || mobileOpen}
          setExtended={setExtended}
          setMobileOpen={setMobileOpen}
          handleNewChat={handleNewChat}
        />
        <Recent
          chats={chats}
          activeChatId={activeChatId}
          setActiveChatId={setActiveChatId}
          extended={extended || mobileOpen}
          setMobileOpen={setMobileOpen}
          setCurrentChat={setCurrentChat}
          handleDeleteChat={handleDeleteChat}
        />
        <SidebarBottom extended={extended || mobileOpen} />
      </aside>
    </>
  );
};

export default Sidebar;
