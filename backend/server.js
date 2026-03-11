require("dotenv").config();

const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");              // if you separated app.js
const startBusSimulation = require("./simulation/busSimulation");

// Redis (better from config/redis.js, but keeping simple here)
const { createClient } = require("redis");

const redis = createClient({
  url: "redis://localhost:6379",
});

redis.on("connect", () => console.log("✅ Redis connected"));
redis.on("error", (err) => console.error("❌ Redis error:", err));

(async () => {
  await redis.connect();
})();

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    credentials: true,
  },
});

// Start simulation
startBusSimulation(io);

server.listen(process.env.PORT || 3000, () => {
  console.log(`🚀 Backend running on http://localhost:${process.env.PORT || 3000}`);
});
