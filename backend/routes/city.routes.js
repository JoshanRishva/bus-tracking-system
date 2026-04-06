const express = require("express");
const router = express.Router();
const pool = require("../config/db");

// routes/cities.js



// POST /api/cities/detect
router.post("/detect", async (req, res) => {
  try {
    const { lat, lng } = req.body;

    if (!lat || !lng) {
      return res.status(400).json({
        message: "Latitude and Longitude are required",
      });
    }

    const query = `
      SELECT 
        id,
        name,
        state,
        ROUND(
          (
            ST_Distance(
              location,
              ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
            ) / 1000.0
          )::numeric,
          2
        ) AS distance_km
      FROM public.cities
      WHERE location IS NOT NULL
        AND ST_DWithin(
          location,
          ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
          50000
        )
      ORDER BY location <-> ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography
      LIMIT 1;
    `;

    const { rows } = await pool.query(query, [lng, lat]);

    if (rows.length === 0) {
      return res.status(404).json({
        message: "No supported city found near your location",
      });
    }

    res.json({
      city: rows[0],
    });
  } catch (err) {
    console.error("City detect error:", err);
    res.status(500).json({
      message: "Server error",
    });
  }
});

module.exports = router;

router.get("/", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT id, name, state, country, is_active, created_at
      FROM cities
      ORDER BY name
    `);

    res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    console.error("Get cities error:", error.message);
    res.status(500).json({
      success: false,
      message: "Failed to fetch cities",
      error: error.message,
    });
  }
});




router.get("/city/:cityId", async (req, res) => {
  try {
    const { cityId } = req.params;

    const query = `
      SELECT
        b.id,
        b.city_id,
        b.route_id,
        b.bus_number,
        b.registration_number,
        b.status,
        bl.speed_kmh,
        bl.heading,
        bl.updated_at,
        ST_Y(bl.location::geometry) AS lat,
        ST_X(bl.location::geometry) AS lng,
        last_stop.stop_name AS "currentStop",
        next_stop.stop_name AS "nextStop"
      FROM public.buses b
      LEFT JOIN public.bus_live_locations bl
        ON bl.bus_id = b.id
       AND bl.city_id = b.city_id
      LEFT JOIN public.stops last_stop
        ON last_stop.id = bl.last_stop_id
      LEFT JOIN public.stops next_stop
        ON next_stop.id = bl.next_stop_id
      WHERE b.city_id = $1
      ORDER BY b.id;
    `;

    const { rows } = await pool.query(query, [cityId]);

    const data = rows.map((row) => ({
      ...row,
      lat: row.lat != null ? Number(row.lat) : null,
      lng: row.lng != null ? Number(row.lng) : null,
      eta: 0,
    }));

    res.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Failed to fetch city buses:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch city buses",
    });
  }
});


module.exports = router;