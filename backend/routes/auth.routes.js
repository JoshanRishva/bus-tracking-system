const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/db");
const redis = require("../config/redis");
const auth = require("../middleware/auth"); // cookie-based auth middleware
const router = express.Router();

const JWT_SECRET = process.env.JWT_SECRET || "super_secret_key_change_me";
const COOKIE_NAME = "token";

// helper
function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: false, // ✅ set true only in HTTPS production
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
  });
}

// Register
router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "Name, email, password required" });
    }

    const [existing] = await db.query("SELECT id FROM users WHERE email=?", [email]);
    if (existing.length) {
      return res.status(409).json({ message: "Email already exists" });
    }

    const hashed = await bcrypt.hash(password, 10);

    // ✅ IMPORTANT: don't allow client to set role directly
    const role = "passenger";

    const [result] = await db.query(
      "INSERT INTO users (name, email, password, role) VALUES (?,?,?,?)",
      [name, email, hashed, role]
    );

    const token = jwt.sign(
      { id: result.insertId, email, role },
      JWT_SECRET,
      { expiresIn: "7d" } // ✅ better for dev
    );

    setAuthCookie(res, token);

    res.status(201).json({
      message: "User registered",
      user: { id: result.insertId, name, email, role }
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: "Register failed" });
  }
});

// Login

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    const [rows] = await db.query("SELECT * FROM users WHERE email=?", [email]);
    if (!rows.length) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password);
    if (!ok) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: "7d" }
    );

    setAuthCookie(res, token);

    res.json({
      message: "Login successful",
      user: { id: user.id, name: user.name, email: user.email, role: user.role }
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: "Login failed" });
  }
  
});

// ✅ Current user (session restore)
router.get("/me", auth, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, name, email, role FROM users WHERE id=?",
      [req.user.id]
    );

    if (!rows.length) return res.status(404).json({ message: "User not found" });

    res.json({ user: rows[0] });
  } catch (e) {
    console.error(e);
    res.status(500).json({ message: "Failed to fetch user" });
  }
});

// ✅ Logout (real logout with cookies)
router.post("/logout", (req, res) => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: false
  });
  res.json({ message: "Logged out" });
});

// (keep this as-is)
router.get("/redis/buses", async (req, res) => {
  try {
    const keys = await redis.keys("bus:*");

    const buses = [];
    for (const key of keys) {
      const data = await redis.hGetAll(key);
      buses.push({ key, data });
    }

    res.json({
      success: true,
      count: keys.length,
      buses
    });
  } catch (err) {
    console.error("Redis bus fetch error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;