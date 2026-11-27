import { Router } from 'express';
import { createPublicBooking } from '../controllers/bookingController.js';
import { createRazorpayOrder, verifyRazorpayPayment } from '../controllers/razorpayController.js';
import { downloadBookingTicket } from '../controllers/ticketController.js';

const router = Router();
router.post('/', createPublicBooking);
router.post('/:bookingReference/payment-order', createRazorpayOrder);
router.post('/:bookingReference/verify-payment', verifyRazorpayPayment);
router.get('/:bookingReference/ticket', downloadBookingTicket);

export default router;
