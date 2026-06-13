const Booking = require('../models/booking');
const Room = require('../models/room');

// Helper to convert time strings "HH:MM" into total minutes from midnight
const timeToMinutes = (timeStr) => {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
};


const getMondayDateStr = (dateStr) => {
    const d = new Date(dateStr);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff)).toISOString().split('T')[0];
};

exports.createBooking = async (req, res, next) => {
    try {
        const { roomId, date, startTime, endTime, attendees, purpose, recurrence, joinWaitlist } = req.body;
        const idempotencyKey = req.headers['idempotency-key'];
        const userId = req.user.id;


        if (idempotencyKey) {
            const existingIdempotent = await Booking.findOne({ idempotencyKey });
            if (existingIdempotent) {
                if (existingIdempotent.roomId === roomId && existingIdempotent.date === date && existingIdempotent.startTime === startTime) {
                    return res.json(existingIdempotent);
                } else {
                    return res.status(409).json({ error: "Idempotency key match found with conflicting payload definitions." });
                }
            }
        }

        // --- BASIC OPERATIONAL VALIDATIONS ---
        const startMin = timeToMinutes(startTime);
        const endMin = timeToMinutes(endTime);
        const duration = endMin - startMin;

        if (startMin < 540 || endMin > 1140) return res.status(400).json({ error: "Bookings must fall within working hours (09:00-19:00)." });
        if (duration < 30 || duration > 180) return res.status(400).json({ error: "Duration window must be between 30 minutes and 3 hours." });

        const room = await Room.findOne({ roomId });
        if (!room) return res.status(404).json({ error: "Selected room layout missing." });
        if (attendees > room.capacity) return res.status(400).json({ error: `Attendees exceed room capacity limit of ${room.capacity}.` });


        const activeTodayCount = await Booking.countDocuments({ userId, date, status: 'CONFIRMED' });
        if (activeTodayCount >= 2) return res.status(400).json({ error: "Maximum limit of 2 active bookings per user per day reached." });

        // --- BUILD TARGET RECURRENCE DATES ---
        let occurrences = [date];
        if (recurrence && recurrence.type === 'weekly') {
            const count = Math.min(Number(recurrence.count), 8);
            let baseDate = new Date(date);
            for (let i = 1; i < count; i++) {
                baseDate.setDate(baseDate.getDate() + 7);
                occurrences.push(baseDate.toISOString().split('T')[0]);
            }
        }

        // --- EXPAND AND CHECK FOR CONFLICTING OCCURRENCES ---
        let conflicts = [];
        for (const occDate of occurrences) {
            const overlap = await Booking.findOne({
                roomId,
                date: occDate,
                status: 'CONFIRMED',
                $or: [
                    { startTime: { $lt: endTime }, endTime: { $gt: startTime } }
                ]
            });
            if (overlap) conflicts.push(occDate);
        }

        if (conflicts.length > 0) {
            if (joinWaitlist && occurrences.length === 1) {
                // Handle waitlist generation flow
                const queuePos = await Booking.countDocuments({ roomId, date, status: 'WAITLISTED' }) + 1;
                const waitlistedBooking = await Booking.create({
                    userId, roomId, date, startTime, endTime, attendees, purpose,
                    status: 'WAITLISTED', queuePosition: queuePos, durationMinutes: duration, idempotencyKey
                });
                return res.status(201).json({ message: "Slot collision. Joined waitlist queue successfully.", booking: waitlistedBooking });
            }
            return res.status(409).json({ error: "Conflict detected on requested reservation block.", conflictingDates: conflicts });
        }

        // --- CREDIT BALANCING LEDGER VERIFICATION ---
        for (const occDate of occurrences) {
            const mondayStr = getMondayDateStr(occDate);
            const weeklyBookings = await Booking.find({ userId, status: 'CONFIRMED' });
            const totalDebited = weeklyBookings
                .filter(b => getMondayDateStr(b.date) === mondayStr)
                .reduce((acc, curr) => acc + curr.durationMinutes, 0);

            if (totalDebited + duration > 600) {
                return res.status(400).json({ error: `Insufficient weekly credit window for week starting ${mondayStr}. Available balance: ${600 - totalDebited} mins.` });
            }
        }

        // --- BULK COMMIT SAVES ---
        const seriesId = occurrences.length > 1 ? `SER-${Date.now()}` : null;
        const savedBookings = [];

        for (const occDate of occurrences) {
            const b = await Booking.create({
                userId, roomId, date: occDate, startTime, endTime, attendees, purpose,
                status: 'CONFIRMED', seriesId, durationMinutes: duration, idempotencyKey
            });
            savedBookings.push(b);
        }

        res.status(210).json({ message: "Reservation secured successfully.", bookings: savedBookings });
    } catch (error) { next(error); }
};

exports.cancelBooking = async (req, res, next) => {
    try {
        const { id } = req.params;
        const booking = await Booking.findById(id);
        if (!booking) return res.status(404).json({ error: "Booking target missing." });

        if (req.user.role !== 'admin' && booking.userId.toString() !== req.user.id) {
            return res.status(403).json({ error: "Unauthorized access operation denied." });
        }

        if (booking.status === 'CANCELLED') return res.status(400).json({ error: "Booking is already cancelled." });

        const bookingDateTime = new Date(`${booking.date}T${booking.startTime}:00`);
        if (new Date() > bookingDateTime) return res.status(400).json({ error: "Cancellation blocked. Event window has already commenced or passed." });

        booking.status = 'CANCELLED';
        await booking.save();

        // --- SKIP PROMOTION ENGINE TRIGGER ---
        const waitlistedItems = await Booking.find({ roomId: booking.roomId, date: booking.date, status: 'WAITLISTED' }).sort({ queuePosition: 1 });
        const freedStart = timeToMinutes(booking.startTime);
        const freedEnd = timeToMinutes(booking.endTime);

        for (const item of waitlistedItems) {
            const itemStart = timeToMinutes(item.startTime);
            const itemEnd = timeToMinutes(item.endTime);

            if (itemStart >= freedStart && itemEnd <= freedEnd) {
                item.status = 'CONFIRMED';
                item.queuePosition = null;
                await item.save();

                // Renumber the remainder elements in the queue line
                const remaining = await Booking.find({ roomId: booking.roomId, date: booking.date, status: 'WAITLISTED' }).sort({ queuePosition: 1 });
                for (let i = 0; i < remaining.length; i++) {
                    remaining[i].queuePosition = i + 1;
                    await remaining[i].save();
                }
                break; // Earliest chronological fit secured
            }
        }

        res.json({ message: "Booking cancelled, credit structures processed, and waitlists evaluated.", booking });
    } catch (error) { next(error); }
};

exports.getAvailability = async (req, res, next) => {
    try {
        const { date } = req.query;
        if (!date) return res.status(400).json({ error: "Query parameter 'date' required (YYYY-MM-DD)." });

        const rooms = ["Alpha", "Beta", "Gamma"];
        let result = {};

        for (const rId of rooms) {
            const confirmedBookings = await Booking.find({ roomId: rId, date, status: 'CONFIRMED' }).sort({ startTime: 1 });
            let availableSlots = [];
            let currentTimeline = timeToMinutes("09:00");

            for (const b of confirmedBookings) {
                const bStart = timeToMinutes(b.startTime);
                const bEnd = timeToMinutes(b.endTime);

                if (bStart > currentTimeline) {
                    availableSlots.push({
                        start: minutesToTime(currentTimeline),
                        end: minutesToTime(bStart)
                    });
                }
                currentTimeline = Math.max(currentTimeline, bEnd);
            }

            if (currentTimeline < timeToMinutes("19:00")) {
                availableSlots.push({
                    start: minutesToTime(currentTimeline),
                    end: minutesToTime(1140)
                });
            }
            result[rId] = availableSlots;
        }
        res.json(result);
    } catch (error) { next(error); }
};

const minutesToTime = (mins) => {
    const hrs = Math.floor(mins / 60).toString().padStart(2, '0');
    const m = (mins % 60).toString().padStart(2, '0');
    return `${hrs}:${m}`;
};