const { existsSync } = require('node:fs');
if (existsSync('.env')) process.loadEnvFile('.env');

const { connectDatabase } = require('./src/db');
const { createApp } = require('./src/app');

class StartupConfigError extends Error {}

// Never log an exception message from the driver: it can contain connection details.
function startupHint(error) {
  if (error instanceof StartupConfigError) return error.message;
  if (error.code === 18 || error.codeName === 'AuthenticationFailed'
      || (error.name === 'MongoServerError' && /bad auth|authentication failed/i.test(error.message))) {
    return 'Atlas rejected the database login. Check the database username and password; URL-encode special characters in the password.';
  }
  if (error.code === 13 || error.codeName === 'Unauthorized') {
    return 'MongoDB connected but denied a database operation. Check that the database user has readWrite access to DB_NAME.';
  }
  if (['MongoParseError', 'MongoInvalidArgumentError', 'TypeError'].includes(error.name)) {
    return 'MongoDB could not use the URI format. Copy the Atlas Drivers URI and paste only its value in MONGODB_URI.';
  }
  if (error.syscall === 'querySrv' || error.syscall === 'queryTxt' || error.code === 'ENOTFOUND') {
    return 'The Atlas hostname did not resolve. Check the Drivers URI hostname and confirm the Atlas cluster is running.';
  }
  if (error.name === 'MongoServerSelectionError' || error.name === 'MongoNetworkError') {
    return 'Could not reach MongoDB. Check that the Atlas cluster is running and that its IP Access List includes the Render outbound ranges.';
  }
  return 'Unexpected startup error. Check the service runtime and database settings.';
}

async function start() {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri) {
    throw new StartupConfigError('MONGODB_URI is missing or blank. Add it under this Render service’s Environment Variables (or in .env for local runs).');
  }
  if (!/^mongodb(?:\+srv)?:\/\//.test(uri)) {
    throw new StartupConfigError('MONGODB_URI must begin with mongodb+srv:// or mongodb://. Paste the URL only, without quotes or the variable name.');
  }
  if (/<(?:db_)?password>|%3c(?:db_)?password%3e/i.test(uri)) {
    throw new StartupConfigError('MONGODB_URI still contains a password placeholder. Replace it with the encoded Atlas database user password.');
  }
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new StartupConfigError('PORT is invalid. On Render, remove any custom PORT setting and use Render’s assigned port.');
  }
  const { db, client } = await connectDatabase(uri, process.env.DB_NAME || 'financesafee');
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
  console.error('[startup] ' + startupHint(error));
  process.exitCode = 1;
});
