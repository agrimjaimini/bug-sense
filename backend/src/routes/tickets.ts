/**
 * Ticket API routes
 */

import { Router, Request, Response } from 'express';
import Joi from 'joi';
import { db } from '../database/client';
import { modelInference } from '../ml/inference';
import { kafkaService, KafkaTopics } from '../services/kafka';
import { redisService } from '../services/redis';
import { logger } from '../utils/logger';
import { broadcastUpdate } from '../websocket';

const router = Router();

// Validation schemas
const createTicketSchema = Joi.object({
  title: Joi.string().min(5).max(500).required(),
  description: Joi.string().min(10).required(),
  component: Joi.string().required(),
  reporter: Joi.string().optional(),
  owner: Joi.string().optional(),
  duplicate_count: Joi.number().min(0).optional().default(0),
  reporter_bug_count: Joi.number().min(1).optional().default(1),
});

const updateTicketSchema = Joi.object({
  actual_severity: Joi.string().valid('P0', 'P1', 'P2', 'P3').optional(),
  status: Joi.string().optional(),
});

/**
 * POST /api/tickets
 * Create a new ticket and predict severity
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { error, value } = createTicketSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const ticketData = value;

    // Generate ticket number
    const ticketNumber = `BUG-${Date.now()}-${Math.random().toString(36).substr(2, 5).toUpperCase()}`;

    // Create ticket in database
    const result = await db.query(
      `INSERT INTO tickets (
        ticket_number, title, description, component, reporter, owner,
        duplicate_count, reporter_bug_count, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'open')
      RETURNING *`,
      [
        ticketNumber,
        ticketData.title,
        ticketData.description,
        ticketData.component,
        ticketData.reporter,
        ticketData.owner,
        ticketData.duplicate_count,
        ticketData.reporter_bug_count,
      ]
    );

    const ticket = result.rows[0];

    // Publish to Kafka for async processing
    await kafkaService.publishEvent(
      KafkaTopics.TICKET_CREATED,
      ticket.id,
      ticket
    );

    logger.info('Ticket created', { ticketId: ticket.id, ticketNumber });

    // Predict severity (async but return immediately)
    setImmediate(async () => {
      try {
        const prediction = await modelInference.predict(ticket);

        // Update ticket with prediction
        await db.query(
          `UPDATE tickets
           SET predicted_severity = $1,
               severity_confidence = $2,
               severity_probabilities = $3,
               processed_at = NOW()
           WHERE id = $4`,
          [
            prediction.severity,
            prediction.confidence,
            JSON.stringify(prediction.probabilities),
            ticket.id,
          ]
        );

        // Store feature importance
        if (prediction.featureImportance) {
          for (const feat of prediction.featureImportance) {
            await db.query(
              `INSERT INTO feature_importance (ticket_id, feature_name, importance_score)
               VALUES ($1, $2, $3)`,
              [ticket.id, feat.feature, feat.importance]
            );
          }
        }

        // Cache prediction
        await redisService.cacheTicketPrediction(ticket.id, prediction);

        // Publish prediction event
        await kafkaService.publishEvent(
          KafkaTopics.TICKET_PREDICTED,
          ticket.id,
          { ...ticket, ...prediction }
        );

        // Broadcast to WebSocket clients
        broadcastUpdate({
          type: 'ticket_predicted',
          data: { ticketId: ticket.id, ...prediction },
        });

        logger.info('Ticket prediction completed', {
          ticketId: ticket.id,
          severity: prediction.severity,
          confidence: prediction.confidence,
        });
      } catch (error) {
        logger.error('Ticket prediction failed', { ticketId: ticket.id, error });
      }
    });

    res.status(201).json({
      success: true,
      ticket: {
        id: ticket.id,
        ticketNumber: ticket.ticket_number,
        status: 'processing',
      },
    });
  } catch (error) {
    logger.error('Create ticket error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tickets
 * List tickets with filtering and pagination
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const {
      severity,
      component,
      status = 'open',
      limit = 50,
      offset = 0,
      sort = 'created_at',
      order = 'DESC',
    } = req.query;

    let query = 'SELECT * FROM tickets WHERE 1=1';
    const params: any[] = [];
    let paramCount = 1;

    if (severity) {
      query += ` AND predicted_severity = $${paramCount++}`;
      params.push(severity);
    }

    if (component) {
      query += ` AND component = $${paramCount++}`;
      params.push(component);
    }

    if (status) {
      query += ` AND status = $${paramCount++}`;
      params.push(status);
    }

    query += ` ORDER BY ${sort} ${order} LIMIT $${paramCount++} OFFSET $${paramCount++}`;
    params.push(limit, offset);

    const result = await db.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) FROM tickets WHERE 1=1';
    const countParams: any[] = [];
    let countParamIdx = 1;

    if (severity) {
      countQuery += ` AND predicted_severity = $${countParamIdx++}`;
      countParams.push(severity);
    }
    if (component) {
      countQuery += ` AND component = $${countParamIdx++}`;
      countParams.push(component);
    }
    if (status) {
      countQuery += ` AND status = $${countParamIdx++}`;
      countParams.push(status);
    }

    const countResult = await db.query(countQuery, countParams);

    res.json({
      success: true,
      tickets: result.rows,
      pagination: {
        total: parseInt(countResult.rows[0].count),
        limit: parseInt(limit as string),
        offset: parseInt(offset as string),
      },
    });
  } catch (error) {
    logger.error('List tickets error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tickets/:id
 * Get ticket by ID
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Check cache first
    const cached = await redisService.getCachedTicket(id);
    if (cached) {
      return res.json({ success: true, ticket: cached, cached: true });
    }

    const result = await db.query(
      `SELECT t.*,
        json_agg(
          json_build_object('feature', fi.feature_name, 'importance', fi.importance_score)
        ) FILTER (WHERE fi.id IS NOT NULL) as feature_importance
       FROM tickets t
       LEFT JOIN feature_importance fi ON t.id = fi.ticket_id
       WHERE t.id = $1
       GROUP BY t.id`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const ticket = result.rows[0];

    // Cache for future requests
    await redisService.cacheTicket(id, ticket);

    res.json({ success: true, ticket });
  } catch (error) {
    logger.error('Get ticket error', { id: req.params.id, error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * PATCH /api/tickets/:id
 * Update ticket
 */
router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { error, value } = updateTicketSchema.validate(req.body);

    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const updates = value;
    const setClauses: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    Object.entries(updates).forEach(([key, val]) => {
      setClauses.push(`${key} = $${paramCount++}`);
      params.push(val);
    });

    if (setClauses.length === 0) {
      return res.status(400).json({ error: 'No updates provided' });
    }

    params.push(id);
    const result = await db.query(
      `UPDATE tickets SET ${setClauses.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const ticket = result.rows[0];

    // Invalidate cache
    await redisService.invalidateTicketCache(id);

    // Publish update event
    await kafkaService.publishEvent(KafkaTopics.TICKET_UPDATED, id, ticket);

    // Broadcast to WebSocket clients
    broadcastUpdate({
      type: 'ticket_updated',
      data: ticket,
    });

    res.json({ success: true, ticket });
  } catch (error) {
    logger.error('Update ticket error', { id: req.params.id, error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/tickets/stats/dashboard
 * Get dashboard statistics
 */
router.get('/stats/dashboard', async (req: Request, res: Response) => {
  try {
    const stats = await db.query('SELECT * FROM ticket_statistics');

    // Get recent tickets
    const recentTickets = await db.query(
      'SELECT * FROM tickets ORDER BY created_at DESC LIMIT 10'
    );

    // Component distribution
    const componentStats = await db.query(`
      SELECT component,
             COUNT(*) as count,
             COUNT(CASE WHEN predicted_severity = 'P0' THEN 1 END) as p0_count
      FROM tickets
      GROUP BY component
      ORDER BY count DESC
      LIMIT 10
    `);

    res.json({
      success: true,
      stats: stats.rows[0],
      recentTickets: recentTickets.rows,
      componentStats: componentStats.rows,
    });
  } catch (error) {
    logger.error('Dashboard stats error', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
