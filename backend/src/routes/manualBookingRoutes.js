import { Router } from 'express';
import { requireAdmin, requireRoles } from '../middleware/requireAdmin.js';
import { createManualBooking, downloadManualTicket, getManualBookings } from '../controllers/manualBookingController.js';

const router = Router();
router.use(requireAdmin, requireRoles('owner'));
router.get('/', getManualBookings);
router.post('/', createManualBooking);
router.get('/:id/ticket', downloadManualTicket);
export default router;
