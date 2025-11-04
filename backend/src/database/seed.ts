/**
 * Database seed script
 * Generates sample bug tickets for testing and demo
 */

import 'dotenv/config';
import { db } from './client';
import { logger } from '../utils/logger';

interface TicketTemplate {
  title: string;
  description: string;
  component: string;
  severity?: string;
  urgency: number;
}

const templates: TicketTemplate[] = [
  // P0 tickets
  {
    title: 'CRITICAL: Complete login system failure',
    description: 'All users unable to log in. Authentication service is down.\n\nError: Connection timeout to auth server.\nStack trace:\nat AuthService.authenticate(auth.ts:42)\nat LoginController.handleLogin(login.ts:18)',
    component: 'Auth',
    severity: 'P0',
    urgency: 5,
  },
  {
    title: 'Production database crash - data loss detected',
    description: 'Primary database crashed and backup restore failed. Potential data loss for transactions in last hour.\n\nCRITICAL: Affecting all customers.\n\nError logs show disk full condition.',
    component: 'Database',
    severity: 'P0',
    urgency: 5,
  },
  {
    title: 'Payment processing completely broken',
    description: 'Payment gateway returning 500 errors. No transactions going through.\n\nAffects: All payment methods\nError: Gateway timeout\n\nStack trace shows connection pool exhaustion.',
    component: 'API',
    severity: 'P0',
    urgency: 5,
  },

  // P1 tickets
  {
    title: 'Search functionality returning no results',
    description: 'Search feature broken for all queries. Database query optimization needed.\n\nSteps to reproduce:\n1. Enter any search term\n2. Click search\n3. No results returned\n\nAffects majority of users.',
    component: 'Search',
    severity: 'P1',
    urgency: 4,
  },
  {
    title: 'Email notifications not being sent',
    description: 'SMTP service failing. Users not receiving password reset emails or notifications.\n\nError: SMTP connection refused\nPort 587 blocked\n\nAffecting: 70% of email traffic',
    component: 'Notifications',
    severity: 'P1',
    urgency: 4,
  },
  {
    title: 'Dashboard loading extremely slow (30+ seconds)',
    description: 'Main dashboard taking 30-45 seconds to load. Performance regression detected.\n\nQuery analysis shows missing index on user_activities table.\n\nAffects all logged-in users.',
    component: 'Frontend',
    severity: 'P1',
    urgency: 4,
  },

  // P2 tickets
  {
    title: 'Export to CSV feature has formatting issues',
    description: 'CSV export includes extra commas and malformed headers.\n\nSteps to reproduce:\n1. Navigate to reports\n2. Click export CSV\n3. Download shows formatting errors\n\nWorkaround: Export as JSON works fine.',
    component: 'Analytics',
    severity: 'P2',
    urgency: 2,
  },
  {
    title: 'Profile picture upload fails for large images',
    description: 'Images over 5MB fail to upload with generic error message.\n\nShould compress or show better error message.\n\nOnly affects ~10% of users.',
    component: 'Frontend',
    severity: 'P2',
    urgency: 2,
  },
  {
    title: 'API rate limiting too aggressive',
    description: 'Current rate limit of 100 req/min causing issues for power users.\n\nConsider increasing to 500 req/min or implementing tiered limits.\n\nMultiple customer complaints.',
    component: 'API',
    severity: 'P2',
    urgency: 3,
  },

  // P3 tickets
  {
    title: 'Button alignment off on mobile devices',
    description: 'Submit button slightly misaligned on iPhone 12.\n\nPurely cosmetic issue. Functionality works fine.\n\nCSS tweak needed in styles.css line 342.',
    component: 'Frontend',
    severity: 'P3',
    urgency: 1,
  },
  {
    title: 'Update documentation for new API endpoints',
    description: 'Recent API changes not reflected in documentation.\n\nNeed to update:\n- /api/users/profile\n- /api/tickets/bulk\n\nNo functionality impact.',
    component: 'API',
    severity: 'P3',
    urgency: 1,
  },
  {
    title: 'Improve error messages for better UX',
    description: 'Generic "An error occurred" messages should be more specific.\n\nEnhancement for better user experience.\n\nLow priority nice-to-have.',
    component: 'Frontend',
    severity: 'P3',
    urgency: 1,
  },
];

const components = ['Auth', 'API', 'Frontend', 'Database', 'Notifications', 'Search', 'Analytics'];
const reporters = ['alice@example.com', 'bob@example.com', 'charlie@example.com', 'diana@example.com'];
const owners = ['eng-team-1', 'eng-team-2', 'eng-team-3'];

async function generateRandomTicket(index: number): Promise<any> {
  // Pick a template
  const template = templates[Math.floor(Math.random() * templates.length)];

  // Add some variation
  const ticketNumber = `BUG-${Date.now()}-${index.toString().padStart(5, '0')}`;
  const reporter = reporters[Math.floor(Math.random() * reporters.length)];
  const owner = Math.random() > 0.3 ? owners[Math.floor(Math.random() * owners.length)] : null;
  const duplicateCount = Math.random() > 0.8 ? Math.floor(Math.random() * 3) : 0;
  const reporterBugCount = Math.floor(Math.random() * 50) + 1;

  // Vary creation time
  const daysAgo = Math.floor(Math.random() * 30);
  const createdAt = new Date();
  createdAt.setDate(createdAt.getDate() - daysAgo);

  return {
    ticketNumber,
    title: template.title,
    description: template.description,
    component: template.component,
    reporter,
    owner,
    duplicateCount,
    reporterBugCount,
    createdAt,
  };
}

async function seed() {
  try {
    logger.info('Starting database seed...');

    // Clear existing data
    logger.info('Clearing existing tickets...');
    await db.query('TRUNCATE TABLE tickets CASCADE');

    // Generate tickets
    const numTickets = 100;
    logger.info(`Generating ${numTickets} sample tickets...`);

    for (let i = 0; i < numTickets; i++) {
      const ticket = await generateRandomTicket(i);

      await db.query(
        `INSERT INTO tickets (
          ticket_number, title, description, component,
          reporter, owner, duplicate_count, reporter_bug_count,
          status, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'open', $9)`,
        [
          ticket.ticketNumber,
          ticket.title,
          ticket.description,
          ticket.component,
          ticket.reporter,
          ticket.owner,
          ticket.duplicateCount,
          ticket.reporterBugCount,
          ticket.createdAt,
        ]
      );

      if ((i + 1) % 20 === 0) {
        logger.info(`Generated ${i + 1}/${numTickets} tickets...`);
      }
    }

    // Initialize component stats
    logger.info('Initializing component statistics...');
    for (const component of components) {
      await db.query(
        `INSERT INTO component_stats (component, total_count, last_updated)
         VALUES ($1, 0, NOW())
         ON CONFLICT (component) DO UPDATE SET last_updated = NOW()`,
        [component]
      );
    }

    logger.info('✓ Database seed completed successfully!');
    logger.info(`  Total tickets: ${numTickets}`);

    process.exit(0);
  } catch (error) {
    logger.error('Seed failed', error);
    process.exit(1);
  }
}

seed();
