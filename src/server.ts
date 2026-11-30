import { createApp } from './app.js';
import { env } from './config/env.config.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

const app = createApp();

const server = app.listen(env.PORT, (error?: Error) => {
  if (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
  console.log(`🥐 CRUMÉA API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
});

let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;
  console.log(`\n${signal} received — shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('⚠️  Graceful shutdown timed out — forcing exit.');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  server.close((error) => {
    if (error) {
      console.error('❌ Error during shutdown:', error);
      process.exit(1);
    }
    console.log('✅ HTTP server closed.');
    process.exit(0);
  });
  server.closeIdleConnections();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
