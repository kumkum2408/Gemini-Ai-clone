import { Menu, Plus, Sparkles, X } from "lucide-react";

const Top = ({ extended, setExtended, setMobileOpen, handleNewChat }) => (
  <>
    <header className="sidebar-header">
      <div className="sidebar-brand">
        <span className="brand-mark" aria-hidden="true">
          <Sparkles size={17} />
        </span>
        {extended && <span className="sidebar-brand-name">Gemini</span>}
      </div>
      <button
        aria-expanded={extended}
        aria-label={extended ? "Collapse sidebar" : "Expand sidebar"}
        className="sidebar-icon-button sidebar-desktop-toggle"
        onClick={() => setExtended((previous) => !previous)}
        title={extended ? "Collapse sidebar" : "Expand sidebar"}
        type="button"
      >
        <Menu size={19} />
      </button>
      <button
        aria-label="Close sidebar"
        className="sidebar-icon-button sidebar-mobile-close"
        onClick={() => setMobileOpen(false)}
        type="button"
      >
        <X size={19} />
      </button>
    </header>

    <button
      aria-label="Start a new chat"
      className="new-chat-button"
      onClick={handleNewChat}
      title="New chat"
      type="button"
    >
      <Plus size={19} />
      {extended && <span className="new-chat-label">New chat</span>}
    </button>
  </>
);

export default Top;
