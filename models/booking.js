const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roomId: { type: String, required: true },
    date: { type: String, required: true }, // YYYY-MM-DD format
    startTime: { type: String, required: true },
    endTime: { type: String, required: true }, // HH:MM format
    attendees: { type: Number, required: true },
    purpose: { type: String, required: true },
    status: { type: String, enum: ['CONFIRMED', 'WAITLISTED', 'CANCELLED'], default: 'CONFIRMED' },
    seriesId: { type: String, default: null },
    queuePosition: { type: Number, default: null },
    durationMinutes: { type: Number, required: true },
    idempotencyKey: { type: String, default: null }
}, { timestamps: true });


bookingSchema.index({ roomId: 1, date: 1, startTime: 1, status: 1 }, {
    unique: true,
    partialFilterExpression: { status: 'CONFIRMED' }
});

module.exports = mongoose.models.Booking || mongoose.model('Booking', bookingSchema);