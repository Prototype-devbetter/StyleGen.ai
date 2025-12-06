import Razorpay from "razorpay";
import crypto from "crypto";

// Initialize Razorpay instance
let razorpayInstance = null;

export function getRazorpayInstance() {
  if (!razorpayInstance) {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      throw new Error("Razorpay keys not configured. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env");
    }

    razorpayInstance = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  }

  return razorpayInstance;
}

/**
 * Create a Razorpay order
 * @param {number} amount - Amount in INR (paise, so multiply by 100)
 * @param {string} userId - User ID for reference
 * @param {Object} notes - Additional notes/metadata
 * @returns {Promise<Object>} Razorpay order object
 */
export async function createOrder(amount, userId, notes = {}) {
  const razorpay = getRazorpayInstance();

  const options = {
    amount: amount * 100, // Convert to paise (₹10 = 1000 paise)
    currency: "INR",
    receipt: `receipt_${Date.now()}_${userId}`,
    notes: {
      userId,
      ...notes,
    },
  };

  try {
    const order = await razorpay.orders.create(options);
    return order;
  } catch (error) {
    console.error("Razorpay order creation error:", error);
    throw new Error(`Failed to create payment order: ${error.message}`);
  }
}

/**
 * Verify Razorpay payment signature
 * @param {string} orderId - Order ID
 * @param {string} paymentId - Payment ID
 * @param {string} signature - Payment signature from Razorpay
 * @returns {boolean} True if signature is valid
 */
export function verifyPaymentSignature(orderId, paymentId, signature) {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    throw new Error("RAZORPAY_KEY_SECRET not configured");
  }

  const payload = `${orderId}|${paymentId}`;
  const expectedSignature = crypto
    .createHmac("sha256", keySecret)
    .update(payload)
    .digest("hex");

  return expectedSignature === signature;
}

/**
 * Get payment details from Razorpay
 * @param {string} paymentId - Payment ID
 * @returns {Promise<Object>} Payment details
 */
export async function getPaymentDetails(paymentId) {
  const razorpay = getRazorpayInstance();
  try {
    const payment = await razorpay.payments.fetch(paymentId);
    return payment;
  } catch (error) {
    console.error("Error fetching payment details:", error);
    throw new Error(`Failed to fetch payment: ${error.message}`);
  }
}

