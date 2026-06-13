const mongoose = require('mongoose');
const roomSchema = new mongoose.Schema({
    roomId: { type: String, required: true, unique: true },
    capacity: { type: Number, required: true }
});
module.exports = mongoose.models.Room || mongoose.model('Room', roomSchema)