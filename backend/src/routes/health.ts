/**
 * Health check and monitoring routes
 */

import { Router, Request, Response } from 'express';
import { db } from '../database/client';
import { redisService } from '../services/redis';
import { kafkaService } from '../services/kafka';
import { modelInference } from '../ml/inference';

const router = Router();

/**
 * GET /api/health
 * Overall health check
 */
router.get('/', async (req: Request, res: Response) => {
  const health = {
    status: 'healthy',
    timestamp: new Date().toISOString(),
    services: {
      database: false,
      redis: false,
      kafka: false,
      ml_model: false,
    },
  };

  try {
    // Check database
    health.services.database = await db.healthCheck();

    // Check Redis
    health.services.redis = await redisService.healthCheck();

    // Check Kafka
    health.services.kafka = kafkaService.isKafkaConnected();

    // Check ML model
    health.services.ml_model = modelInference.isServiceReady();

    // Overall status
    const allHealthy = Object.values(health.services).every((status) => status === true);
    health.status = allHealthy ? 'healthy' : 'degraded';

    const statusCode = allHealthy ? 200 : 503;
    res.status(statusCode).json(health);
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: 'Health check failed',
    });
  }
});

/**
 * GET /api/health/ready
 * Readiness probe
 */
router.get('/ready', async (req: Request, res: Response) => {
  try {
    const dbHealthy = await db.healthCheck();
    const mlReady = modelInference.isServiceReady();

    if (dbHealthy && mlReady) {
      res.status(200).json({ status: 'ready' });
    } else {
      res.status(503).json({ status: 'not_ready' });
    }
  } catch (error) {
    res.status(503).json({ status: 'not_ready' });
  }
});

/**
 * GET /api/health/live
 * Liveness probe
 */
router.get('/live', (req: Request, res: Response) => {
  res.status(200).json({ status: 'alive' });
});

export default router;
