import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { supabase } from "../utils/supabase.js";   // ← FIXED

const router = express.Router();

// Signup
router.post("/signup", async (req, res) => {
  const { email, password, name } = req.body || {};
  if (!email || !password || !name) {
    return res.status(400).json({ error: "Missing name, email or password" });
  }

  try {
    const { data: existing } = await supabase
      .from("users")
      .select("id")
      .eq("email", email)
      .single();

    if (existing) {
      return res.status(400).json({ error: "User already exists" });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { data, error } = await supabase
      .from("users")
      .insert([{ email, passwordHash, freeImagesUsed: 0, name }])
      .select("id, email, name, avatarurl, freeImagesUsed")
      .single();

    if (error) throw error;

    const token = jwt.sign(
      { id: data.id, email: data.email },
      process.env.JWT_SECRET || "dev-secret-change-me"
    );

    const remainingFree = 2; // new users start with 2 free generations

    res.json({
      token,
      email: data.email,
      name: data.name || name,
      avatarUrl: data.avatarUrl || data.avatarurl || null,
      remainingFree,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Signup failed" });
  }
});

// Login
router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "Missing email or password" });
  }

  try {
    const { data: user, error } = await supabase
      .from("users")
      .select("id, email, passwordHash, freeImagesUsed, name, avatarurl")
      .eq("email", email)
      .single();

    if (error || !user) {
      return res.status(400).json({ error: "Invalid credentials" });
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      return res.status(400).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET || "dev-secret-change-me"
    );

    const remainingFree = Math.max(0, 2 - (user.freeImagesUsed || 0));

    res.json({
      token,
      email: user.email,
      name: user.name || null,
      avatarUrl: user.avatarUrl || user.avatarurl || null,
      remainingFree,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Login failed" });
  }
});

export default router;
