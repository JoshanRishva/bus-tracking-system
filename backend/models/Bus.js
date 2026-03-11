const mongoose = require('mongoose');

const stopSchema = new mongoose.Schema({
  stopName: String,
  stopId: Number,
  latitude: Number,
  longitude: Number
});

const busSchema = new mongoose.Schema({
  busNumber: { type: String, required: true, unique: true },
  route: { type: String, required: true },
  capacity: { type: Number, default: 40 },
  stops: [stopSchema]
});

module.exports = mongoose.model('Bus', busSchema);
