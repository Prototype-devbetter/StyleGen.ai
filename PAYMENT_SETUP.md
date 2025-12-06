# Payment Setup Guide

## Razorpay Configuration

1. **Create a Razorpay Account**
   - Go to https://razorpay.com/
   - Sign up for an account
   - Complete KYC verification

2. **Get API Keys**
   - Go to Razorpay Dashboard → Settings → API Keys
   - Generate Test Keys (for development) or Live Keys (for production)
   - Copy the Key ID and Key Secret

3. **Add to .env file**
   ```env
   RAZORPAY_KEY_ID=your_key_id_here
   RAZORPAY_KEY_SECRET=your_key_secret_here
   ```

## Database Setup (Optional)

The payment system works without an `orders` table, but you can create one for better tracking:

```sql
CREATE TABLE orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  userId UUID NOT NULL REFERENCES users(id),
  orderId TEXT NOT NULL UNIQUE,
  paymentId TEXT,
  amount DECIMAL(10, 2) NOT NULL,
  quantity INTEGER DEFAULT 1,
  creditsAdded INTEGER,
  status TEXT NOT NULL DEFAULT 'created',
  currency TEXT DEFAULT 'INR',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_orders_user_id ON orders(userId);
CREATE INDEX idx_orders_order_id ON orders(orderId);
```

## Payment Flow

1. **User clicks "Buy Credits"** → Opens payment modal
2. **User selects amount** → Frontend calls `/api/payment/create-order`
3. **Backend creates Razorpay order** → Returns order details
4. **Razorpay checkout opens** → User completes payment
5. **Payment verified** → Frontend calls `/api/payment/verify`
6. **Credits added** → User can now generate images

## Pricing

- ₹10 per image generation
- First 2 images are free for all users
- After that, users need to purchase credits

## Credit Packages

- ₹100 = 10 images
- ₹250 = 25 images  
- ₹500 = 50 images (Best Value)
- ₹1000 = 100 images

## Testing

For testing, use Razorpay Test Mode:
- Test Card: 4111 1111 1111 1111
- CVV: Any 3 digits
- Expiry: Any future date
- OTP: Any 6 digits

## Security Notes

- Never expose `RAZORPAY_KEY_SECRET` in frontend code
- Always verify payment signatures on the backend
- Use HTTPS in production
- Keep Razorpay keys secure

