import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({
  apiKey: import.meta.env.VITE_GEMINI_API_KEY,
});

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      resolve(reader.result.split(",")[1]);
    };

    reader.onerror = reject;

    reader.readAsDataURL(file);
  });
}



export async function getData(prompt, image = null) {
  let contents = [];

  if (image) {

    const base64 = await fileToBase64(image);

    contents.push({
      inlineData: {
        mimeType: image.type,
        data:base64,
      },
    });
  }

  contents.push({
    text: prompt,
  });

  const response = await ai.models.generateContent({
    model: "gemini-flash-latest", 
    contents,
  });

  return response.text;
}