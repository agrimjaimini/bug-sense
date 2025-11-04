/**
 * WebSocket server for real-time updates
 */

import { Server as WebSocketServer, WebSocket } from 'ws';
import { Server as HTTPServer } from 'http';
import { logger } from './utils/logger';

let wss: WebSocketServer;
const clients: Set<WebSocket> = new Set();

export function initializeWebSocket(server: HTTPServer): void {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    logger.info('WebSocket client connected');
    clients.add(ws);

    ws.on('message', (message: string) => {
      try {
        const data = JSON.parse(message.toString());
        logger.debug('WebSocket message received', { data });

        // Handle client messages (e.g., subscriptions)
        if (data.type === 'ping') {
          ws.send(JSON.stringify({ type: 'pong' }));
        }
      } catch (error) {
        logger.error('WebSocket message error', error);
      }
    });

    ws.on('close', () => {
      logger.info('WebSocket client disconnected');
      clients.delete(ws);
    });

    ws.on('error', (error) => {
      logger.error('WebSocket error', error);
      clients.delete(ws);
    });

    // Send welcome message
    ws.send(
      JSON.stringify({
        type: 'connected',
        message: 'Connected to BugSense real-time updates',
      })
    );
  });

  logger.info('WebSocket server initialized');
}

export function broadcastUpdate(update: any): void {
  const message = JSON.stringify(update);

  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });

  logger.debug('Broadcast update to WebSocket clients', {
    clientCount: clients.size,
    updateType: update.type,
  });
}
