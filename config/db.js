const mongoose = require('mongoose');
const Room = require('../models/room');

const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        console.log("MongoDB Connection Established.");


        const roomCount = await Room.countDocuments();
        if (roomCount === 0) {
            await Room.insertMany([
                { roomId: "Alpha", capacity: 4 },
                { roomId: "Beta", capacity: 8 },
                { roomId: "Gamma", capacity: 15 }
            ]);
            console.log("Required meeting rooms (Alpha, Beta, Gamma) successfully seeded.");
        }
    } catch (err) {
        console.error("Database connection failure:", err.message);
        process.exit(1);
    }
};

module.exports = connectDB;