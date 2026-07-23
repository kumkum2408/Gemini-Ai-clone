import React, { useState } from "react";
import {
  Menu,
  Plus,
  MessageCircle,
  CircleQuestionMark,
  History,
  Settings,
  X,
} from "lucide-react";
import SidebarBottom from "./SidebarBottom";
import Recent from "./Recent";
import Top from "./Top";




const Sidebar = ({handleNewChat,chats,currentChat,setCurrentChat,setChats,handleDeleteChat}) => {
  const [extended, setExtended] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* Mobile Menu Button */}
      <button
        onClick={() => setMobileOpen(true)}
        className="md:hidden fixed top-4 left-4 z-50 p-2 rounded-lg bg-[#363636] text-white "
      >
        <Menu size={24} />
      </button>
      {/* Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`
          fixed md:static top-0 left-0 z-50
          h-screen bg-[#202123] text-white
          flex flex-col
          transition-all duration-300 ease-in-out

          ${
            mobileOpen
              ? "translate-x-0"
              : "-translate-x-full md:translate-x-0"
          }

          ${extended ? "w-52" : "w-20"}
        `}
      >
        <div className="flex flex-col h-full p-4">
        <Top extended={extended} setExtended={setExtended} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} handleNewChat={handleNewChat}/>
         
          <Recent className="flex-1" extended={extended} setMobileOpen={setMobileOpen} chats={chats} setCurrentChat={setCurrentChat} handleDeleteChat={handleDeleteChat} />
           <SidebarBottom extended={extended} setExtended={setExtended} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen}/>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;