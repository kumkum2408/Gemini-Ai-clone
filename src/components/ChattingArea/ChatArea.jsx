import React from 'react'
import {CodeXml, Compass,Lightbulb,} from "lucide-react";
const ChatArea = ({message,loading}) => {
    if(message.length===0){
        return (
             <div className="flex-1 w-full max-w-6xl mx-auto px-5 md:px-8">
              {/* Heading */}
        <div className="py-10 flex flex-col justify-center h-[70vh] max-w-3xl mx-auto">
          <h1 className="mt-20 text-4xl sm:text-5xl md:text-6xl font-bold"><span>Hello, Dev.</span></h1>
             <p className="mt-5 text-4xl sm:text-5xl md:text-7xl font-medium  bg-linear-to-r from-[#4285F4] via-[#8E6AFD] to-[#D96570] bg-clip-text text-transparent">
            How can I help you today?
          </p>
        </div>
 </div>
 ) }

  return (
    <div className='flex flex-col gap-5 p-5'>
        {message.map((msg,index)=>(
            <div key={index} className={msg.role==="user"?"self-end bg-gray-700 text-white p-3 rounded-xl" : "self-start bg-gray-700 text-white p-3 rounded-xl"}>
               {msg.image && (
                <img src={msg.image} alt="" className='w-40 rounded-xl mb-2' />
               )}
                <p>{msg.Text}</p>
             </div>
        ))}
        {loading&&(
            <div className='self-start bg-gray-700 text-white p-3 rounded-xl'>Thinking.....</div>
        )}
 </div>
  )
}
export default ChatArea