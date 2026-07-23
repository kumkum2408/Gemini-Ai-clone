import React, { useState } from "react";
import { MessageCircle,MoreVertical } from "lucide-react";

const Recent = ({
  chats,
  extended,
  setMobileOpen,
  setCurrentChat,
  handleDeleteChat
}) => {

  const [openMenu, setOpenMenu] = useState(null)

  return (
    <div>
      {extended && (
        <div className="mt-8 overflow-y-auto">
          <p className="text-xs text-gray-400 uppercase tracking-wider mb-3">
            Recent
          </p>

          {chats.map((chat) => (
            <div
              key={chat.id}
              className=" relative flex items-center gap-3 p-3 rounded-xl hover:bg-[#2a2b32] cursor-pointer"
              onClick={() => {
                setCurrentChat(chat.messages);
                setMobileOpen(false);
              }}
            >
              <MessageCircle size={20} />
              <p className="truncate text-sm">{chat.title}</p>
             <MoreVertical 
             onClick={(e)=>{
              e.stopPropagation();
              setOpenMenu(openMenu === chat.id?null:chat.id);
             }}
              size={15} 
             className="cursor-pointer hover:text-gray-500"
             />
             
             {openMenu === chat.id && (
               <div className="absolute right-0 mt-2 w-36 bg-[#2a2b32] rounded-full  ">
                  
                  <button onClick={(e)=>{
                    e.stopPropagation();
                    handleDeleteChat(chat.id);
                    setOpenMenu(null);
                  }}
                  className="w-full text-left px-4 py-2 text-red-400 hover:bg-[#3b3c44]"
                  >Delete</button>
               </div>

             )}
            </div>
           
          ))}
        </div>
      )}
    </div>
  );
};

export default Recent;