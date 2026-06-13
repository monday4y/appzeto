const express = require('express');
const router = express.Router();
const bookingController = require('../controllers/bookingController');
const authMiddleware = require('../middleware/auth');

router.use(authMiddleware); // All routes require JWT authentication validation

router.post('/', bookingController.createBooking);
router.patch('/:id/cancel', bookingController.cancelBooking);
router.get('/availability', bookingController.getAvailability);

// Explicit constraint: Block DELETE anywhere on bookings
router.all('/:id', (req, res) => {
    if (req.method === 'DELETE') return res.status(405).json({ error: "Method Not Allowed. DELETE is disabled." });
});

module.exports = router;