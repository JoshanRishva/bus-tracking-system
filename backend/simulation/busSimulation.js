const db = require("../config/db");
const { redis, isRedisAvailable } = require("../config/redis");

const UPDATE_INTERVAL = 2000;   // 2 sec
const DIST_THRESHOLD = 0.0001;
const MIN_SPEED = 0.001;
const MAX_SPEED = 0.005;
const ACCELERATION = 0.0002;
const SLOW_DISTANCE = 0.01;
const HALT_SECONDS = 8;

let isWarmed = false;

// Move toward target
function moveTowards(current, target, step) {
  const latDiff = target.latitude - current.lat;
  const lngDiff = target.longitude - current.lng;

  return {
    lat: current.lat + Math.sign(latDiff) * Math.min(Math.abs(latDiff), step),
    lng: current.lng + Math.sign(lngDiff) * Math.min(Math.abs(lngDiff), step),
  };
}

// Distance between two points
function distance(current, target) {
  const latDiff = target.latitude - current.lat;
  const lngDiff = target.longitude - current.lng;
  return Math.sqrt(latDiff * latDiff + lngDiff * lngDiff);
}

// Cache all route stops in Redis
async function cacheStopsInRedis() {
  try {
    const [stopsRows] = await db.query(`
      SELECT route_id, stop_order, latitude, longitude, stop_name
      FROM stops
      ORDER BY route_id, stop_order
    `);

    const grouped = {};
    for (const stop of stopsRows) {
      if (!grouped[stop.route_id]) grouped[stop.route_id] = [];
      grouped[stop.route_id].push(stop);
    }

    for (const routeId in grouped) {
      await redis.set(`route:stops:${routeId}`, JSON.stringify(grouped[routeId]));
      console.log(`🟢 Stops cached for route ${routeId}`);
    }

    console.log("✅ All stops cached in Redis");
  } catch (err) {
    console.error("❌ Stop cache error:", err.message);
  }
}

// Warm active buses into Redis
async function warmBusesInRedis() {
  try {
    const [rows] = await db.query(`
      SELECT id, route_id, current_latitude, current_longitude, 
             current_stop_index, speed, eta_next_stop, halted, halt_until
      FROM buses
      WHERE status='active'
    `);

    if (!rows.length) {
      console.log("⚠ No active buses in DB");
      return;
    }

    for (const bus of rows) {
      await redis.hset(`bus:${bus.id}`, {
        id: bus.id.toString(),
        route_id: bus.route_id.toString(),
        lat: bus.current_latitude.toString(),
        lng: bus.current_longitude.toString(),
        speed: (bus.speed || MIN_SPEED).toString(),
        stopIndex: (bus.current_stop_index || 0).toString(),
        eta: (bus.eta_next_stop || 0).toString(),
        halted: bus.halted ? "1" : "0",
        haltUntil: (bus.halt_until || 0).toString(),
      });
      console.log(`🚌 Bus ${bus.id} cached in Redis`);
    }

    console.log("🔥 Bus cache warmed in Redis");
  } catch (err) {
    console.error("❌ Bus warmup error:", err.message);
  }
}

// Main simulation
async function startBusSimulation(io) {
  console.log("\n🚌 ================= BUS SIMULATION STARTED =================\n");

  setInterval(async () => {
    try {
      if (!isRedisAvailable()) {
        console.log("⚠ Redis offline – simulation paused");
        isWarmed = false;
        return;
      }

      // Re-warm Redis if just reconnected
      if (!isWarmed) {
        console.log("♻ Re-warming Redis after reconnect...");
        await cacheStopsInRedis();
        await warmBusesInRedis();
        isWarmed = true;
      }

      const keys = await redis.keys("bus:*");

      if (!keys.length) {
        console.log("⚠ Redis empty – no active buses");
        return;
      }

      console.log("\n🔁 ===== Tick =====", new Date().toLocaleTimeString(), "=====");

      for (const key of keys) {
        const b = await redis.hgetall(key);

        if (!b || !b.id) {
          console.log("⚠ Invalid bus entry in Redis:", key);
          continue;
        }

        const bus = {
          id: Number(b.id),
          route_id: Number(b.route_id),
          current_latitude: Number(b.lat),
          current_longitude: Number(b.lng),
          speed: Number(b.speed) || MIN_SPEED,
          current_stop_index: Number(b.stopIndex),
          eta_next_stop: Number(b.eta),
          halted: Number(b.halted),
          halt_until: Number(b.haltUntil),
        };

        // Fetch stops for this route
        let stops = await redis.get(`route:stops:${bus.route_id}`);
        if (!stops) {
          console.log(`⚠ No stops found in Redis for route ${bus.route_id}`);
          continue;
        }
        stops = JSON.parse(stops);

        const now = Date.now();

        if (bus.halted && now < bus.halt_until) {
          console.log(`⏸ Bus ${bus.id} halted, ${Math.ceil((bus.halt_until - now)/1000)}s remaining`);
          continue;
        }

        if (bus.halted && now >= bus.halt_until) {
          bus.halted = 0;
          bus.halt_until = 0;
          console.log(`▶ Bus ${bus.id} resumed`);
        }

        // Determine next stop
        const currentIndex = bus.current_stop_index;
        const nextIndex = (currentIndex + 1) % stops.length;
        const target = stops[nextIndex];

        const dist = distance({ lat: bus.current_latitude, lng: bus.current_longitude }, target);

        if (dist < SLOW_DISTANCE) {
          bus.speed = Math.max(MIN_SPEED, dist * 0.5);
        } else {
          bus.speed = Math.min(MAX_SPEED, bus.speed + ACCELERATION);
        }

        bus.eta_next_stop = bus.speed > 0 ? dist / bus.speed : 0;

        const newPos = moveTowards({ lat: bus.current_latitude, lng: bus.current_longitude }, target, bus.speed);

        const distAfter = distance(newPos, target);

        if (distAfter < DIST_THRESHOLD) {
          bus.current_latitude = target.latitude;
          bus.current_longitude = target.longitude;
          bus.current_stop_index = nextIndex;
          bus.halted = 1;
          bus.halt_until = now + HALT_SECONDS * 1000;
          console.log(`🛑 Bus ${bus.id} reached stop "${target.stop_name}"`);
        } else {
          bus.current_latitude = newPos.lat;
          bus.current_longitude = newPos.lng;
          console.log(`🚌 Bus ${bus.id} moving → ${target.stop_name}`);
          console.log(`   📍 ${bus.current_latitude.toFixed(6)}, ${bus.current_longitude.toFixed(6)} | 🚀 Speed: ${bus.speed.toFixed(5)} | ⏱ ETA: ${bus.eta_next_stop.toFixed(2)}s`);
        }

        // Save live state to Redis
        await redis.hset(`bus:${bus.id}`, {
          id: bus.id.toString(),
          route_id: bus.route_id.toString(),
          lat: bus.current_latitude.toString(),
          lng: bus.current_longitude.toString(),
          speed: bus.speed.toString(),
          stopIndex: bus.current_stop_index.toString(),
          eta: bus.eta_next_stop.toString(),
          halted: bus.halted.toString(),
          haltUntil: bus.halt_until.toString(),
        });

        // Persist to DB
        await db.query(
          `UPDATE buses 
           SET current_latitude=?, current_longitude=?, current_stop_index=?, 
               speed=?, eta_next_stop=?, halted=?, halt_until=? 
           WHERE id=?`,
          [
            bus.current_latitude,
            bus.current_longitude,
            bus.current_stop_index,
            bus.speed,
            bus.eta_next_stop,
            bus.halted,
            bus.halt_until,
            bus.id
          ]
        );

        // Emit live update to frontend

        const currentStopName = stops[currentIndex]?.stop_name || "--";
const nextStopName = target?.stop_name || "--";
        io.emit("bus:update", {
  id: bus.id,
  route_id: bus.route_id,
  halted: bus.halted,
  eta: bus.eta_next_stop,
  speed: bus.speed,
  stopIndex: bus.current_stop_index,
  currentStop: currentStopName,
  nextStop: nextStopName,
  lat: bus.current_latitude,
  lng: bus.current_longitude,
});}
    } catch (err) {
      console.error("❌ Simulation error:", err.message);
    }
  }, UPDATE_INTERVAL);
}

module.exports = startBusSimulation;
