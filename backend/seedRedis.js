require("dotenv").config();
const { Pool } = require("pg");
const Redis = require("ioredis");

const pool = new Pool({
  host:     process.env.PG_HOST     || "localhost",
  port:     process.env.PG_PORT     || 5432,
  user:     process.env.PG_USER     || "postgres",
  password: process.env.PG_PASSWORD,
  database: process.env.PG_DATABASE || "bus_tracking",
});

const redis = new Redis({ host: "127.0.0.1", port: 6379 });

// ── Fetch OSRM road polyline between stops ────────────────────────────────────
async function fetchOsrmPolyline(stops) {
  const coords = stops.map((s) => `${s.longitude},${s.latitude}`).join(";");
  const url = `http://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`;

  console.log(`  🌐 OSRM URL: ${url}`);

  const res  = await fetch(url);
  const data = await res.json();

  if (!data.routes || !data.routes[0]) {
    throw new Error(`OSRM returned no route: ${JSON.stringify(data)}`);
  }

  return data.routes[0].geometry.coordinates.map(([lng, lat]) => ({
    lat,
    lng,
    isStop:   false,
    stopName: null,
    stopId:   null,
  }));
}

// ── Mark nearest polyline point for each stop ─────────────────────────────────
function markStops(polyline, stops) {
  for (const stop of stops) {
    let minDist = Infinity;
    let minIdx  = 0;

    for (let i = 0; i < polyline.length; i++) {
      const dLat = polyline[i].lat - stop.latitude;
      const dLng = polyline[i].lng - stop.longitude;
      const dist = Math.sqrt(dLat * dLat + dLng * dLng);
      if (dist < minDist) {
        minDist = dist;
        minIdx  = i;
      }
    }

    polyline[minIdx].isStop   = true;
    polyline[minIdx].stopName = stop.stop_name;
    polyline[minIdx].stopId   = stop.stop_id;
  }

  return polyline;
}

async function seed() {
  console.log("🚀 Starting Redis seed...\n");

  // ── Step 1: Find all route:stops:* keys in Redis ──────────────────────────
  const stopKeys = await redis.keys("route:stops:*");
  console.log(`📦 Found stop keys in Redis: ${stopKeys.join(", ")}`);

  if (!stopKeys.length) {
    console.error("❌ No route:stops:* keys found in Redis. Cannot seed polylines.");
    process.exit(1);
  }

  // ── Step 2: For each route fetch OSRM polyline and store it ──────────────
  for (const key of stopKeys) {
    const routeId = key.split(":")[2];
    console.log(`\n📍 Processing route ${routeId}...`);

    const raw   = await redis.get(key);
    const stops = JSON.parse(raw);

    console.log(`  ✅ Found ${stops.length} stops:`);
    stops.forEach((s) =>
      console.log(`     Stop ${s.stop_order}: "${s.stop_name}" (${s.latitude}, ${s.longitude})`)
    );

    if (stops.length < 2) {
      console.warn(`  ⚠️  Less than 2 stops — skipping`);
      continue;
    }

    // Fetch road polyline from OSRM
    let polyline;
    try {
      polyline = await fetchOsrmPolyline(stops);
      console.log(`  ✅ OSRM returned ${polyline.length} road points`);
    } catch (err) {
      console.error(`  ❌ OSRM failed:`, err.message);
      continue;
    }

    // Mark stops on polyline
    polyline = markStops(polyline, stops);
    const markedCount = polyline.filter((p) => p.isStop).length;
    console.log(`  ✅ Marked ${markedCount} stops on polyline`);

    // Save as route:polyline:X
    await redis.set(`route:polyline:${routeId}`, JSON.stringify(polyline));
    console.log(`  ✅ Saved route:polyline:${routeId} to Redis`);
  }

  // ── Step 3: Seed buses from PostgreSQL ───────────────────────────────────
  console.log(`\n🚌 Seeding buses...`);

  const busResult = await pool.query(`
    SELECT id, city_id, route_id FROM buses WHERE status = 'active'
  `);

  console.log(`  Found ${busResult.rows.length} active buses`);
 
  // Group buses by route
  const busesByRoute = {};
  for (const bus of busResult.rows) {
    if (!busesByRoute[bus.route_id]) busesByRoute[bus.route_id] = [];
    busesByRoute[bus.route_id].push(bus);
  }

  for (const [routeId, buses] of Object.entries(busesByRoute)) {
    // Get the polyline we just saved
    const polylineRaw = await redis.get(`route:polyline:${routeId}`);
    if (!polylineRaw) {
      console.warn(`  ⚠️  No polyline for route ${routeId}`);
      continue;
    }

    const polyline = JSON.parse(polylineRaw);

    // Find indexes of all stop points in polyline
    const stopIndexes = [];
    for (let i = 0; i < polyline.length; i++) {
      if (polyline[i].isStop) stopIndexes.push(i);
    }

    console.log(`  Route ${routeId}: ${stopIndexes.length} stops at indexes: ${stopIndexes.join(", ")}`);

    // Assign each bus to a different stop index
   for (let i = 0; i < buses.length; i++) {
  const bus     = buses[i];
  const stopIdx = stopIndexes[i % stopIndexes.length];
  const point   = polyline[stopIdx];

  // Find next stop index
  const nextStopArrayIndex = (i + 1) % stopIndexes.length;
  const nextStopIdx        = stopIndexes[nextStopArrayIndex];
  const nextPoint          = polyline[nextStopIdx];

  await redis.hset(`bus:${bus.id}`, {
    id:              bus.id.toString(),
    city_id:         bus.city_id.toString(),
    route_id:        bus.route_id.toString(),
    lat:             point.lat.toString(),
    lng:             point.lng.toString(),
    speed:           "0.0001",
    pathIndex:       stopIdx.toString(),
    eta:             "0",
    halted:          "0",
    haltUntil:       "0",
    currentStopName: point.stopName   || "--",
    nextStopName:    nextPoint.stopName || "--",
    lastStopId:      point.stopId?.toString()     || "",
    nextStopId:      nextPoint.stopId?.toString() || "",
  });

  console.log(`  ✅ Bus ${bus.id} → route:${routeId} pathIndex:${stopIdx} current:"${point.stopName}" next:"${nextPoint.stopName}"`);
}

      
  }

  console.log("\n🎉 Done! Now restart your backend with: npm start");
  redis.disconnect();
  await pool.end();
}

seed().catch((err) => {
  console.error("❌ Seed failed:", err.message);
  process.exit(1);
});