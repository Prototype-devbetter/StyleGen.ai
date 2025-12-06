import fetch from "node-fetch";

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";

if (!OPENAI_API_KEY) {
  console.error("❌ OPENAI_API_KEY missing in .env (backend/utils/openaiImage.js)");
}

export async function generateStyledImage({ prompt }) {
  if (!OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY missing in .env");
  }

  const response = await fetch("https://api.openai.com/v1/images/generations", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: OPENAI_IMAGE_MODEL,
      prompt,
      size: "1024x1024",
      // ❌ removed response_format
    }),
  });

  if (!response.ok) {
    let errJson = {};
    try {
      errJson = await response.json();
    } catch {}
    console.error("OpenAI image error", response.status, errJson);
    throw new Error(errJson.error?.message || "OpenAI image generation failed");
  }

  const data = await response.json();
  const first = data.data?.[0];

  if (!first?.b64_json) {
    throw new Error("OpenAI did not return image data");
  }

  return {
    imageBase64: first.b64_json,
    mimeType: "image/png",
  };
}
