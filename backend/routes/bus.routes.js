const express = require('express');
const router = express.Router();
const pool = require('../config/db');


router.post('/add', async (req, res) => {
  try {
    const { route_id, current_latitude, current_longitude, current_stop_index, status } = req.body;

    const [result] = await pool.execute(
      `INSERT INTO buses (route_id, current_latitude, current_longitude, current_stop_index, status)
       VALUES (?, ?, ?, ?, ?)`,
      [route_id, current_latitude || null, current_longitude || null, current_stop_index || 0, status || 'active']
    );

    res.status(201).json({ message: "Bus added successfully", busId: result.insertId });
  } catch (err) {
    res.status(500).json({ message: "Failed to add bus", error: err.message });
  }
});
// Update (alter) bus details
router.put('/update/:id', async (req, res) => {
  try {
    const busId = req.params.id;
    const {
      route_id,
      current_latitude,
      current_longitude,
      current_stop_index,
      status
    } = req.body;

    const [result] = await pool.execute(
      `UPDATE buses 
       SET route_id = ?, 
           current_latitude = ?, 
           current_longitude = ?, 
           current_stop_index = ?, 
           status = ?
       WHERE id = ?`,
      [
        route_id,
        current_latitude ?? null,
        current_longitude ?? null,
        current_stop_index ?? 0,
        status ?? 'active',
        busId
      ]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Bus not found" });
    }

    res.json({ message: "Bus updated successfully" });
  } catch (err) {
    res.status(500).json({ message: "Failed to update bus", error: err.message });
  }
});
// Delete a bus
router.delete('/delete/:id', async (req, res) => {
  try {
    const busId = req.params.id;

    const [result] = await pool.execute(
      'DELETE FROM buses WHERE id = ?',
      [busId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Bus not found" });
    }

    res.json({ message: "Bus deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete bus", error: err.message });
  }
});




router.patch('/stop/:id', async (req, res) => {
  try {
    const [result] = await pool.execute(
      `UPDATE buses SET status = 'halted' WHERE id = ?`,
      [req.params.id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Bus not found' });
    }

    res.json({ message: 'Bus stopped successfully' });
  } catch (err) {
    res.status(500).json({ message: 'Failed to stop bus', error: err.message });
  }
});
router.get('/:id', async (req, res) => {
  try {
    const busId = req.params.id;

    const [rows] = await pool.execute(
      'SELECT * FROM buses WHERE id = ?',
      [busId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: 'Bus not found' });
    }

    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ message: 'Failed to fetch bus', error: err.message });
  }
});
module.exports = router;
