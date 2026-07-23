import React, { useRef } from 'react'
import { Image,Mic,Send,Form,} from "lucide-react";


const Bottom = ({input, handleSend,setInput,startListening,handleImage, image,setImage}) => {
  const fileRef = useRef(null)
  return (
    <div>
        {/* Bottom */}
      <div className=" fixed bottom-0 left-0 right-1/2  w-full flex justify-center px-5 pb-5">
        <div className="max-w-4xl full-width">
         
          {image && (
  <div className="mb-3 relative w-fit">
    <img
      src={image.preview}
      alt="preview"
      className="w-24 h-24 rounded-xl object-cover"
    />
       
    <button
      onClick={() => setImage(null)}
      className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-6 h-6"
    >
      ×
    </button>
  </div>
)}
   <div className="flex items-center gap-2 border border-gray-500 rounded-full px-4 md:px-5 py-3 shadow-md">
       
            <input
            value={input}
              type="text"
              title="input"
              onChange={(e)=>{
                  setInput(e.target.value)
            }}
            onKeyDown={(e)=>{
                if(e.key==="Enter"){
                    handleSend() 
                }
            }}
              placeholder="Ask Gemini"
              className="  flex-1 bg-transparent outline-none text-white placeholder:text-gray-400"
            />

            <div className="flex items-center gap-3">
              
              <input type="file" accept='image/*' className='hidden' ref={fileRef} onChange={handleImage}/>
              <Image onClick={()=>
                fileRef.current.click()}
              className="w-5 h-5 cursor-pointer text-gray-500 hover:text-[#1c1d1e] transition" />

              <Mic onClick={startListening}
               className="w-5 h-5 cursor-pointer text-gray-500 hover:text-[#1a1b1d] transition" />

              <Send onClick={handleSend}
              className="w-8 h-8 md:w-9 md:h-9 p-2 rounded-full bg-gray-400 text-gray-200 hover:bg-[#344357] transition cursor-pointer" />
            </div>

          </div>

          <p className="text-center text-xs text-gray-400 mt-3">
            Gemini may display inaccurate information, so double-check important responses.
          </p>


        </div>
      </div>
    </div>
  )
}

export default Bottom
