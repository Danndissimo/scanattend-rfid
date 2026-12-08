import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { attachAuth } from './middleware.js';
import { createStudentDirectoryAdapter } from './adapters/studentDirectoryAdapter.js';
import { createAuthRouter } from './routes/auth.js';
import { createStudentsRouter } from './routes/students.js';
import { createEventsRouter } from './routes/events.js';
import { createKioskRouter } from './routes/kiosk.js';
import { createAnalyticsRouter } from './routes/analytics.js';
import { createAvatarsRouter } from './routes/avatars.js';
import { createPublicRouter } from './routes/public.js';
import { createStudentPortalRouter } from './routes/studentPortal.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');

export function createApp(db, options = {}) {
  const app = express();
  const studentAdapter = createStudentDirectoryAdapter(db, options.adapterConfig);

  app.use(express.json({ limit: '5mb' }));
  app.use(attachAuth);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'ScanAttend RFID Event Attendance & SAO Analytics',
      dbDriver: db.driver,
      studentAdapter: studentAdapter.getAdapterInfo(),
    });
  });

  app.use('/api/auth', createAuthRouter(db, studentAdapter));
  app.use('/api/public', createPublicRouter(db, studentAdapter));
  app.use('/api/student', createStudentPortalRouter(db, studentAdapter));
  app.use('/api/students', createStudentsRouter(studentAdapter, db));
  app.use('/api/events', createEventsRouter(db));
  app.use('/api/kiosk', createKioskRouter(db, studentAdapter));
  app.use('/api/analytics', createAnalyticsRouter(db));
  app.use('/api/avatars', createAvatarsRouter(studentAdapter));

  // Serve built Vite SPA in production when dist/ exists
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('[ScanAttend Error]', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}
