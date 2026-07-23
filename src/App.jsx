import React, { useEffect, useState } from 'react'
import Chat from './components/ChattingArea/Chat'
import Sidebar from './components/MenuArea/Sidebar'

const App = () => {


const [chats, setChats] = useState(()=>{
  const savedChats = localStorage.getItem("chats");
   return savedChats?JSON.parse(savedChats):[];
})
const [currentChat, setCurrentChat] = useState(()=>{
  const savedCurrentChat = localStorage.getItem("currentChat");
  return savedCurrentChat?JSON.parse(savedCurrentChat):[]

})

// for newChat
const handleNewChat = () => {
  console.log(currentChat)
  if (currentChat.length > 0) {
    setChats((prev) => [
      {
        id: Date.now(),
        title: currentChat[0].Text,
        messages: currentChat,
      },
      ...prev,
    ]);
  }

  setCurrentChat([]);
};

useEffect(()=>{
  localStorage.setItem("chats",JSON.stringify(chats));
},[chats])

useEffect(()=>{
  localStorage.setItem("currentChat",JSON.stringify(currentChat));
},[currentChat])

const handleDeleteChat =(id=>{

  setChats((prev)=>
    prev.filter((chats)=>chats.id !==id));
  if (currentChat.length>0){
    const deletingChat = 
    chats.find((chats)=> chats.id === id);
    
    if(deletingChat&& 
      JSON.stringify(deletingChat.messages)===JSON.stringify(currentChat))
    {
      setCurrentChat([])
    }
  }
})

  return (


    <div className='flex h-screen overflow-hidden bg-linear-to-r from-[#2d3645]  to-[#5e141f]'>

      
    
     <Sidebar chats={chats} handleNewChat={handleNewChat} setChats={setChats} currentChat={currentChat} setCurrentChat={setCurrentChat} handleDeleteChat={handleDeleteChat}/>
     <Chat chats={chats} handleNewChat={handleNewChat} setChats={setChats} currentChat={currentChat} setCurrentChat={setCurrentChat}/>
    </div>
  )
}

export default App


