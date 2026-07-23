import React from 'react'

const Top = () => {
  return (
    <div>
         {/* Top */}
      <div className="flex items-center justify-between px-5 md:px-8 py-5">
        <p className="ml-12 md:ml-0 text-lg sm:text-xl md:text-2xl font-semibold bg-linear-to-r from-[#4285F4] via-[#8E6AFD] to-[#D96570] bg-clip-text text-transparent">
          Gemini
        </p>

        <img
          className="w-9 h-9  rounded-full object-cover "
          src="https://i.pinimg.com/736x/8b/9b/9c/8b9b9c7210abb19a74880fcbbb0e88aa.jpg"
          alt="Profile"
        />
      </div>
    </div>
  )
}

export default Top