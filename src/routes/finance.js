const express = require('express');
const { ObjectId } = require('mongodb');
const { scanMessage, transactionRisk, summarize, simulate, monthKey } = require('../safety');

const categories = ['Food', 'Travel', 'Bills', 'Shopping', 'Education', 'Salary', 'Other'];
const channels = ['SMS', 'WhatsApp', 'Email', 'Phone call', 'UPI', 'Website'];
const reportTypes = ['Impersonation', 'Suspicious link', 'OTP or PIN request', 'Payment request', 'Other'];
const quiz = [
  { question: 'Someone calls and asks for your UPI PIN. What should you do?',
    choices: ['Share it if they know your name', 'End the call and verify independently', 'Read only half of it'], correct: 1,
    explanation: 'Keep your UPI PIN private. Contact the provider through a channel you already trust.' },
  { question: 'You receive an unexpected bank verification link. Which is the better first step?',
    choices: ['Open the official app yourself', 'Forward the link to friends', 'Open it in private browsing'], correct: 0,
    explanation: 'Starting from your official app avoids relying on a link supplied by the sender.' },
  { question: 'An anomaly alert appears for a large purchase. What does it mean?',
    choices: ['The app has blocked the payment', 'The transaction is definitely fraud', 'The amount is unusual and should be reviewed'], correct: 2,
    explanation: 'An anomaly is a reason to check the transaction, not proof of fraud.' }
];

function invalid(message) { throw Object.assign(new Error(message), { status: 400 }); }
function cleanText(value, maximum, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) invalid(label + ' must be 1–' + maximum + ' characters.');
  return value.trim();
}
function money(value, label, minimum = 1) {
  if (typeof value !== 'number' && typeof value !== 'string') invalid(label + ' must be a valid amount.');
  const amount = String(value).trim();
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount)) invalid(label + ' must have at most two decimal places.');
  const paise = Math.round(Number(amount) * 100);
  if (paise < minimum || paise > 1000000000) invalid(label + ' is outside the allowed range.');
  return paise;
}
function category(value) {
  if (!categories.includes(value)) invalid('Select a valid category.');
  return value;
}
function date(value, label = 'Date') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid(label + ' must use YYYY-MM-DD.');
  const result = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(+result) || result.toISOString().slice(0, 10) !== value) invalid(label + ' is invalid.');
  return value;
}
function id(value) {
  if (!/^[a-fA-F0-9]{24}$/.test(value)) invalid('Invalid record ID.');
  return new ObjectId(value);
}
const cleanRow = ({ userId, ...row }) => row;
const cleanRows = rows => rows.map(cleanRow);

function transactionFields(body = {}) {
  if (!['income', 'expense'].includes(body.type)) invalid('Choose income or expense.');
  if (body.category !== 'Other' && (body.type === 'income') !== (body.category === 'Salary')) {
    invalid('Choose Salary or Other for income, or a spending category for expenses.');
  }
  return {
    merchant: cleanText(body.merchant, 80, 'Name'),
    amount: money(body.amount, 'Amount'),
    category: category(body.category), type: body.type, date: date(body.date)
  };
}

function financeRoutes(db) {
  const router = express.Router();
  const owned = req => ({ userId: req.userId });
  const missing = res => res.status(404).json({ error: 'Record not found.' });

  router.get('/me', async (req, res) => {
    const user = await db.users.findOne({ _id: req.userId }, { projection: { name: 1 } });
    if (!user) return res.status(401).json({ error: 'Sign in again.' });
    res.json({ name: user.name });
  });

  router.get('/dashboard', async (req, res) => {
    const month = monthKey();
    const [transactions, budgets] = await Promise.all([
      db.transactions.find({ ...owned(req), date: { $gte: month + '-01', $lte: month + '-31' } }).sort({ date: -1, _id: -1 }).toArray(),
      db.budgets.find(owned(req)).sort({ category: 1 }).toArray()
    ]);
    res.json({ ...summarize(transactions, budgets, month), recent: cleanRows(transactions.slice(0, 5)),
      alerts: cleanRows(transactions.filter(row => row.flagged && !row.reviewed).slice(0, 20)) });
  });

  router.post('/scans', async (req, res) => {
    const result = scanMessage(cleanText(req.body?.message, 3000, 'Message'));
    const record = { ...result, ...owned(req), createdAt: new Date() };
    const { insertedId } = await db.scans.insertOne(record);
    res.status(201).json({ ...cleanRow(record), _id: insertedId });
  });
  router.get('/scans', async (req, res) => {
    res.json(cleanRows(await db.scans.find(owned(req)).sort({ createdAt: -1, _id: -1 }).limit(10).toArray()));
  });

  router.get('/transactions', async (req, res) => {
    const filter = owned(req);
    const { type, flagged, month } = req.query;
    if (type !== undefined) {
      if (!['income', 'expense'].includes(type)) invalid('Invalid transaction type.');
      filter.type = type;
    }
    if (flagged !== undefined) {
      if (!['true', 'false'].includes(flagged)) invalid('Invalid flag status.');
      filter.flagged = flagged === 'true' ? true : { $ne: true };
    }
    if (month !== undefined) {
      if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) invalid('Invalid month.');
      filter.date = { $gte: month + '-01', $lte: month + '-31' };
    }
    res.json(cleanRows(await db.transactions.find(filter).sort({ date: -1, _id: -1 }).limit(100).toArray()));
  });
  async function assess(req, entry, createdAt, exclude) {
    if (entry.type === 'income') return { ...entry, ...transactionRisk(entry.amount, entry.type, []), reviewed: false };
    const ownExpenses = { ...owned(req), type: 'expense' };
    if (exclude) ownExpenses._id = { $ne: exclude };
    const start = new Date(createdAt.getTime() - 5 * 60 * 1000);
    // Older rows only have MongoDB's server-side ObjectId creation time.
    const recordedAt = { $ifNull: ['$createdAt', { $toDate: '$_id' }] };
    const [recent, user, candidates] = await Promise.all([
      db.transactions.find({ ...ownExpenses, date: { $lte: entry.date } }).sort({ date: -1, _id: -1 }).limit(12).toArray(),
      db.users.findOne({ _id: req.userId }, { projection: { monthlyIncome: 1 } }),
      db.transactions.find({ ...ownExpenses, amount: entry.amount, category: entry.category,
        $expr: { $and: [{ $gte: [recordedAt, start] }, { $lte: [recordedAt, createdAt] }] } }, { projection: { merchant: 1 } }).toArray()
    ]);
    const normalize = name => name.trim().toLowerCase().replace(/\s+/g, ' ');
    const duplicate = candidates.some(row => normalize(row.merchant) === normalize(entry.merchant));
    return { ...entry, ...transactionRisk(entry.amount, entry.type, recent, user?.monthlyIncome, duplicate), reviewed: false };
  }
  router.post('/transactions', async (req, res) => {
    const createdAt = new Date();
    const record = { ...await assess(req, transactionFields(req.body), createdAt), ...owned(req), createdAt };
    const { insertedId } = await db.transactions.insertOne(record);
    res.status(201).json({ ...cleanRow(record), _id: insertedId });
  });
  router.put('/transactions/:id', async (req, res) => {
    const _id = id(req.params.id);
    const existing = await db.transactions.findOne({ ...owned(req), _id }, { projection: { createdAt: 1 } });
    if (!existing) return missing(res);
    const fields = await assess(req, transactionFields(req.body), existing.createdAt || _id.getTimestamp(), _id);
    const result = await db.transactions.updateOne({ ...owned(req), _id }, { $set: fields });
    if (!result.matchedCount) return missing(res);
    res.json({ ...fields, _id });
  });
  router.delete('/transactions/:id', async (req, res) => {
    const result = await db.transactions.deleteOne({ ...owned(req), _id: id(req.params.id) });
    if (!result.deletedCount) return missing(res);
    res.status(204).end();
  });
  router.patch('/transactions/:id/review', async (req, res) => {
    const result = await db.transactions.updateOne({ ...owned(req), _id: id(req.params.id), flagged: true }, { $set: { reviewed: true } });
    if (!result.matchedCount) return missing(res);
    res.status(204).end();
  });

  router.get('/config', (req, res) => res.json({ categories, channels, reportTypes }));
  router.put('/budgets', async (req, res) => {
    const entry = { category: category(req.body?.category), limit: money(req.body?.limit, 'Budget') };
    await db.budgets.updateOne({ ...owned(req), category: entry.category }, { $set: entry, $setOnInsert: owned(req) }, { upsert: true });
    res.json(entry);
  });
  router.delete('/budgets/:category', async (req, res) => {
    const result = await db.budgets.deleteOne({ ...owned(req), category: category(req.params.category) });
    if (!result.deletedCount) return missing(res);
    res.status(204).end();
  });

  router.get('/profile', async (req, res) => {
    const user = await db.users.findOne({ _id: req.userId }, { projection: { profile: 1 } });
    res.json(user?.profile || {});
  });
  router.put('/profile', async (req, res) => {
    const data = req.body || {};
    if (!['', 'Low', 'Moderate', 'High'].includes(data.risk)) invalid('Choose a risk tolerance.');
    const profile = { risk: data.risk };
    for (const key of ['income', 'expenses', 'savings', 'investments']) {
      if (data[key] !== '' && data[key] != null) profile[key] = money(data[key], key, 0);
    }
    await db.users.updateOne({ _id: req.userId }, { $set: { profile } });
    res.json(profile);
  });

  router.get('/goals', async (req, res) => res.json(cleanRows(await db.goals.find(owned(req)).sort({ deadline: 1 }).limit(100).toArray())));
  router.post('/goals', async (req, res) => {
    const data = req.body ?? {};
    const record = { name: cleanText(data.name, 70, 'Goal name'), target: money(data.target, 'Target'),
      monthly: money(data.monthly === '' ? 0 : data.monthly ?? 0, 'Contribution', 0),
      saved: money(data.saved, 'Saved amount', 0), deadline: date(data.deadline, 'Deadline'), ...owned(req) };
    const { insertedId } = await db.goals.insertOne(record);
    res.status(201).json({ ...cleanRow(record), _id: insertedId });
  });
  router.patch('/goals/:id', async (req, res) => {
    const result = await db.goals.updateOne({ ...owned(req), _id: id(req.params.id) }, { $set: { saved: money(req.body?.saved, 'Saved amount', 0) } });
    if (!result.matchedCount) return missing(res);
    res.status(204).end();
  });
  router.delete('/goals/:id', async (req, res) => {
    const result = await db.goals.deleteOne({ ...owned(req), _id: id(req.params.id) });
    if (!result.deletedCount) return missing(res);
    res.status(204).end();
  });

  router.post('/reports', async (req, res) => {
    const { channel, type } = req.body ?? {};
    if (!channels.includes(channel) || !reportTypes.includes(type)) invalid('Choose a channel and report type.');
    await db.reports.insertOne({ ...owned(req), channel, type, createdAt: new Date() });
    res.status(201).json({ message: 'Saved in FinanceSafe. No report was sent to your bank or to authorities.' });
  });
  router.get('/reports', async (req, res) => {
    res.json(cleanRows(await db.reports.find(owned(req)).sort({ createdAt: -1 }).limit(20).toArray()));
  });

  router.post('/simulator', (req, res) => {
    const data = req.body ?? {};
    const principal = money(data.principal, 'Starting amount', 0);
    const monthly = money(data.monthly, 'Monthly addition', 0);
    const rate = data.rate === '' || typeof data.rate === 'boolean' || data.rate == null ? NaN : Number(data.rate);
    const months = Number(data.months);
    if (!Number.isFinite(rate) || rate < -50 || rate > 30 || !Number.isInteger(months) || months < 1 || months > 240) {
      invalid('Use an annual rate from -50% to 30% and a term of 1–240 months.');
    }
    res.json(simulate(principal, monthly, rate, months));
  });
  router.get('/quiz', (req, res) => res.json(quiz.map(({ question, choices }) => ({ question, choices }))));
  router.post('/quiz', (req, res) => {
    const answers = req.body?.answers;
    if (!Array.isArray(answers) || answers.length !== quiz.length
        || answers.some(answer => !Number.isInteger(answer) || answer < 0 || answer > 2)) invalid('Answer all quiz questions.');
    const results = quiz.map(({ correct, explanation }, index) => ({ correct: answers[index] === correct, explanation }));
    res.json({ score: results.filter(row => row.correct).length, total: quiz.length, results });
  });
  return router;
}

module.exports = { financeRoutes, money, date };
