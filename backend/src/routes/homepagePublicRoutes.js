import { Router } from 'express';
import { getHomepageCards } from '../controllers/homepageCardController.js';

const router = Router();
router.get('/', getHomepageCards);
export default router;
