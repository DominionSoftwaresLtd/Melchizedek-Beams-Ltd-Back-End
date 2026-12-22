import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import connectDB from './config/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Routes
import programmeRoutes   from './routes/programmeRoutes.js';
import articleRoutes     from './routes/articleRoutes.js';
import galleryRoutes     from './routes/galleryRoutes.js';
import teamRoutes        from './routes/teamRoutes.js';
import testimonialRoutes from './routes/testimonialRoutes.js';
import registrationRoutes from './routes/registrationRoutes.js';
import contactRoutes     from './routes/contactRoutes.js';
import donationRoutes    from './routes/donationRoutes.js';
import resourceRoutes    from './routes/resourceRoutes.js';
import authRoutes        from './routes/authRoutes.js';
import studentRoutes     from './routes/studentRoutes.js';
import uploadRoutes      from './routes/uploadRoutes.js';

// ── Fail fast on missing configuration ────────────────────────────
const missing = ['MONGODB_URI', 'JWT_SECRET'].filter((k) => !process.env[k]);
if (missing.length) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}
const isProd = process.env.NODE_ENV === 'production';
if (isProd && process.env.JWT_SECRET.length < 32) {
  console.error('JWT_SECRET must be at least 32 characters in production.');
  process.exit(1);
}

// Connect to MongoDB
connectDB();

const app = express();

// ── Middleware ────────────────────────────────────────────────────
// Behind Render / Nginx / Cloudflare: trust the first proxy so req.ip and
// req.protocol are correct (needed by the rate limiter and upload URLs).
app.set('trust proxy', 1);
app.disable('x-powered-by');

// FRONTEND_URL may hold several comma-separated origins,
// e.g. "https://melchizedeckbeams.co.ke,https://www.melchizedeckbeams.co.ke"
const allowedOrigins = [
  ...(isProd ? [] : ['http://localhost:3000', 'http://localhost:5173', 'http://localhost:4173']),
  ...(process.env.FRONTEND_URL || '').split(',').map((o) => o.trim().replace(/\/+$/, '')),
].filter(Boolean);

app.use(helmet({
  // Uploaded images are embedded by the frontend, which lives on another origin.
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));
app.use(cors({
  origin: allowedOrigins,
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// ── Rate limiting ─────────────────────────────────────────────────
const limiter = (windowMinutes, limit, message) => rateLimit({
  windowMs: windowMinutes * 60 * 1000,
  limit,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message },
});
app.use('/api', limiter(15, 600, 'Too many requests, please slow down.'));
app.use('/api/auth', limiter(15, 20, 'Too many sign-in attempts. Please try again in 15 minutes.'));
const formLimiter = limiter(60, 10, 'Too many submissions. Please try again later.');
app.post('/api/contact', formLimiter);
app.post('/api/registrations', formLimiter);
app.post('/api/donations/initiate', formLimiter);

// ── Serve uploaded files as static ───────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, 'uploads'), {
  maxAge: '30d',
  setHeaders: (res) => res.setHeader('X-Content-Type-Options', 'nosniff'),
}));

// ── API Routes ────────────────────────────────────────────────────
app.use('/api/programmes',    programmeRoutes);
app.use('/api/articles',      articleRoutes);
app.use('/api/gallery',       galleryRoutes);
app.use('/api/team',          teamRoutes);
app.use('/api/testimonials',  testimonialRoutes);
app.use('/api/registrations', registrationRoutes);
app.use('/api/contact',       contactRoutes);
app.use('/api/donations',     donationRoutes);
app.use('/api/mpesa',         donationRoutes); // Daraja callback alias
app.use('/api/resources',     resourceRoutes);
app.use('/api/auth',          authRoutes);
app.use('/api/students',      studentRoutes);
app.use('/api/upload',        uploadRoutes);

// ── Health check ──────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Melchizedeck Beams API is running',
    timestamp: new Date().toISOString(),
  });
});

// ── 404 handler ───────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});

// ── Global error handler ──────────────────────────────────────────
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err.stack);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    success: false,
    // Never leak internals (stack traces, query details) to the public in production
    message: status >= 500 && isProd ? 'Internal Server Error' : (err.message || 'Internal Server Error'),
  });
});

// ── Start server ──────────────────────────────────────────────────
const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => {
  console.log(`🚀 Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

// Graceful shutdown — releases port on restart so EADDRINUSE never happens
process.on('SIGTERM', () => server.close());
process.on('SIGINT',  () => { server.close(); process.exit(0); });
