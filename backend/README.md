# BugSense Backend

Event-driven Node.js backend with ML inference, Kafka streaming, and Redis caching.

## Features

- **REST API** for ticket management
- **ONNX Model Serving** for real-time severity prediction
- **WebSocket** server for live updates
- **Kafka** event streaming
- **Redis** caching layer
- **PostgreSQL** data persistence
- **Sub-200ms** prediction latency

## Quick Start

```bash
# Install dependencies
npm install

# Setup environment
cp .env.example .env

# Run database migrations
npm run migrate

# Seed sample data
npm run seed

# Start development server
npm run dev
```

## Environment Variables

See `.env.example` for all configuration options.

## API Endpoints

### Tickets

- `POST /api/tickets` - Create new ticket (triggers ML prediction)
- `GET /api/tickets` - List tickets (with filtering)
- `GET /api/tickets/:id` - Get ticket details
- `PATCH /api/tickets/:id` - Update ticket
- `GET /api/tickets/stats/dashboard` - Dashboard statistics

### Health

- `GET /api/health` - Overall health check
- `GET /api/health/ready` - Readiness probe
- `GET /api/health/live` - Liveness probe

## WebSocket API

Connect to `ws://localhost:3001/ws`

**Events:**
- `connected` - Connection established
- `ticket_predicted` - New ticket prediction
- `ticket_updated` - Ticket updated

## Architecture

```
Request → API → Kafka → Async Processing
                ↓
           ONNX Model
                ↓
           PostgreSQL
                ↓
          WebSocket → Frontend
```

## Database Schema

### Tables
- `tickets` - Bug ticket records
- `feature_importance` - ML feature importance per ticket
- `model_metrics` - Model performance tracking
- `component_stats` - Component-level statistics

## Development

```bash
# Type checking
npx tsc --noEmit

# Linting
npm run lint

# Testing
npm test
```

## Production Build

```bash
npm run build
npm start
```

## Performance

- Ticket creation: ~50ms
- ML prediction: ~100-150ms
- Database queries: ~10-20ms (with caching)
- WebSocket latency: ~5ms
