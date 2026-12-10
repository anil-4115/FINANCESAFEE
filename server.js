const { existsSync } = require('node:fs');
if (existsSync('.env')) process.loadEnvFile('.env');

const { connectDatabase } = require('./src/db');
const { createApp } = require('./src/app');

async function start() {
  if (!process.env.MONGODB_URI) throw new Error('Set MONGODB_URI in .env first.');
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a valid port number.');
  const { db, client } = await connectDatabase(process.env.MONGODB_URI, process.env.DB_NAME || 'financesafee');
  const server = createApp(db).listen(port, () => console.log('FinanceSafe is running on port ' + port));
  server.on('error', async () => {
    console.error('Could not listen on the configured port.');
    await client.close();
    process.exitCode = 1;
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(async () => { await client.close(); });
    });
  }
}

start().catch(error => {
  console.error('Could not start FinanceSafe. Check MongoDB connectivity and .env settings.', error.name);
  process.exitCode = 1;
});
