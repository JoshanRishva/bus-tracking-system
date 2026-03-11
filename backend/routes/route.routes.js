const express = require("express");
const router = express.Router();
const db = require("../config/db");
const { apiLimiter, strictLimiter } = require("../middleware/rateLimiter");
const requireRole=require("../middleware/requireRole")
const auth=require("../middleware/auth")

router.post("/search",auth,requireRole("operator","passenger"),async (req, res) => {
  try {
    const { from, to } = req.body;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "from and to fields are required",
      });
    }

    const query = `
      SELECT DISTINCT
        r.id AS route_id,
        r.route_name,
        b.id AS bus_id,
        b.status,
        s1.stop_name AS from_stop,
        s2.stop_name AS to_stop
      FROM routes r
      JOIN stops s1 ON r.id = s1.route_id
      JOIN stops s2 ON r.id = s2.route_id
      JOIN buses b ON b.route_id = r.id
      WHERE LOWER(s1.stop_name) = LOWER(?)
        AND LOWER(s2.stop_name) = LOWER(?)
        AND s1.stop_order < s2.stop_order
        AND b.status = 'active'
    `;

    const [rows] = await db.query(query, [from, to]);

    res.json({
      success: true,
      count: rows.length,
      data: rows,
    });
  } catch (error) {
    console.error("Route search error:", error);
    res.status(500).json({
      success: false,
      message: "Server error while searching routes",
    });
  }
});
router.get("/debug/redis-seed", async (req, res) => {
  await redis.hSet("bus:1", {
    id: 1,
    route_id: 1,
    lat: 12.9716,
    lng: 77.5946,
    speed: 0.002,
    stopIndex: 0,
    eta: 10,
    halted: 0,
    haltUntil: 0
  });

  res.json({ success: true });
});


router.get("/crash", (req, res) => {
  throw new Error("Test crash");
});


module.exports = router;
