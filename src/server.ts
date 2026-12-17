import app from './app';
import { env } from './config/env';
import { prisma } from './config/database';

const PORT = env.PORT || 5000;

let server: any;

async function startServer() {
  try {
    // Test DB connection implicitly via Prisma
    await prisma.$connect();
    console.log('✅ Connected to database');

    server = app.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT} in ${env.NODE_ENV} mode`);
    });
  } catch (error) {
    console.error('❌ Failed to connect to database', error);
    process.exit(1);
  }
}

startServer();

// Graceful Shutdown
const shutdown = async () => {
  console.log('Gracefully shutting down...');
  if (server) {
    server.close(() => {
      console.log('HTTP server closed.');
    });
  }
  await prisma.$disconnect();
  console.log('Database connection closed.');
  process.exit(0);
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
