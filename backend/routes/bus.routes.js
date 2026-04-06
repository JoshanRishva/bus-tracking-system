const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// ADD bus
router.post("/add", async (req, res) => {
  try {
    const {
      city_id,
      route_id,
      bus_number,
      registration_number,
      bus_type,
      capacity,
      status,
    } = req.body;

    if (!city_id || !route_id || !bus_number || !registration_number) {
      return res.status(400).json({
        success: false,
        message: "city_id, route_id, bus_number, and registration_number are required",
      });
    }

    const result = await pool.query(
      `
      INSERT INTO buses (
        city_id,
        route_id,
        bus_number,
        registration_number,
        bus_type,
        capacity,
        status
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id
      `,
      [
        city_id,
        route_id,
        bus_number,
        registration_number,
        bus_type || null,
        capacity || null,
        status || "active",
      ]
    );

    res.status(201).json({
      success: true,
      message: "Bus added successfully",
      busId: result.rows[0].id,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Failed to add bus",
      error: err.message,
    });
  }
});

// UPDATE bus
router.put("/update/:id", async (req, res) => {
  try {
    const busId = req.params.id;
    const {
      city_id,
      route_id,
      bus_number,
      registration_number,
      bus_type,
      capacity,
      status,
      is_active,
    } = req.body;

    const result = await pool.query(
      `
      UPDATE buses
      SET
        city_id = $1,
        route_id = $2,
        bus_number = $3,
        registration_number = $4,
        bus_type = $5,
        capacity = $6,
        status = $7,
        is_active = $8,
        updated_at = NOW()
      WHERE id = $9
      `,
      [
        city_id,
        route_id,
        bus_number,
        registration_number,
        bus_type ?? null,
        capacity ?? null,
        status ?? "active",
        is_active ?? true,
        busId,
      ]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Bus not found",
      });
    }

    res.json({
      success: true,
      message: "Bus updated successfully",
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Failed to update bus",
      error: err.message,
    });
  }
});

// DELETE bus
router.delete("/delete/:id", async (req, res) => {
  try {
    const busId = req.params.id;

    const result = await pool.query(
      `DELETE FROM buses WHERE id = $1`,
      [busId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Bus not found",
      });
    }

    res.json({
      success: true,
      message: "Bus deleted successfully",
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Failed to delete bus",
      error: err.message,
    });
  }
});

// CHANGE bus status to inactive/halted equivalent
router.patch("/stop/:id", async (req, res) => {
  try {
    const busId = req.params.id;

    const result = await pool.query(
      `UPDATE buses SET status = 'inactive', updated_at = NOW() WHERE id = $1`,
      [busId]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Bus not found",
      });
    }

    res.json({
      success: true,
      message: "Bus stopped successfully",
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Failed to stop bus",
      error: err.message,
    });
  }
});



// GET buses by city
router.get("/city/:cityId", async (req, res) => {
  try {
    const { cityId } = req.params;

    const result = await pool.query(
      `
      SELECT
        b.id,
        b.city_id,
        b.route_id,
        b.bus_number,
        b.registration_number,
        b.bus_type,
        b.capacity,
        b.status,
        b.is_active,
        b.created_at,
        b.updated_at,
        r.route_code,
        r.route_name,
        ST_Y(bl.location::geometry) AS lat,
        ST_X(bl.location::geometry) AS lng,
        bl.speed_kmh,
        s1.stop_name AS "currentStop",
        s2.stop_name AS "nextStop",
        0 AS eta
      FROM buses b
      JOIN routes r ON r.id = b.route_id
      LEFT JOIN bus_live_locations bl ON bl.bus_id = b.id
      LEFT JOIN stops s1 ON s1.id = bl.last_stop_id
      LEFT JOIN stops s2 ON s2.id = bl.next_stop_id
      WHERE b.city_id = $1 AND b.status = 'active'
      ORDER BY b.bus_number
      `,
      [cityId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get buses by city error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch buses by city",
      error: error.message,
    });
  }
});

// GET buses by route
router.get("/route/:routeId", async (req, res) => {
  try {
    const { routeId } = req.params;

    const result = await pool.query(
      `
      SELECT
        id,
        city_id,
        route_id,
        bus_number,
        registration_number,
        bus_type,
        capacity,
        status,
        is_active,
        created_at,
        updated_at
      FROM buses
      WHERE route_id = $1
      ORDER BY bus_number
      `,
      [routeId]
    );

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get buses by route error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch buses by route",
      error: error.message,
    });
  }
});

// GET bus by id
router.get("/:id", async (req, res) => {
  try {
    const busId = req.params.id;

    const result = await pool.query(
      `
      SELECT
        b.id,
        b.city_id,
        b.route_id,
        b.bus_number,
        b.registration_number,
        b.bus_type,
        b.capacity,
        b.status,
        b.is_active,
        b.created_at,
        b.updated_at,
        r.route_code,
        r.route_name,
        c.name AS city_name,
        c.state AS city_state
      FROM buses b
      JOIN routes r ON r.id = b.route_id
      JOIN cities c ON c.id = b.city_id
      WHERE b.id = $1
      `,
      [busId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Bus not found",
      });
    }

    res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch bus",
      error: err.message,
    });
  }
});

// GET live location of a bus
router.get("/:busId/live", async (req, res) => {
  try {
    const { busId } = req.params;

    const result = await pool.query(
      `
      SELECT
        bl.bus_id,
        bl.city_id,
        bl.route_id,
        ST_X(bl.location::geometry) AS longitude,
        ST_Y(bl.location::geometry) AS latitude,
        bl.speed_kmh,
        bl.heading,
        bl.updated_at,
        bl.last_stop_id,
        last_stop.stop_name AS last_stop_name,
        bl.next_stop_id,
        next_stop.stop_name AS next_stop_name
      FROM bus_live_locations bl
      LEFT JOIN stops last_stop ON last_stop.id = bl.last_stop_id
      LEFT JOIN stops next_stop ON next_stop.id = bl.next_stop_id
      WHERE bl.bus_id = $1
      `,
      [busId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Live location not found for this bus",
      });
    }

    res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    console.error("Get bus live location error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch live bus location",
      error: error.message,
    });
  }
});

//bookmarks

router.get("/city/:cityId/:userId", async (req, res) => {
  try {
    const { cityId, userId } = req.params;

    const result = await pool.query(`
      SELECT
        b.id,
        b.bus_number,
        b.route_id,
        b.status,

        -- 📍 Live location
        ST_Y(bl.location::geometry) AS lat,
        ST_X(bl.location::geometry) AS lng,
        bl.speed_kmh,

        -- ⭐ Bookmark flag
        CASE 
          WHEN bm.bus_id IS NOT NULL THEN true
          ELSE false
        END AS "isBookmarked"

      FROM buses b

      LEFT JOIN bus_live_locations bl 
        ON bl.bus_id = b.id

      LEFT JOIN bookmarks bm 
        ON bm.bus_id = b.id AND bm.user_id = $2

      WHERE b.city_id = $1 
        AND b.status = 'active'

      ORDER BY b.bus_number
    `, [cityId, userId]);

    res.json({
      success: true,
      data: result.rows,
    });

  } catch (error) {
    console.error("Get buses error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to fetch buses",
      error: error.message,
    });
  }
});

router.post("/bookmark", async (req, res) => {
  const { user_id, bus_id } = req.body;

  try {
    await pool.query(
      "INSERT INTO bookmarks (user_id, bus_id) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [user_id, bus_id]
    );

    res.json({ message: "Bus bookmarked" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get("/bookmarks/:userId", async (req, res) => {
  const { userId } = req.params;

const result = await pool.query(`
  SELECT bm.*, b.*
  FROM bookmarks bm
  LEFT JOIN buses b ON bm.bus_id = b.id
  WHERE bm.user_id = $1
`, [userId]);

  res.json(result.rows);
});

router.post("/bookmark/toggle", async (req, res) => {
  const { user_id, bus_id } = req.body;

  // ✅ validation
  if (!user_id || !bus_id) {
    return res.status(400).json({
      success: false,
      message: "user_id and bus_id are required",
    });
  }

  try {
    const result = await pool.query(`
      WITH deleted AS (
        DELETE FROM bookmarks
        WHERE user_id = $1 AND bus_id = $2
        RETURNING *
      )
      INSERT INTO bookmarks (user_id, bus_id)
      SELECT $1, $2
      WHERE NOT EXISTS (SELECT 1 FROM deleted)
      RETURNING *;
    `, [user_id, bus_id]);

    // ✅ If inserted → added
    if (result.rowCount > 0) {
      return res.json({
        success: true,
        action: "added",
        message: "Bookmark added",
      });
    }

    // ✅ If deleted → removed
    return res.json({
      success: true,
      action: "removed",
      message: "Bookmark removed",
    });

  } catch (err) {
    console.error("Toggle error:", err.message);

    res.status(500).json({
      success: false,
      message: "Toggle failed",
      error: err.message,
    });
  }
});
module.exports = router;