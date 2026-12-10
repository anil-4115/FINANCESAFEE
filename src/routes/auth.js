const { money } = require('./finance');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { promisify } = require('node:util');
const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');

const derive = promisify(scrypt);
const cookieName = 'financesafe_session';
const age = 7 * 24 * 60 * 60 * 1000;
const digest = token => createHash('sha256').update(token).digest('hex');
const cookieOptions = {
  httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/'
};

function readToken(req) {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)financesafe_session=([a-f0-9]{64})(?=;|$)/);
  return match?.[1];
}

async function issueSession(db, res, userId) {
  const token = randomBytes(32).toString('hex');
  await db.sessions.insertOne({ userId, tokenHash: digest(token), expiresAt: new Date(Date.now() + age) });
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: age });
}

async function hashPassword(password, salt) {
  const key = await derive(password, salt, 64);
  return key.toString('hex');
}
function credentials(body = {}) {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  return { email, password, valid: email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    && password.length >= 10 && password.length <= 128 };
}

function authRoutes(db) {
  const router = express.Router();
  const throttle = rateLimit({ windowMs: 15 * 60 * 1000, limit: 25, standardHeaders: 'draft-8',
    legacyHeaders: false, message: { error: 'Too many attempts. Try again in 15 minutes.' } });

  router.post('/register', throttle, async (req, res) => {
    const { email, password, valid } = credentials(req.body);
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!valid || !name || name.length > 60) {
      return res.status(400).json({ error: 'Use a name, a valid email, and a password of 10–128 characters.' });
    }
    const rawIncome = req.body.monthlyIncome;
    const monthlyIncome = rawIncome == null || rawIncome === '' ? null : money(rawIncome, 'Monthly income', 0);
    const salt = randomBytes(16).toString('hex');
    const passwordHash = await hashPassword(password, salt);
    let result;
    try {
      result = await db.users.insertOne({ name, email, salt, passwordHash, monthlyIncome, createdAt: new Date() });
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ error: 'Unable to register with this email.' });
      throw error;
    }
    await issueSession(db, res, result.insertedId);
    res.status(201).json({ name });
  });
  router.post('/login', throttle, async (req, res) => {
    const { email, password, valid } = credentials(req.body);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password.' });
    const user = await db.users.findOne({ email });
    const candidate = await hashPassword(password, user?.salt || 'fixed-dummy-salt-for-timing');
    const expected = user?.passwordHash || '0'.repeat(128);
    if (!timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(expected, 'hex')) || !user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    await issueSession(db, res, user._id);
    res.json({ name: user.name });
  });
  router.post('/logout', async (req, res) => {
    const token = readToken(req);
    if (token) await db.sessions.deleteOne({ tokenHash: digest(token) });
    res.clearCookie(cookieName, cookieOptions).status(204).end();
  });
  return router;
}

function requireUser(db) {
  return async (req, res, next) => {
    const token = readToken(req);
    if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
    const session = await db.sessions.findOne({ tokenHash: digest(token), expiresAt: { $gt: new Date() } });
    if (!session) return res.status(401).json({ error: 'Sign in to continue.' });
    req.userId = session.userId;
    next();
  };
}

module.exports = { authRoutes, requireUser };
