/**
 * BugSense Backend API Server
 * Main entry point
 */

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import { createServer } from 'http';

import { logger } from './utils/logger';
import { db } from './database/client';
import { redisService } from './services/redis';
import { kafkaService } from './services/kafka';
import { modelInference } from './ml/inference';
import { initializeWebSocket } from './websocket';

import healthRoutes from './routes/health';
import ticketRoutes from './routes/tickets';

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
  message: 'Too many requests from this IP, please try again later.',
});

app.use('/api/', limiter);

// Request logging
app.use((req, res, next) => {
  logger.info('HTTP Request', {
    method: req.method,
    path: req.path,
    ip: req.ip,
  });
  next();
});

// Routes
app.use('/api/health', healthRoutes);
app.use('/api/tickets', ticketRoutes);

app.get('/', (req, res) => {
  res.json({
    service: 'BugSense Backend API',
    version: '1.0.0',
    status: 'running',
  });
});

// Error handling
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error', err);
  res.status(500).json({
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Initialize services
async function initialize() {
  try {
    logger.info('Initializing BugSense backend...');

    // Initialize database
    const dbHealthy = await db.healthCheck();
    if (!dbHealthy) {
      throw new Error('Database connection failed');
    }
    logger.info('✓ Database connected');

    // Initialize Redis
    await redisService.connect();
    logger.info('✓ Redis connected');

    // Initialize Kafka
    await kafkaService.connect();
    logger.info('✓ Kafka connected');

    // Initialize ML inference service
    await modelInference.initialize();
    logger.info('✓ ML inference service ready');

    logger.info('✓ All services initialized successfully');
  } catch (error) {
    logger.error('Initialization failed', error);
    throw error;
  }
}

// Graceful shutdown
async function shutdown() {
  logger.info('Shutting down gracefully...');

  try {
    await kafkaService.disconnect();
    await redisService.disconnect();
    await db.close();
    logger.info('✓ All services shut down');
    process.exit(0);
  } catch (error) {
    logger.error('Error during shutdown', error);
    process.exit(1);
  }
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

// Start server
async function start() {
  try {
    await initialize();

    const server = createServer(app);

    // Initialize WebSocket
    initializeWebSocket(server);

    server.listen(PORT, () => {
      logger.info(`🚀 BugSense backend running on port ${PORT}`);
      logger.info(`   HTTP API: http://localhost:${PORT}/api`);
      logger.info(`   WebSocket: ws://localhost:${PORT}/ws`);
      logger.info(`   Environment: ${process.env.NODE_ENV || 'development'}`);
    });
  } catch (error) {
    logger.error('Failed to start server', error);
    process.exit(1);
  }
}

start();
