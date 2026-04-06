require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const limiter = require("./middleware/rateLimiter");
const pool = require("./config/db");
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());


// Rate limiter (apply to all API routes)
//app.use("/api", limiter);

// Routes
app.use("/api/routes", require("./routes/route.routes"));
app.use("/api/buses", require("./routes/bus.routes"));
app.use("/api/auth", require("./routes/auth.routes"));
app.use("/api/cities", require("./routes/city.routes"));

app.use("/api/chat", require("./routes/chat.routes"));
// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("🔥 Error:", err.stack);
  res.status(500).json({
    success: false,
    message: "Internal Server Error",
  });
});

module.exports = app;
