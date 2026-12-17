import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import routes from './routes';
import { errorHandler } from './middleware/errorHandler';
import { env } from './config/env';
import { AppError } from './utils/AppError';
import adminRoutes from './routes/admin.routes';
import path from 'path';

const app = express();

// CORS — allow frontend origins
const ALLOWED_ORIGINS = [
  env.FRONTEND_URL?.replace(/\/+$/, ''), // from .env  e.g. http://localhost:5173
  'https://tech-planet-six.vercel.app',
  'http://localhost:5173',               // Vite default
  'http://localhost:3000',               // CRA / alternate
  'http://127.0.0.1:5173',
].filter(Boolean) as string[];

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, Postman, server-to-server)
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/+$/, '');
    if (ALLOWED_ORIGINS.includes(normalized)) return callback(null, true);
    callback(new Error(`CORS: origin ${origin} not allowed`));
  },
  credentials: true,                  // allow cookies (refresh token)
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['Content-Range', 'X-Total-Count'],
  optionsSuccessStatus: 200,          // some legacy browsers choke on 204
};

app.use(cors(corsOptions));

// Respond to all preflight OPTIONS requests immediately with matching CORS options
app.options('/{*splat}', cors(corsOptions));

app.use('/api/v1/admin/banners/upload', express.json({ limit: '10mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per `window` (here, per 15 minutes)
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true, 
  legacyHeaders: false,
});
app.use('/api', limiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20, // Strict limit for auth routes
  message: 'Too many authentication attempts, please try again later.'
});
app.use('/api/v1/auth', authLimiter);

// Routes
app.use('/api/v1', routes);
app.use('/api/v1/admin/dashboard', adminRoutes);

// Static file serving for uploads
app.use('/uploads', express.static(path.join(process.cwd(), 'public/uploads')));

// 404 Handler
app.use('/{*splat}', (_req, _res, next) => {
  next(new AppError('API route not found', 404));
});

// Global Error Handler
app.use(errorHandler);

export default app;
