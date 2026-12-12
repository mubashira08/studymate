import 'dotenv/config';
import express from 'express';
import { env } from './env';
import { pool } from './db';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { startJobs, stopJobs } from './cron';
import authRoutes from './routes/auth';
import locationsRoutes from './routes/locations';
import preferencesRoutes from './routes/preferences';
import usersRoutes from './routes/users';
import poolRoutes from './routes/pool';
import matchRequestRoutes from './routes/match-requests';
import sessionRoutes from './routes/sessions';
import scoreRoutes, { userScoreRouter } from './routes/scores';
import focusTimerRoutes from './routes/focus-timers';
import chatRoutes from './routes/chat';

const app = express();

// CORS — browser at 3456 talks to API at 3457 (cross-origin)
const allowedOrigins = ['http://localhost:3456'];
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

app.use(express.json());

// Health check — verifies DB is up
app.get('/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({ ok: true, db: 'up' });
  } catch (err) {
    console.error('[health] db check failed:', err);
    return res.status(503).json({ ok: false, db: 'down' });
  }
});

// Auth routes
app.use('/auth', authRoutes);

// Locations
app.use('/locations', locationsRoutes);

// Preferences
app.use('/preferences', preferencesRoutes);

// Users
app.use('/users', usersRoutes);
app.use('/users', userScoreRouter);

// Pool
app.use('/pool', poolRoutes);

// Match requests
app.use('/match-requests', matchRequestRoutes);

// Sessions
app.use('/sessions', sessionRoutes);

// Scores
app.use('/score', scoreRoutes);

// Focus timers
app.use('/focus-timers', focusTimerRoutes);

// Chat
app.use('/conversations', chatRoutes);

// 404
app.use(notFound);

// Error handler (must be last)
app.use(errorHandler);

const server = app.listen(env.PORT, () => {
  console.log(`[api] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  startJobs();
});

function shutdown(signal: string): void {
  console.log(`[api] ${signal} received, shutting down gracefully`);
  stopJobs();
  server.close(async () => {
    try {
      await pool.end();
      console.log('[api] database pool closed');
    } catch (err) {
      console.error('[api] error closing pool:', err);
    }
    process.exit(0);
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
