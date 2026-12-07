import app from './app';
import { prisma } from './config/database';
import { initRedis } from './config/redis';
import { validateEnv } from './config/env';

validateEnv();

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // Connect to database (required)
    await prisma.$connect();
    console.log('✅ Connected to database');
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }

  // Redis is optional: bounded attempt, then continue without it.
  const redisReady = await initRedis();
  if (redisReady) {
    console.log('✅ Connected to Redis');
  } else {
    console.warn('⚠️ Running without Redis. Token refresh revocation and password-reset links are unavailable.');
  }

  // Always start listening, even when Redis is down.
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
  });
}

startServer();
