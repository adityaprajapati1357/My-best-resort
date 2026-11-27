import { Router } from 'express';
import { loginAdmin, getCurrentAdmin } from '../controllers/authController.js';
import { requireAdmin } from '../middleware/requireAdmin.js';

const router = Router();
router.post('/login', loginAdmin);
router.get('/me', requireAdmin, getCurrentAdmin);
export default router;
