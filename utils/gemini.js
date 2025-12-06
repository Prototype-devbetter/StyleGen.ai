import fetch from "node-fetch";

/**
 * Generate styled image using Gemini image generation models
 * Supports both text-to-image and image-to-image (style transfer) generation
 * 
 * @param {Object} params - Generation parameters
 * @param {string} params.prompt - Text prompt describing the desired image
 * @param {string} [params.imageBase64] - Optional base64 encoded input image for style transfer
 * @param {string} [params.mimeType] - MIME type of input image (e.g., "image/jpeg", "image/png")
 * @returns {Promise<{imageBase64: string, mimeType: string}>} Generated image data
 */
export async function generateStyledImage({ prompt, imageBase64, mimeType }) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error("GEMINI_API_KEY is not set in environment variables");
    }

    // If input image is provided, try direct image-to-image first
    // Only fall back to two-step approach if direct method fails
    let useTwoStep = false;
    if (imageBase64) {
      console.log("[Gemini] Attempting direct image-to-image generation");
      // We'll try direct first, and only use two-step if it failsnpm
    }

    // Use Gemini 2.5 Flash Image (Nano Banana) for image generation
    // Alternative models: "models/gemini-3-pro-image-preview" (Nano Banana Pro)
    // Or Imagen models: "models/imagen-4.0-generate-001", "models/imagen-4.0-fast-generate-001"
    let model = process.env.GEMINI_IMAGE_MODEL || "models/gemini-2.5-flash-image";
    
    // Ensure model name has 'models/' prefix
    if (!model.startsWith("models/")) {
      model = `models/${model}`;
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/${model}:generateContent?key=${apiKey}`;

    // Build request body - try including image if provided for direct image-to-image
    const parts = [{ text: prompt }];
    
    // If input image is provided, try including it directly for image-to-image
    if (imageBase64) {
      parts.push({
        inlineData: {
          mimeType: mimeType || "image/jpeg",
          data: imageBase64
        }
      });
      console.log("[Gemini] Attempting direct image-to-image generation with input image");
    } else {
      console.log("[Gemini] Generating image with text-only prompt");
    }

    const body = {
      contents: [
        {
          parts: parts
        }
      ],
      generationConfig: {
        temperature: 1.0,
        topP: 0.95,
        topK: 64,
      }
    };

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    // Get response text first to handle non-JSON responses
    const responseText = await response.text();
    let data;
    
    try {
      data = JSON.parse(responseText);
    } catch (parseError) {
      console.error("Failed to parse Gemini API response:", responseText);
      console.error("Response status:", response.status);
      console.error("Response headers:", Object.fromEntries(response.headers.entries()));
      throw new Error(`Invalid JSON response from Gemini API. Status: ${response.status}. Response: ${responseText.substring(0, 500)}`);
    }

    if (!response.ok) {
      console.error("Gemini API Error:", JSON.stringify(data, null, 2));
      const errorMsg = data.error?.message || `API returned status ${response.status}`;
      throw new Error(`Gemini image generation failed: ${errorMsg}`);
    }

    // Debug: Log the full response structure to understand what we're getting
    console.log("[Gemini Debug] Response structure:", JSON.stringify(data, null, 2).substring(0, 1000));
    
    // Extract generated image from response - try multiple possible response structures
    // Note: Gemini API uses camelCase (inlineData) not snake_case (inline_data)
    let generatedImage = null;
    let imageData = null;
    let imageMimeType = null;
    
    // Try camelCase structure: candidates[0].content.parts[0].inlineData (Gemini API format)
    if (data.candidates?.[0]?.content?.parts?.[0]?.inlineData) {
      generatedImage = data.candidates[0].content.parts[0].inlineData;
      imageData = generatedImage.data;
      imageMimeType = generatedImage.mimeType || generatedImage.mime_type;
    }
    // Try snake_case structure: candidates[0].content.parts[0].inline_data (fallback)
    else if (data.candidates?.[0]?.content?.parts?.[0]?.inline_data) {
      generatedImage = data.candidates[0].content.parts[0].inline_data;
      imageData = generatedImage.data;
      imageMimeType = generatedImage.mime_type || generatedImage.mimeType;
    }
    // Try alternative structure: candidates[0].content.parts (multiple parts) - camelCase
    else if (data.candidates?.[0]?.content?.parts) {
      for (const part of data.candidates[0].content.parts) {
        if (part.inlineData?.data) {
          generatedImage = part.inlineData;
          imageData = part.inlineData.data;
          imageMimeType = part.inlineData.mimeType || part.inlineData.mime_type;
          break;
        }
        // Fallback to snake_case
        if (part.inline_data?.data) {
          generatedImage = part.inline_data;
          imageData = part.inline_data.data;
          imageMimeType = part.inline_data.mime_type || part.inline_data.mimeType;
          break;
        }
      }
    }
    // Try direct response structure (camelCase)
    else if (data.inlineData?.data) {
      generatedImage = data.inlineData;
      imageData = data.inlineData.data;
      imageMimeType = data.inlineData.mimeType || data.inlineData.mime_type;
    }
    // Try direct response structure (snake_case fallback)
    else if (data.inline_data?.data) {
      generatedImage = data.inline_data;
      imageData = data.inline_data.data;
      imageMimeType = data.inline_data.mime_type || data.inline_data.mimeType;
    }
    
    if (!imageData) {
      // Check if response contains text instead of image (model might not support image input)
      const textResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
      
      // If we tried direct image-to-image and got text back, fall back to two-step approach
      if (textResponse && imageBase64) {
        console.log("[Gemini] Direct image-to-image not supported, falling back to two-step approach");
        console.log("[Gemini] Model response:", textResponse.substring(0, 200));
        
        // Step 1: Analyze input image with vision model - get VERY detailed description
        const visionModel = "models/gemini-2.5-flash";
        const visionUrl = `https://generativelanguage.googleapis.com/v1beta/${visionModel}:generateContent?key=${apiKey}`;
        
        const visionPrompt = `Describe this image with EXTREME precision and detail:

PERSON DETAILS:
- Exact facial features, expression, and appearance
- Precise pose, body position, and posture
- Exact clothing, colors, patterns, and style
- Hair color, style, and texture
- Skin tone and any distinctive features
- Age and physical characteristics

BACKGROUND & SETTING:
- Exact background details
- Lighting conditions
- Colors and atmosphere

CRITICAL: Be extremely accurate and preserve every detail. This description will be used to recreate the exact same person with a style change.`;
        
        const visionBody = {
          contents: [{
            parts: [
              {
                inlineData: {
                  mimeType: mimeType || "image/jpeg",
                  data: imageBase64
                }
              },
              { text: visionPrompt }
            ]
          }]
        };
        
        const visionResponse = await fetch(visionUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(visionBody),
        });
        
        const visionResponseText = await visionResponse.text();
        let visionData;
        try {
          visionData = JSON.parse(visionResponseText);
        } catch (parseError) {
          console.error("Failed to parse vision response:", visionResponseText.substring(0, 500));
          throw new Error(`Vision analysis failed: Invalid JSON response`);
        }
        
        if (!visionResponse.ok) {
          console.error("Vision API Error:", JSON.stringify(visionData, null, 2));
          throw new Error(`Vision analysis failed: ${visionData.error?.message || visionResponse.status}`);
        }
        
        const imageDescription = visionData.candidates?.[0]?.content?.parts?.[0]?.text || "";
        if (!imageDescription) {
          console.error("Vision response structure:", JSON.stringify(visionData, null, 2));
          throw new Error("Vision model did not return image description");
        }
        console.log("[Gemini] Image description:", imageDescription.substring(0, 400));
        
        // Step 2: Generate new image with enhanced prompt that STRONGLY preserves the original
        const enhancedPrompt = `${prompt}

CRITICAL REQUIREMENTS - PRESERVE EXACTLY:
${imageDescription.substring(0, 1000)}

Apply the requested style transformation while maintaining:
- The EXACT same person (same face, features, identity)
- The EXACT same pose and body position
- The EXACT same background and setting
- Only modify the style/artistic treatment as requested

The person must look identical, only the artistic style should change.`;
        
        // Retry image generation with text-only prompt
        const retryBody = {
          contents: [{
            parts: [{ text: enhancedPrompt }]
          }],
          generationConfig: {
            temperature: 0.7, // Lower temperature for more consistency
            topP: 0.95,
            topK: 64,
          }
        };
        
        const retryResponse = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(retryBody),
        });
        
        const retryResponseText = await retryResponse.text();
        let retryData;
        try {
          retryData = JSON.parse(retryResponseText);
        } catch (parseError) {
          throw new Error(`Failed to parse retry response: ${retryResponseText.substring(0, 500)}`);
        }
        
        if (!retryResponse.ok) {
          throw new Error(`Retry failed: ${retryData.error?.message || retryResponse.status}`);
        }
        
        // Extract image from retry response
        if (retryData.candidates?.[0]?.content?.parts?.[0]?.inlineData) {
          const retryImage = retryData.candidates[0].content.parts[0].inlineData;
          imageData = retryImage.data;
          imageMimeType = retryImage.mimeType || retryImage.mime_type;
          console.log("[Gemini] Successfully generated image using two-step approach");
        } else {
          throw new Error("Retry did not return image data");
        }
      } else {
        // No fallback available, throw error
        console.error("Unexpected Gemini response structure. Full response:", JSON.stringify(data, null, 2));
        console.error("Available keys in response:", Object.keys(data));
        if (data.candidates?.[0]) {
          console.error("First candidate keys:", Object.keys(data.candidates[0]));
          if (data.candidates[0].content) {
            console.error("Content keys:", Object.keys(data.candidates[0].content));
            if (data.candidates[0].content.parts) {
              console.error("Parts structure:", data.candidates[0].content.parts.map((p, i) => ({
                index: i,
                keys: Object.keys(p),
                hasInlineData: !!p.inlineData || !!p.inline_data,
                hasText: !!p.text,
                textPreview: p.text ? p.text.substring(0, 100) : null
              })));
            }
          }
        }
        throw new Error("Gemini did not return image data in expected format. Check logs for response structure.");
      }
    }

    return {
      imageBase64: imageData,
      mimeType: imageMimeType || "image/png"
    };
  } catch (err) {
    console.error("Gemini image generation FAILED:", err.message);
    throw err;
  }
}
