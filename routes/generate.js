// backend/routes/generate.js
import express from "express";
import multer from "multer";
import fs from "fs";
import path from "path";
import { generateStyledImage as generateGeminiImage } from "../utils/gemini.js";
import { compressBase64Image, compressImage } from "../utils/imageCompress.js";
import { supabase } from "../utils/supabase.js";
import { verifyToken } from "../middleware/auth.js";

const router = express.Router();

// Setup multer for file uploads
const upload = multer({
  dest: path.join(process.cwd(), "uploads/"),
  limits: { fileSize: 8 * 1024 * 1024 }, // 8MB
});

router.post("/", verifyToken, upload.single("image"), async (req, res) => {
  const imagePath = req.file?.path;

  try {
    const { style, prompt } = req.body || {};
    const userId = req.user?.id;

    if (!userId) return res.status(401).json({ error: "Unauthorized" });
    if (!req.file || !imagePath) return res.status(400).json({ error: "No image uploaded" });
    if (!style || !prompt) return res.status(400).json({ error: "Missing style or prompt" });

    // Check user credits BEFORE generating (to avoid wasting API costs)
    const { data: user, error: userErr } = await supabase
      .from("users")
      .select("id, freeImagesUsed, paidImages")
      .eq("id", userId)
      .single();

    if (userErr || !user) {
      return res.status(500).json({ error: "Failed to verify user credits" });
    }

    const freeUsed = user.freeImagesUsed || 0;
    const paidImages = user.paidImages || 0;
    const remainingFree = Math.max(0, 2 - freeUsed);
    const hasCredits = remainingFree > 0 || paidImages > 0;

    if (!hasCredits) {
      return res.status(402).json({ 
        error: "Insufficient credits",
        message: "You have no free or paid credits remaining. Please purchase credits to continue.",
        requiresPayment: true,
        remainingFree: 0,
        paidImages: 0
      });
    }

    // Read and compress input image before sending to Gemini (reduces API payload size)
    const inputImageBuffer = fs.readFileSync(imagePath);
    const { buffer: compressedInputBuffer, mimeType: compressedInputMimeType } = await compressImage(inputImageBuffer, {
      maxWidth: 1024,  // Smaller size for input to reduce API costs
      maxHeight: 1024,
      quality: 80,
      format: 'jpeg'
    });
    const imageBase64 = compressedInputBuffer.toString("base64");

    const combinedPrompt = `${prompt} (Apply the style '${style}' to the uploaded image while preserving the person's identity and pose.)`;

    // Gemini image generation only (OpenAI fallback removed)
    const { imageBase64: resultBase64, mimeType: originalMimeType } = await generateGeminiImage({
      prompt: combinedPrompt,
      imageBase64,
      mimeType: compressedInputMimeType || "image/jpeg",
    });
    console.log("[Generate] Successfully used Gemini");

    // Compress and resize the generated image to reduce file size (aggressive compression)
    const { imageBase64: compressedBase64, mimeType } = await compressBase64Image(resultBase64, {
      maxWidth: 1024,  // Smaller dimensions for web use
      maxHeight: 1024, // Smaller dimensions for web use
      quality: 70,     // Lower quality for smaller file sizes
      format: 'jpeg'   // Always use JPEG for smaller file sizes
    });

    // Save compressed result image to disk under uploads/results
    const uploadsRoot = path.join(process.cwd(), "uploads");
    const resultsDir = path.join(uploadsRoot, "results");
    fs.mkdirSync(resultsDir, { recursive: true });

    const extension = mimeType.includes("png") ? ".png" : ".jpg";
    const fileName = `result-${Date.now()}${extension}`;
    const outputPath = path.join(resultsDir, fileName);

    fs.writeFileSync(outputPath, Buffer.from(compressedBase64, "base64"));

    // Delete uploaded source image to keep server clean
    fs.unlinkSync(imagePath);

    // Build public URL for the frontend (served via /uploads static route)
    // Use relative URL so it works with Vite proxy on network devices
    const resultUrl = `/uploads/results/${fileName}`;

    // --- Deduct credits after successful generation ---
    const wasFree = remainingFree > 0;
    let newFreeUsed = freeUsed;
    let newPaidImages = paidImages;
    let amount = 0;

    if (wasFree) {
      newFreeUsed += 1;
    } else {
      // Deduct from paid credits
      newPaidImages = Math.max(0, paidImages - 1);
      amount = 10; // ₹10 per paid image
    }

    const { error: updateErr } = await supabase
      .from("users")
      .update({ freeImagesUsed: newFreeUsed, paidImages: newPaidImages })
      .eq("id", userId);

    if (updateErr) {
      console.error("Failed to update usage counters", updateErr);
    }

    const finalRemainingFree = Math.max(0, 2 - newFreeUsed);

    // Respond to frontend
    return res.json({
      resultUrl,
      remainingFree: finalRemainingFree,
      paidImagesRemaining: newPaidImages,
      charged: !wasFree,
      amount,
      currency: "INR",
    });
  } catch (err) {
    console.error("GENERATION ERROR:", err);
    return res.status(500).json({ error: err.message || "Generation failed" });
  } finally {
    // Ensure temp file is removed even on error
    if (imagePath && fs.existsSync(imagePath)) {
      try {
        fs.unlinkSync(imagePath);
      } catch {
        // ignore cleanup errors
      }
    }
  }
});

export default router;
