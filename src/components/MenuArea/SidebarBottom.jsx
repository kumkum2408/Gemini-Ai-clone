import { Sparkles } from "lucide-react";

const SidebarBottom = ({ extended }) => (
  <footer className="sidebar-footer">
    <span className="sidebar-footer-mark" aria-hidden="true">
      <Sparkles size={15} />
    </span>
    {extended && (
      <span className="sidebar-footer-copy">
        <strong>Your AI companion</strong>
        Thoughtful answers, made simple
      </span>
    )}
  </footer>
);

export default SidebarBottom;
