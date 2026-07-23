import React from 'react'
import {
  Menu,
  Plus,
  MessageCircle,
  CircleQuestionMark,
  History,
  Settings,
  X,
} from "lucide-react";

const Top = ({extended,setExtended,setMobileOpen,mobileOpen,handleNewChat}) => {
  return (
    <div>
          <div>
        {/* Top */}
          <div className="flex items-center justify-between mb-6">

            <button
              onClick={() => setExtended(!extended)}
              className="hidden md:flex w-11 h-11 rounded-xl items-center justify-center hover:bg-[#2a2b32]"
            >
              <Menu size={24} />
            </button>

            <button
              onClick={() => setMobileOpen(false)}
              className="md:hidden w-11 h-11 rounded-xl flex items-center justify-center hover:bg-[#2a2b32]"
            >
              <X size={24} />
            </button>
          </div>

          {/* New Chat */}
          <button onClick={handleNewChat}
            className={`w-full flex items-center rounded-xl border border-gray-700 hover:bg-[#2a2b32] transition-all duration-300 overflow-hidden ${
              extended
                ? "px-3 py-3 justify-start"
                : "justify-center py-3"
            }`}
          >
            <Plus size={22} />

            <span
              className={`overflow-hidden whitespace-nowrap transition-all duration-300 ${
                extended
                  ? "opacity-100 max-w-40 ml-3"
                  : "opacity-0 max-w-0 ml-0"
              }`}
            >
              New Chat
            </span>
          </button>
    </div>
    </div>
  )
}

export default Top
