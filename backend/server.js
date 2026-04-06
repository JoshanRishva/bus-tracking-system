require("dotenv").config();

const http = require("http");
const { Server } = require("socket.io");
const app = require("./app");
const startBusSimulation = require("./simulation/busSimulation");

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


// ======================= ADD THIS BLOCK =======================
io.on("connection", (socket) => {
  console.log("🔌 Client connected:", socket.id);

  // Join city room
socket.on("joinCity", (cityId) => {
  if (!cityId) return;

  const id = Number(cityId);
  const roomName = `city:${id}`;
  socket.join(roomName);

  console.log(`📍 Socket ${socket.id} joined ${roomName} (type: ${typeof id})`);
});
  // Leave city room
  socket.on("leaveCity", (cityId) => {
    if (!cityId) return;

    const roomName = `city:${cityId}`;
    socket.leave(roomName);

    console.log(`🚪 Socket ${socket.id} left ${roomName}`);
  });

  socket.on("disconnect", () => {
    console.log("❌ Client disconnected:", socket.id);
  });
});
// =============================================================


// Start simulation
startBusSimulation(io);

server.listen(process.env.PORT || 3000, () => {
  console.log(`🚀 Backend running on http://localhost:${process.env.PORT || 3000}`);
});