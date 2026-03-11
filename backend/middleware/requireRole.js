// middleware/requireRole.js
module.exports = (...allowedRoles) => {
  return (req, res, next) => {
    // auth middleware must run before this
    if (!req.user || !req.user.role) {
      return res.status(401).json({ message: "Not authenticated" });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ message: "Forbidden: insufficient role" });
    }

    next();
  };
};