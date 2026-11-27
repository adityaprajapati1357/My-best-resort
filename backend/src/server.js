import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { pool } from './config/db.js';
import listingRoutes from './routes/listingRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import authRoutes from './routes/authRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import homepagePublicRoutes from './routes/homepagePublicRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import manualBookingRoutes from './routes/manualBookingRoutes.js';
import { verifyManualTicket } from './controllers/manualBookingController.js';
import { razorpayWebhook } from './controllers/razorpayController.js';
import { verifyTicketCode } from './controllers/ticketController.js';

const app = express();
const jwtSecret = process.env.JWT_SECRET || '';
if (jwtSecret.length < 32) {
  throw new Error('JWT_SECRET is missing or too short. Add a random secret of at least 32 characters to backend/.env.');
}

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',').map((origin) => origin.trim()).filter(Boolean);

app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS.'));
  },
  credentials: true,
}));
// Razorpay signs the exact raw webhook payload; parse it before express.json().
app.post('/api/payments/razorpay/webhook', express.raw({ type: 'application/json', limit: '1mb' }), razorpayWebhook);
app.use(express.json({ limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/', (req, res) => res.json({ success: true, message: 'MyBestResort API is running' }));
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS server_time, current_database() AS database_name');
    return res.status(200).json({
      success: true,
      message: 'Database connected successfully',
      database: result.rows[0].database_name,
      serverTime: result.rows[0].server_time,
    });
  } catch (error) {
    console.error('Health check failed:', error.message);
    return res.status(503).json({ success: false, message: 'Database connection failed' });
  }
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Try again after 15 minutes.' },
});
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth', authRoutes);
const bookingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many booking attempts. Please try again after 15 minutes.' },
});
app.use('/api/bookings', bookingLimiter);
app.use('/api/bookings', bookingRoutes);
app.get('/api/tickets/verify/:ticketCode', verifyTicketCode);
app.get('/api/manual-tickets/verify/:ticketCode', verifyManualTicket);
app.use('/api/listings', listingRoutes);
app.use('/api/assistant', assistantRoutes);
app.use('/api/homepage-cards', homepagePublicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admin/manual-bookings', manualBookingRoutes);

app.use((req, res) => res.status(404).json({ success: false, message: 'API route not found.' }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error('API error:', error);
  else if (process.env.NODE_ENV !== 'production') console.warn('API request rejected:', error.message);
  return res.status(status).json({
    success: false,
    message: status >= 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : error.message || 'Internal server error.',
  });
});

const PORT = Number(process.env.PORT) || 5000;
async function startServer() {
  try {
    await pool.query('SELECT 1');
    console.log('PostgreSQL connected successfully!');
    const server = app.listen(PORT, () => console.log(`MyBestResort API running at http://localhost:${PORT}`));
    const shutdown = (signal) => {
      console.log(`${signal} received. Closing server...`);
      server.close(async () => { await pool.end(); process.exit(0); });
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    console.error('Failed to connect to PostgreSQL:', error.message);
    process.exit(1);
  }
}
startServer();
