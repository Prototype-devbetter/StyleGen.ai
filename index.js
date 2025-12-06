// backend/index.js
import dotenv from "dotenv";
import fs from "fs";
import path from "path";

(async function main() {
  try {
    // --- find .env ---
    const envPath = path.resolve(process.cwd(), ".env");

    console.log("🧪 Checking .env file at:", envPath);
    console.log("🧪 File exists?", fs.existsSync(envPath));

    if (fs.existsSync(envPath)) {
      console.log("🧪 .env raw content:");
      console.log(fs.readFileSync(envPath, "utf8"));
    } else {
      console.warn("⚠️  .env file not found at project root.");
    }

    // --- load env ---
    dotenv.config({ path: envPath });

    // --- debug output ---
    console.log("🧪 DEBUG: ENV VALUES READ:", {
      SUPABASE_URL: process.env.SUPABASE_URL ? "✔" : "❌",
      SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY ? "✔" : "❌",
      SUPABASE_SERVICE_ROLE: process.env.SUPABASE_SERVICE_ROLE ? "✔" : "❌",
      JWT_SECRET: process.env.JWT_SECRET ? "✔" : "❌",
      GEMINI_API_KEY: process.env.GEMINI_API_KEY ? "✔" : "❌",
    });

    const required = [
      "SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE",
      "JWT_SECRET",
    ];

    const missing = required.filter((k) => !process.env[k] || process.env[k].trim() === "");
    if (missing.length > 0) {
      console.error("❌ Missing required environment variables:");
      missing.forEach((k) => console.error(`   - ${k}`));
      process.exit(1);
    }

    // dynamic imports
    const expressMod = await import("express");
    const corsMod = await import("cors");

    const express = expressMod.default;
    const cors = corsMod.default;

    // import routes
    const authRouterModule = await import("./routes/auth.js");
    const generateRouterModule = await import("./routes/generate.js");
    const paymentRouterModule = await import("./routes/payment.js");

    const authRouter = authRouterModule.default || authRouterModule;
    const generateRouter = generateRouterModule.default || generateRouterModule;
    const paymentRouter = paymentRouterModule.default || paymentRouterModule;

    // --- create app ---
    const app = express();

    app.use(cors());
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));

    // Serve uploads (including generated images) as static files
    const uploadsDir = path.join(process.cwd(), "uploads");
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }
    app.use("/uploads", express.static(uploadsDir));

    // --- mount routes ---
    app.use("/api/auth", authRouter);
    app.use("/api/generate", generateRouter);
    app.use("/api/payment", paymentRouter);

    // --- health route ---
    app.get("/", (req, res) => {
      res.json({
        status: "ok",
        message: "StyleGen backend running",
      });
    });

    const PORT = process.env.PORT || 5000;
    const HOST = process.env.HOST || "0.0.0.0"; // Listen on all network interfaces
    
    // Get local IP address for network access
    const os = await import("os");
    const networkInterfaces = os.default.networkInterfaces();
    let localIP = "localhost";
    
    // Find the first non-internal IPv4 address
    for (const interfaceName of Object.keys(networkInterfaces)) {
      const addresses = networkInterfaces[interfaceName];
      for (const addr of addresses || []) {
        if (addr.family === "IPv4" && !addr.internal) {
          localIP = addr.address;
          break;
        }
      }
      if (localIP !== "localhost") break;
    }
    
    app.listen(PORT, HOST, () => {
      console.log(`🚀 Backend running on port ${PORT}`);
      console.log(`📍 Local access: http://localhost:${PORT}`);
      if (localIP !== "localhost") {
        console.log(`🌐 Network access: http://${localIP}:${PORT}`);
        console.log(`   Use this URL on other devices on your network`);
      }
    });

  } catch (err) {
    console.error("Fatal error while starting backend:", err);
    process.exit(1);
  }
})();
