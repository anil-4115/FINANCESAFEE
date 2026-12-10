const express = require('express');
const helmet = require('helmet');
const path = require('node:path');
const { authRoutes, requireUser } = require('./routes/auth');
const { financeRoutes } = require('./routes/finance');

function createApp(db) {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_ONE_PROXY === 'true') app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: { 'upgrade-insecure-requests': process.env.NODE_ENV === 'production' ? [] : null }
    }
  }));
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // JSON-only writes block HTML form submissions from other origins.
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && !req.is('application/json')) {
      return res.status(415).json({ error: 'Send a JSON request.' });
    }
    next();
  });
  app.use(express.json({ limit: '96kb' }));
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRoutes(db));
  app.use('/api', requireUser(db), financeRoutes(db));
  app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error.status === 413) return res.status(413).json({ error: 'Request is too large.' });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    if (error.status === 400) return res.status(400).json({ error: error.message });
    console.error('Request failed:', error.name);
    res.status(500).json({ error: 'Server error. Please try again.' });
  });
  return app;
}

module.exports = { createApp };
