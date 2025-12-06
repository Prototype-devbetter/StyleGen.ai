// listModels.js
import { GoogleGenAI } from "@google/genai";
import "dotenv/config";

async function listModels() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  try {
    const resp = await ai.models.list();   // list() or ai.models.listModels() depending on version
    console.log("Available models:");
    console.log(resp.models || resp);  // inspect response shape
  } catch (err) {
    console.error("Error listing models:", err);
  }
}

listModels();
