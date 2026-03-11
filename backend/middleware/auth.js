const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "super_secret_key_change_me";
const COOKIE_NAME = "token";

module.exports = function auth(req, res, next) {
  // Cookie-parser must be enabled in app.js before routes
  const token = req.cookies?.[COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    // decoded => { id, email, role, iat, exp }
    req.user = decoded;
    return next();
  } catch (err) {
    // Make error clear (helps debugging)
    if (err.name === "TokenExpiredError") {
      return res.status(401).json({ message: "Token expired" });
    }
    return res.status(401).json({ message: "Invalid token" });
  }
};