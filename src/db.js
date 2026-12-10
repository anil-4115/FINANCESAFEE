const { MongoClient } = require('mongodb');

async function connectDatabase(uri, name) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const database = client.db(name);
    const db = {};
    for (const name of ['users', 'sessions', 'transactions', 'scans', 'budgets', 'goals', 'reports']) {
      db[name] = database.collection(name);
    }
    await Promise.all([
      db.users.createIndex({ email: 1 }, { unique: true }),
      db.sessions.createIndex({ tokenHash: 1 }, { unique: true }),
      db.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
      db.transactions.createIndex({ userId: 1, date: -1, _id: -1 }),
      db.scans.createIndex({ userId: 1, createdAt: -1 }),
      db.budgets.createIndex({ userId: 1, category: 1 }, { unique: true }),
      db.goals.createIndex({ userId: 1 }),
      db.reports.createIndex({ userId: 1, createdAt: -1 })
    ]);
    return { db, client, database };
  } catch (error) {
    await client.close();
    throw error;
  }
}

module.exports = { connectDatabase };
