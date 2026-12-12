// Classroom server: always use a fresh database on the local machine.
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { connectDatabase } = require('../src/db');
const { createApp } = require('../src/app');

async function startDemo() {
  const name = 'financesafe_demo_' + randomUUID();
  const { db, client, database } = await connectDatabase('mongodb://127.0.0.1:27017', name);
  const server = createApp(db).listen(3030, '127.0.0.1');
  try {
    await once(server, 'listening');
    console.log('FinanceSafe demo: http://127.0.0.1:3030');
    console.log('Use fictional data. Ctrl+C clears this session.');
    await new Promise(resolve => {
      process.once('SIGINT', resolve);
      process.once('SIGTERM', resolve);
    });
  } finally {
    await new Promise(resolve => server.close(resolve));
    try {
      await database.dropDatabase();
    } finally {
      await client.close();
    }
  }
}

startDemo().catch(error => {
  console.error('Demo stopped. Check local MongoDB and port 3030.', error.name);
  process.exitCode = 1;
});
