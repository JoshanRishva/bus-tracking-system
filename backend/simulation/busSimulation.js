const db = require("../config/db");
const { redis, isRedisAvailable } = require("../config/redis");

const UPDATE_INTERVAL = 2000; // ms per tick

// Speed constants — degrees per tick (2s interval)
// 20 km/h → 20 / 3.6 / 111000 * 2 = ~0.0001 deg/tick
// 60 km/h → 60 / 3.6 / 111000 * 2 = ~0.0003 deg/tick
const MIN_SPEED     = 0.0001;
const MAX_SPEED     = 0.0003;
const ACCELERATION  = 0.00002;
const SLOW_DISTANCE = 0.002;
const HALT_SECONDS  = 8;

// ETA smoothing — blend weight applied on every waypoint arrival
// Formula: new_eta = old_eta * (1 - ETA_ALPHA) + raw_eta * ETA_ALPHA
// 0.3 = 70% old value + 30% fresh calculation → smooth, no sudden jumps
const ETA_ALPHA = 0.3;

// ─── Helpers ─────────────────────────────────────────────────────────────────

function distance(a, b) {
  const latDiff = b.lat - a.lat;
  const lngDiff = b.lng - a.lng;
  return Math.sqrt(latDiff * latDiff + lngDiff * lngDiff);
}

function moveTowards(current, target, step) {
  const latDiff = target.lat - current.lat;
  const lngDiff = target.lng - current.lng;
  const dist    = Math.sqrt(latDiff * latDiff + lngDiff * lngDiff);

  if (dist <= step) {
    return { lat: target.lat, lng: target.lng, reached: true };
  }

  const ratio = step / dist;
  return {
    lat:     current.lat + latDiff * ratio,
    lng:     current.lng + lngDiff * ratio,
    reached: false,
  };
}

// ─── Convert degrees/tick → km/h ─────────────────────────────────────────────
function degreesPerTickToKmh(degPerTick) {
  const degreesPerSecond = degPerTick / (UPDATE_INTERVAL / 1000);
  return degreesPerSecond * 111000 * 3.6;
}

// ─── Raw ETA: seconds from current position to next isStop:true point ────────
function calcRawEtaSeconds(busLat, busLng, polyline, nextIndex, speedDegPerTick) {
  if (speedDegPerTick <= 0) return 0;

  // Distance: current position → immediate next polyline point
  let dist = distance(
    { lat: busLat, lng: busLng },
    { lat: polyline[nextIndex].lat, lng: polyline[nextIndex].lng }
  );

  // Walk forward from nextIndex until we hit an isStop:true point
  for (let i = nextIndex; i < polyline.length; i++) {
    if (polyline[i].isStop) break;

    const nextPt = polyline[(i + 1) % polyline.length];
    dist += distance(
      { lat: polyline[i].lat, lng: polyline[i].lng },
      { lat: nextPt.lat,      lng: nextPt.lng       }
    );

    if (nextPt.isStop) break;
  }

  const degreesPerSecond = speedDegPerTick / (UPDATE_INTERVAL / 1000);
  return degreesPerSecond > 0 ? Math.round(dist / degreesPerSecond) : 0;
}

// ─── Find the next stop ahead in polyline from a given index ─────────────────
function findNextStop(polyline, fromIndex) {
  for (let i = 1; i < polyline.length; i++) {
    const pt = polyline[(fromIndex + i) % polyline.length];
    if (pt.isStop) {
      return {
        name: pt.stopName || "--",
        id:   pt.stopId?.toString() || null,
      };
    }
  }
  return { name: "--", id: null };
}

// ─── MAIN SIMULATION ─────────────────────────────────────────────────────────

async function startBusSimulation(io) {
  console.log("\n🚌 ===== BUS SIMULATION STARTED =====\n");

  setInterval(async () => {
    try {
      if (!isRedisAvailable()) {
        console.log("⚠️  Redis offline — simulation paused");
        return;
      }

      const keys = await redis.keys("bus:*");
      if (!keys.length) return;

      for (const key of keys) {
        const b = await redis.hgetall(key);
        if (!b || !b.id) continue;

        // ── READ from Redis — clamp speed to valid range ──────────────────
        // Prevents stale/corrupt Redis values from emitting wrong km/h
        const rawSpeed     = Number(b.speed) || MIN_SPEED;
        const clampedSpeed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, rawSpeed));

        const bus = {
          id:              Number(b.id),
          city_id:         Number(b.city_id),
          route_id:        Number(b.route_id),
          lat:             Number(b.lat),
          lng:             Number(b.lng),
          speed:           clampedSpeed,           // degrees/tick — clamped
          pathIndex:       Number(b.pathIndex) || 0,
          eta:             Number(b.eta) || 0,     // seconds — smoothed
          halted:          Number(b.halted) || 0,
          halt_until:      Number(b.haltUntil) || 0,
          currentStopName: b.currentStopName || "--",
          nextStopName:    b.nextStopName || "--",
          lastStopId:      b.lastStopId || null,
          nextStopId:      b.nextStopId || null,
        };

        const polylineJson = await redis.get(`route:polyline:${bus.route_id}`);
        if (!polylineJson) {
          console.warn(`⚠️  [Bus ${bus.id}] No polyline found for route ${bus.route_id}`);
          continue;
        }

        const polyline = JSON.parse(polylineJson);
        if (polyline.length < 2) {
          console.warn(`⚠️  [Bus ${bus.id}] Polyline too short (${polyline.length} points)`);
          continue;
        }

        const now = Date.now();

        // ── HALT HANDLING ─────────────────────────────────────────────────
        if (bus.halted && now < bus.halt_until) {
          const remainingSec = Math.round((bus.halt_until - now) / 1000);

          console.log(
            `🛑 [Bus ${bus.id}] HALTED at stop` +
            ` | Current: "${bus.currentStopName}"` +
            ` | Next stop: "${bus.nextStopName}" (id: ${bus.nextStopId || "?"})` +
            ` | ETA to next: ${bus.eta}s` +
            ` | Resuming in: ${remainingSec}s`
          );

          io.to(`city:${bus.city_id}`).emit("bus:update", {
            id:          bus.id,
            city_id:     bus.city_id,
            route_id:    bus.route_id,
            halted:      1,
            eta:         bus.eta,
            speed:       0,
            pathIndex:   bus.pathIndex,
            currentStop: bus.currentStopName,
            nextStop:    bus.nextStopName,
            lat:         bus.lat,
            lng:         bus.lng,
          });
          continue;
        }

        // ── HALT EXPIRED — resume movement ────────────────────────────────
        if (bus.halted && now >= bus.halt_until) {
          bus.halted     = 0;
          bus.halt_until = 0;

          // Fresh ETA on departure — no blending, clean start
          const departNextIndex = (bus.pathIndex + 1) % polyline.length;
          bus.eta = calcRawEtaSeconds(
            bus.lat, bus.lng, polyline, departNextIndex, bus.speed
          );

          console.log(
            `\n🟢 [Bus ${bus.id}] DEPARTED` +
            ` | From: "${bus.currentStopName}"` +
            ` | Heading to: "${bus.nextStopName}" (id: ${bus.nextStopId || "?"})` +
            ` | Fresh ETA: ${bus.eta}s (${Math.round(bus.eta / 60)}m ${bus.eta % 60}s)\n`
          );
        }

        // ── MOVEMENT ──────────────────────────────────────────────────────
        const prevPathIndex = bus.pathIndex; // used to detect waypoint arrival
        const nextIndex     = (bus.pathIndex + 1) % polyline.length;
        const target        = polyline[nextIndex];

        const dist = distance(
          { lat: bus.lat, lng: bus.lng },
          { lat: target.lat, lng: target.lng }
        );

        // Speed control — decelerate near waypoint, accelerate on open road
        if (dist < SLOW_DISTANCE) {
          bus.speed = Math.max(MIN_SPEED, dist * 0.5);
        } else {
          bus.speed = Math.min(MAX_SPEED, bus.speed + ACCELERATION);
        }

        const speedKmh = degreesPerTickToKmh(bus.speed);

        // ── SMOOTH ETA ────────────────────────────────────────────────────
        // Between waypoints → simply count down by one tick (2 seconds).
        // This keeps ETA ticking smoothly without recalculating every tick.
        bus.eta = Math.max(0, bus.eta - (UPDATE_INTERVAL / 1000));

        // ── MOVE ──────────────────────────────────────────────────────────
        const newPos = moveTowards(
          { lat: bus.lat, lng: bus.lng },
          target,
          bus.speed
        );

        bus.lat = newPos.lat;
        bus.lng = newPos.lng;

        // ── REACHED WAYPOINT ──────────────────────────────────────────────
        // pathIndex advances only when moveTowards confirms arrival.
        // No dist < DIST_THRESHOLD here — that caused false halts at
        // non-stop waypoints that happened to be close together.
        if (newPos.reached) {
          bus.lat       = target.lat;
          bus.lng       = target.lng;
          bus.pathIndex = nextIndex;

          // Recalculate ETA from this new position, then blend with
          // the existing countdown value using EMA to avoid sudden jumps
          const rawEta = calcRawEtaSeconds(
            bus.lat, bus.lng,
            polyline,
            (bus.pathIndex + 1) % polyline.length,
            bus.speed
          );

          const oldEta = bus.eta;

          // First-ever calculation (eta was 0) → use raw directly, no blend
          bus.eta = oldEta > 0
            ? Math.round(oldEta * (1 - ETA_ALPHA) + rawEta * ETA_ALPHA)
            : rawEta;

          const isRealStop = target.isStop;

          console.log(
            `📍 [Bus ${bus.id}] Waypoint [${bus.pathIndex}/${polyline.length - 1}]` +
            ` ${isRealStop ? "🚏 STOP" : "· road"}` +
            ` | Speed: ${speedKmh.toFixed(1)} km/h` +
            ` | ETA raw: ${rawEta}s → smoothed: ${bus.eta}s` +
            ` | Next stop: "${bus.nextStopName}" (id: ${bus.nextStopId || "?"})`
          );

          // ── HALT ONLY AT REAL STOPS (isStop === true) ──────────────────
          if (isRealStop) {
            bus.halted          = 1;
            bus.halt_until      = now + HALT_SECONDS * 1000;
            bus.currentStopName = target.stopName || "--";
            bus.lastStopId      = target.stopId?.toString() || null;

            // Look ahead to find the next stop
            const next       = findNextStop(polyline, bus.pathIndex);
            bus.nextStopName = next.name;
            bus.nextStopId   = next.id;

            // ETA now resets to time from this stop to the NEXT stop
            const etaToNext = calcRawEtaSeconds(
              bus.lat, bus.lng,
              polyline,
              (bus.pathIndex + 1) % polyline.length,
              bus.speed
            );
            bus.eta = etaToNext;

            console.log(
              `\n🚏 ================================\n` +
              `   Bus        : ${bus.id}\n` +
              `   Arrived at : "${bus.currentStopName}" (id: ${bus.lastStopId || "?"})\n` +
              `   Next stop  : "${bus.nextStopName}" (id: ${bus.nextStopId || "?"})\n` +
              `   ETA there  : ${bus.eta}s (${Math.round(bus.eta / 60)}m ${bus.eta % 60}s)\n` +
              `   Halting for: ${HALT_SECONDS}s\n` +
              `   Path index : ${bus.pathIndex} / ${polyline.length - 1}\n` +
              `================================\n`
            );
          }
        }

        // ── SAVE TO REDIS ─────────────────────────────────────────────────
        await redis.hset(`bus:${bus.id}`, {
          id:              bus.id.toString(),
          city_id:         bus.city_id.toString(),
          route_id:        bus.route_id.toString(),
          lat:             bus.lat.toString(),
          lng:             bus.lng.toString(),
          speed:           bus.speed.toString(),
          pathIndex:       bus.pathIndex.toString(),
          eta:             bus.eta.toString(),
          halted:          bus.halted.toString(),
          haltUntil:       bus.halt_until.toString(),
          currentStopName: bus.currentStopName,
          nextStopName:    bus.nextStopName,
          lastStopId:      bus.lastStopId || "",
          nextStopId:      bus.nextStopId || "",
        });

        // ── DB UPDATE ─────────────────────────────────────────────────────
        await db.query(
          `UPDATE bus_live_locations
           SET location = ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography,
               speed_kmh = $3,
               last_stop_id = $4,
               next_stop_id = $5,
               updated_at = NOW()
           WHERE bus_id = $6`,
          [
            bus.lng,
            bus.lat,
            speedKmh,
            bus.lastStopId || null,
            bus.nextStopId || null,
            bus.id,
          ]
        );

        // ── SOCKET EMIT ───────────────────────────────────────────────────
        // speed → km/h    (frontend formatSpeed: display as-is)
        // eta   → seconds (frontend formatETA: display as-is, no multiplication)
        io.to(`city:${bus.city_id}`).emit("bus:update", {
          id:          bus.id,
          city_id:     bus.city_id,
          route_id:    bus.route_id,
          halted:      bus.halted,
          eta:         bus.eta,
          speed:       Number(speedKmh.toFixed(1)),
          pathIndex:   bus.pathIndex,
          currentStop: bus.currentStopName,
          nextStop:    bus.nextStopName,
          lat:         bus.lat,
          lng:         bus.lng,
        });
      }
    } catch (err) {
      console.error("❌ Simulation error:", err.message);
    }
  }, UPDATE_INTERVAL);
}

module.exports = startBusSimulation;