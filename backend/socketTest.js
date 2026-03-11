const { io } = require("socket.io-client");

const socket = io("http://localhost:5001");

socket.on("connect", () => {
  console.log("✅ Connected:", socket.id);

  // simulate user clicking "Track Bus 1"
  socket.emit("subscribe-bus", 1);
  console.log("📡 Subscribed to Bus 3");
});

socket.on("bus-update", (data) => {
  console.log("🚌 Live update:", data);
});
