# BugSense Frontend

Real-time bug triage dashboard built with Next.js 14, React, and TailwindCSS.

## Features

- **Real-time Updates** via WebSocket
- **Ticket Dashboard** with severity-based filtering
- **ML Predictions** with confidence scores and probability distributions
- **Explainability** showing feature importance
- **Responsive Design** optimized for all devices
- **Sub-second Load Times** with intelligent caching

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Environment Variables

Create `.env.local`:

```bash
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_WS_URL=ws://localhost:3001
```

## Features

### Dashboard
- Overview statistics (P0-P3 counts)
- Recent tickets with predictions
- Real-time updates indicator
- Severity-based filtering

### Ticket Cards
- Severity badge with confidence
- Probability distribution bars
- Urgency indicators
- Stack trace detection
- Component and reporter info
- Relative timestamps

### Real-time
- WebSocket connection with auto-reconnect
- Live prediction updates
- Instant UI refresh on events

## Tech Stack

- **Next.js 14** - React framework with App Router
- **TypeScript** - Type safety
- **TailwindCSS** - Utility-first styling
- **Recharts** - Data visualization
- **Axios** - HTTP client
- **date-fns** - Date formatting
- **Lucide React** - Icons

## Build for Production

```bash
npm run build
npm start
```

## Project Structure

```
app/
  page.tsx          # Main dashboard
  layout.tsx        # Root layout
  globals.css       # Global styles
components/
  TicketCard.tsx    # Ticket display component
  SeverityBadge.tsx # Severity indicator
  StatsCard.tsx     # Statistics card
lib/
  api.ts            # API client
  websocket.ts      # WebSocket client
```
