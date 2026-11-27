import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { getAssistantStatus, postAssistantChat } from '../controllers/assistantController.js';

const router = Router();

const assistantChatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many assistant requests from this network. Please try again later or contact support.',
  },
});

router.get('/status', getAssistantStatus);
router.post('/chat', assistantChatLimiter, postAssistantChat);

export default router;
