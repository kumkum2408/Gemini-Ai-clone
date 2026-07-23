import React, { useState } from "react";
import { getData } from "../../config/gemini"
import Top from "./Top";
import ChatArea from "./ChatArea";
import { Flag } from "lucide-react";
import Bottom from "./Bottom";



const Chat = ({chats,setChats,currentChat,setCurrentChat,handleNewChat}) =>{

const [input, setInput] = useState("");

const [loading, setLoading] = useState(false)
const [image, setImage] = useState(null)


// for Text 
const handleSend=async()=>{
  const userMessage = input;

    // user message screen pe dikhana

   setCurrentChat((prev)=>[...prev,
    {
      role:"user",
      Text:userMessage ,
      image:image?image.preview:null
    },
   ]);

   setInput("")

  try{
    setLoading(true)

    const result = await
    getData(userMessage,image?.file);

    // Ai ka reply 

    setCurrentChat((prev)=>[
      ...prev,
      {
        role:"ai",
        Text:result,
        image:image?.preview,
      }
    ])
}catch(err){
  console.error(err);
}finally{
  setLoading(false)
  setImage(null)
}

};
// for image
const handleImage = (e) => {
  const file = e.target.files[0];

  if (!file) return;

  setImage({
    file,
    preview: URL.createObjectURL(file),
  });
};
//for Voice


 const startListening = () => {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    alert("Speech Recognition is not supported in this browser");
    return;
  }

  const recognition = new SpeechRecognition();

  recognition.lang = "en-IN";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.start();

  recognition.onresult = (event) => {
    let transcript = "";

    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }

    setInput(transcript);
  };

  recognition.onerror = (event) => {
    console.log("Speech Error:", event.error);
  };
};
  return (
    <div className="flex-1 h-screen overflow-y-auto flex flex-col bg-linear-to-r from-[#1b2638] via-[#312555] to-[#5c3136]">

     <Top />

     <ChatArea message= {currentChat} loading={loading}/>

    <Bottom handleImage ={handleImage} startListening={startListening} input={input} handleSend={handleSend} setInput={setInput} image={image} setImage={setImage} />



    </div>
  );
}


export default Chat;