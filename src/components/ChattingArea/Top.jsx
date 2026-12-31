import { Menu, Moon, Sun } from "lucide-react";

const Top = ({ title, onOpenSidebar, theme, onToggleTheme }) => (
  <header className="chat-header">
    <div className="chat-header-leading">
      <button
        aria-label="Open navigation menu"
        className="icon-button mobile-menu-button"
        onClick={onOpenSidebar}
        type="button"
      >
        <Menu size={19} />
      </button>
      <div>
        <div className="chat-title">{title}</div>
        <div className="chat-subtitle">A little help, whenever you need it</div>
      </div>
    </div>
    <div className="chat-header-actions">
      <button
        aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
        className="icon-button"
        onClick={onToggleTheme}
        title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
        type="button"
      >
        {theme === "light" ? <Moon size={18} /> : <Sun size={18} />}
      </button>
    </div>
  </header>
);

export default Top;
