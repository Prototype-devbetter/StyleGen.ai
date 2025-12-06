// backend/routes/payment.js
import express from "express";
import { verifyToken } from "../middleware/auth.js";
import { supabase } from "../utils/supabase.js";
import { createOrder, verifyPaymentSignature, getPaymentDetails } from "../utils/razorpay.js";

const router = express.Router();

// Get user credits/remaining free images
router.get("/credits", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { data: user, error } = await supabase
      .from("users")
      .select("freeImagesUsed, paidImages")
      .eq("id", userId)
      .single();

    if (error) {
      console.error("Error fetching user credits:", error);
      return res.status(500).json({ error: "Failed to fetch credits" });
    }

    const freeUsed = user?.freeImagesUsed || 0;
    const remainingFree = Math.max(0, 2 - freeUsed);
    const paidImages = user?.paidImages || 0;

    return res.json({
      remainingFree,
      freeUsed,
      paidImages,
      hasCredits: remainingFree > 0 || paidImages > 0,
    });
  } catch (err) {
    console.error("Credits error:", err);
    return res.status(500).json({ error: err.message || "Failed to get credits" });
  }
});

// Create payment order for purchasing credits
router.post("/create-order", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { amount, quantity = 1 } = req.body;

    if (!amount || amount < 10) {
      return res.status(400).json({ error: "Minimum amount is ₹10" });
    }

    // Create Razorpay order
    const order = await createOrder(amount, userId, {
      quantity,
      type: "image_credits",
    });

    // Store order in database for tracking (optional - table may not exist)
    try {
      const { error: orderError } = await supabase
        .from("orders")
        .insert({
          userId,
          orderId: order.id,
          amount,
          quantity,
          status: "created",
          currency: "INR",
        })
        .select()
        .single();

      if (orderError) {
        console.warn("Orders table not found or error storing order (optional):", orderError.message);
        // Continue anyway, order is created in Razorpay
      }
    } catch (err) {
      console.warn("Orders table may not exist (optional):", err.message);
      // Continue anyway
    }

    return res.json({
      orderId: order.id,
      amount: order.amount / 100, // Convert from paise to INR
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID, // Frontend needs this
    });
  } catch (err) {
    console.error("Create order error:", err);
    return res.status(500).json({ error: err.message || "Failed to create order" });
  }
});

// Verify payment and add credits
router.post("/verify", verifyToken, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const { orderId, paymentId, signature, amount } = req.body;

    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({ error: "Missing payment details" });
    }

    // Verify payment signature
    const isValid = verifyPaymentSignature(orderId, paymentId, signature);
    if (!isValid) {
      return res.status(400).json({ error: "Invalid payment signature" });
    }

    // Get payment details from Razorpay
    const payment = await getPaymentDetails(paymentId);
    if (payment.status !== "captured" && payment.status !== "authorized") {
      return res.status(400).json({ error: `Payment not successful. Status: ${payment.status}` });
    }

    // Calculate credits (₹10 per image)
    const creditsToAdd = Math.floor((amount || payment.amount / 100) / 10);

    // Update user credits
    const { data: user, error: userError } = await supabase
      .from("users")
      .select("paidImages")
      .eq("id", userId)
      .single();

    if (userError) {
      throw new Error("Failed to fetch user");
    }

    const currentPaidImages = user?.paidImages || 0;
    const newPaidImages = currentPaidImages + creditsToAdd;

    const { error: updateError } = await supabase
      .from("users")
      .update({ paidImages: newPaidImages })
      .eq("id", userId);

    if (updateError) {
      throw new Error("Failed to update credits");
    }

    // Update order status (optional - table may not exist)
    try {
      await supabase
        .from("orders")
        .update({
          status: "completed",
          paymentId,
          creditsAdded: creditsToAdd,
        })
        .eq("orderId", orderId)
        .eq("userId", userId);
    } catch (err) {
      console.warn("Orders table may not exist (optional):", err.message);
      // Continue anyway
    }

    return res.json({
      success: true,
      creditsAdded: creditsToAdd,
      totalCredits: newPaidImages,
      message: `Successfully added ${creditsToAdd} image credits`,
    });
  } catch (err) {
    console.error("Payment verification error:", err);
    return res.status(500).json({ error: err.message || "Payment verification failed" });
  }
});

export default router;

