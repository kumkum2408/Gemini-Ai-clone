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

const SidebarBottom = ({extended,setExtended,setMobileOpen,mobileOpen}) => {
  return (
    <div className='mt-auto'>
       {/* Bottom */}
          <div className=" space-y-2">

            <button
              className={`w-full flex items-center rounded-xl hover:bg-[#2a2b32] ${
                extended
                  ? "px-3 py-3 gap-3"
                  : "justify-center py-3"
              }`}
            >
              <CircleQuestionMark size={20} />
              {extended && <span>Help</span>}
            </button>

            <button
              className={`w-full flex items-center rounded-xl hover:bg-[#2a2b32] ${
                extended
                  ? "px-3 py-3 gap-3"
                  : "justify-center py-3"
              }`}
            >
              <History size={20} />
              {extended && <span>Activity</span>}
            </button>

            <button
              className={`w-full flex items-center rounded-xl hover:bg-[#2a2b32] ${
                extended
                  ? "px-3 py-3 gap-3"
                  : "justify-center py-3"
              }`}
            >
              <Settings size={20} />
              {extended && <span>Settings</span>}
            </button>

          </div>
    </div>
  )
}

export default SidebarBottom
