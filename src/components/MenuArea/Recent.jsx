import { useState } from "react";
import { MessageSquare, MoreHorizontal } from "lucide-react";

const Recent = ({
  chats,
  activeChatId,
  extended,
  setMobileOpen,
  setCurrentChat,
  setActiveChatId,
  handleDeleteChat,
}) => {
  const [openMenu, setOpenMenu] = useState(null);

  return (
    <section className="recent-list" aria-label="Recent conversations">
      {extended && <p className="sidebar-section-label">Recent</p>}
      {chats.length === 0 ? (
        extended && (
          <p className="recent-empty">Your saved conversations will show up here.</p>
        )
      ) : (
        chats.map((chat) => {
          const active = chat.id === activeChatId;
          return (
            <div
              key={chat.id}
              className={`recent-item ${active ? "is-active" : ""} ${
                openMenu === chat.id ? "has-open-menu" : ""
              }`}
            >
              <button
                aria-current={active ? "page" : undefined}
                className="recent-select"
                onClick={() => {
                  setCurrentChat(chat.messages);
                  setActiveChatId(chat.id);
                  setMobileOpen(false);
                  setOpenMenu(null);
                }}
                title={chat.title || "Saved conversation"}
                type="button"
              >
                <MessageSquare size={16} aria-hidden="true" />
                {extended && (
                  <span className="recent-title">
                    {chat.title || "New conversation"}
                  </span>
                )}
              </button>
              {extended && (
                <>
                  <button
                    aria-label={`Conversation options for ${chat.title || "chat"}`}
                    aria-expanded={openMenu === chat.id}
                    className="sidebar-icon-button recent-menu-button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setOpenMenu((previous) =>
                        previous === chat.id ? null : chat.id,
                      );
                    }}
                    type="button"
                  >
                    <MoreHorizontal size={17} />
                  </button>
                  {openMenu === chat.id && (
                    <div className="recent-menu">
                      <button
                        onClick={(event) => {
                          event.stopPropagation();
                          handleDeleteChat(chat.id);
                          setOpenMenu(null);
                        }}
                        type="button"
                      >
                        Delete conversation
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })
      )}
    </section>
  );
};

export default Recent;
