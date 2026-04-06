const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const requireRole = require("../middleware/requireRole");
const auth = require("../middleware/auth");

// GET routes by city
router.get("/city/:cityId", async (req, res) => {
  try {
    const { cityId } = req.params;

    const result = await pool.query(
      `
      SELECT
        r.id,
        r.city_id,
        r.route_code,
        r.route_name,
        r.source_stop_id,
        src.stop_name AS source_stop_name,
        r.destination_stop_id,
        dest.stop_name AS destination_stop_name,
        r.total_distance_km,
        r.estimated_duration_min,
        r.is_active,
        r.created_at
      FROM routes r
      JOIN stops src ON src.id = r.source_stop_id
      JOIN stops dest ON dest.id = r.destination_stop_id
      WHERE r.city_id = $1
      ORDER BY r.route_code
      `,
      [cityId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get routes by city error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch routes",
      error: error.message,
    });
  }
});

// GET route by id
router.get("/:routeId", async (req, res) => {
  try {
    const { routeId } = req.params;

    const result = await pool.query(
      `
      SELECT
        r.id,
        r.city_id,
        r.route_code,
        r.route_name,
        r.source_stop_id,
        src.stop_name AS source_stop_name,
        r.destination_stop_id,
        dest.stop_name AS destination_stop_name,
        r.total_distance_km,
        r.estimated_duration_min,
        r.is_active,
        r.created_at
      FROM routes r
      JOIN stops src ON src.id = r.source_stop_id
      JOIN stops dest ON dest.id = r.destination_stop_id
      WHERE r.id = $1
      `,
      [routeId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Route not found",
      });
    }

    res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Get route by id error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch route",
      error: error.message,
    });
  }
});

// GET ordered stops of a route
router.get("/:routeId/stops", async (req, res) => {
  try {
    const { routeId } = req.params;

    const result = await pool.query(
      `
      SELECT
        rs.route_id,
        rs.stop_order,
        rs.distance_from_start_km,
        rs.expected_minutes_from_start,
        s.id AS stop_id,
        s.stop_name,
        s.locality,
        s.landmark,
        ST_X(s.location::geometry) AS longitude,
        ST_Y(s.location::geometry) AS latitude
      FROM route_stops rs
      JOIN stops s ON s.id = rs.stop_id
      WHERE rs.route_id = $1
      ORDER BY rs.stop_order
      `,
      [routeId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get route stops error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch route stops",
      error: error.message,
    });
  }
});

// SEARCH from -> to
router.post("/search", async (req, res) => {
  try {
    const { from, to, cityId } = req.body;

    if (!from || !to) {
      return res.status(400).json({
        success: false,
        message: "from and to fields are required",
      });
    }

    if (from.trim().toLowerCase() === to.trim().toLowerCase()) {
      return res.status(400).json({
        success: false,
        message: "from and to cannot be the same stop",
      });
    }

    const values = [from.trim(), to.trim()];
    let cityFilter = "";
    if (cityId) {
      cityFilter = "AND r.city_id = $3";
      values.push(cityId);
    }

    const result = await pool.query(
      `
      SELECT DISTINCT
        r.id AS route_id,
        r.route_code,
        r.route_name,
        b.id AS bus_id,
        b.bus_number,
        b.status,
        s_from.stop_name AS from_stop,
        s_to.stop_name AS to_stop,
        rs_from.stop_order AS from_order,
        rs_to.stop_order AS to_order
      FROM routes r
      JOIN route_stops rs_from ON r.id = rs_from.route_id
      JOIN route_stops rs_to   ON r.id = rs_to.route_id
      JOIN stops s_from ON s_from.id = rs_from.stop_id
      JOIN stops s_to   ON s_to.id = rs_to.stop_id
      JOIN buses b ON b.route_id = r.id
      WHERE LOWER(s_from.stop_name) = LOWER($1)
        AND LOWER(s_to.stop_name) = LOWER($2)
        AND rs_from.stop_order < rs_to.stop_order
        AND b.status = 'active'
        ${cityFilter}
      ORDER BY r.route_code, b.bus_number
      `,
      values
    );

    res.json({
      success: true,
      count: result.rows.length,
      data: result.rows,
    });
  } catch (error) {
    console.error("Route search error:", error.message);
    res.status(500).json({
      success: false,
      message: "Server error while searching routes",
      error: error.message,
    });
  }
});


module.exports = router;