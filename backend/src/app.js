import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import env from './config/env.js';
import { apiLimiter } from './middleware/rateLimit.middleware.js';
import { notFoundHandler, errorHandler } from './middleware/error.middleware.js';

// Route Imports
import authRoutes from './routes/auth.routes.js';
import userRoutes from './routes/user.routes.js';
import policyRoutes from './routes/policy.routes.js';
import aiRoutes from './routes/ai.routes.js';
import monitoringRoutes from './routes/monitoring.routes.js';
import alertRoutes from './routes/alert.routes.js';
import reportRoutes from './routes/report.routes.js';
import bookmarkRoutes from './routes/bookmark.routes.js';
import supportRoutes from './routes/support.routes.js';

const app = express();

// 1. Security Headers via Helmet
app.use(helmet());

// 2. CORS configuration (Strict allowlist in production; localhost + unpacked extensions in dev)
const isProduction = env.nodeEnv === 'production';
const allowedOrigins = new Set(
  [env.clientUrl, ...env.corsOrigins].filter(Boolean)
);

if (!isProduction) {
  allowedOrigins.add('http://localhost:5173');
  allowedOrigins.add('http://127.0.0.1:5173');
}

const allowedExtensionOrigins = new Set(
  env.allowedExtensionIds.map((id) =>
    id.startsWith('chrome-extension://') ? id : `chrome-extension://${id}`
  )
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no Origin header (e.g., server-to-server, curl, MV3 service worker)
      if (!origin) return callback(null, true);

      if (allowedOrigins.has(origin)) {
        return callback(null, true);
      }

      if (origin.startsWith('chrome-extension://')) {
        if (!isProduction || allowedExtensionOrigins.has(origin)) {
          return callback(null, true);
        }
      }

      return callback(new Error(`CORS policy: Origin ${origin} is not allowed.`), false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  })
);

// 3. Request Logging via Morgan
if (env.nodeEnv !== 'test') {
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
}

// 4. Request Body Parsers (10MB limit for policy documents)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 5. Global API Rate Limiter
app.use('/api', apiLimiter);

// 6. Root Health & Status Endpoints
app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'PrivyLens AI Intelligence API is running.',
    version: '1.0.0',
    environment: env.nodeEnv,
  });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// 7. Route Registrations
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/policies', policyRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/monitoring', monitoringRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/bookmarks', bookmarkRoutes);
app.use('/api/support', supportRoutes);

// 8. 404 & Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
