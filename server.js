require('dotenv').config();
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db'); // Uses the clean, centralized seeding connection helper

const app = express();

// --- GLOBAL MIDDLEWARE ---
app.use(cors());
app.use(express.json());

// --- DATABASE INITIALIZATION ---
// Establishes the connection and auto-seeds Alpha, Beta, and Gamma rooms if missing
connectDB();

// --- ROUTE MOUNTING ---
app.use('/api/auth', require('./routes/authRoutes'));       // Mounts registration & JWT login pipelines
app.use('/api/bookings', require('./routes/bookingRoutes'));   // Mounts core validations, waitlists, & credits

// --- HEALTH CHECK ENDPOINT ---
app.get('/api/health', (req, res) => {
    res.json({
        status: "online",
        timestamp: new Date().toISOString(),
        engine: "Appzeto Meeting Room Booking Platform"
    });
});

// --- CENTRALIZED ERROR INTERCEPTOR ---
// Catches structural validation breaks, overlap drops, and database failures cleanly
app.use((err, req, res, next) => {
    console.error("Centralized Error Interceptor Caught:", err.stack);

    // Gracefully handle MongoDB duplicate key errors (for parallel race condition safety)
    if (err.code === 11000) {
        return res.status(409).json({
            error: "Conflict Interruption",
            message: "The requested room has just been booked for this timeslot by a parallel request."
        });
    }

    res.status(500).json({
        error: "Internal Server Processing Interruption",
        message: err.message || "An unhandled execution error occurred."
    });
});

// --- ENGINE START ---
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log("server runnning")
});