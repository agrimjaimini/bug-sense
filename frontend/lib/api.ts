/**
 * API client for BugSense backend
 */

import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface Ticket {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  component: string;
  reporter?: string;
  owner?: string;
  predicted_severity?: string;
  severity_confidence?: number;
  severity_probabilities?: {
    P0: number;
    P1: number;
    P2: number;
    P3: number;
  };
  actual_severity?: string;
  duplicate_count: number;
  reporter_bug_count: number;
  status: string;
  created_at: string;
  updated_at: string;
  processed_at?: string;
  feature_importance?: Array<{ feature: string; importance: number }>;
}

export interface DashboardStats {
  total_tickets: number;
  p0_count: number;
  p1_count: number;
  p2_count: number;
  p3_count: number;
  avg_confidence: number;
  last_24h_count: number;
  open_count: number;
}

export interface TicketListResponse {
  success: boolean;
  tickets: Ticket[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
  };
}

export interface DashboardResponse {
  success: boolean;
  stats: DashboardStats;
  recentTickets: Ticket[];
  componentStats: Array<{
    component: string;
    count: number;
    p0_count: number;
  }>;
}

export const ticketsApi = {
  list: async (params?: {
    severity?: string;
    component?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<TicketListResponse> => {
    const response = await api.get<TicketListResponse>('/tickets', { params });
    return response.data;
  },

  get: async (id: string): Promise<Ticket> => {
    const response = await api.get<{ success: boolean; ticket: Ticket }>(`/tickets/${id}`);
    return response.data.ticket;
  },

  create: async (ticket: {
    title: string;
    description: string;
    component: string;
    reporter?: string;
    duplicate_count?: number;
    reporter_bug_count?: number;
  }): Promise<Ticket> => {
    const response = await api.post<{ success: boolean; ticket: Ticket }>('/tickets', ticket);
    return response.data.ticket;
  },

  update: async (id: string, updates: { actual_severity?: string; status?: string }): Promise<Ticket> => {
    const response = await api.patch<{ success: boolean; ticket: Ticket }>(`/tickets/${id}`, updates);
    return response.data.ticket;
  },

  getDashboardStats: async (): Promise<DashboardResponse> => {
    const response = await api.get<DashboardResponse>('/tickets/stats/dashboard');
    return response.data;
  },
};

export const healthApi = {
  check: async (): Promise<any> => {
    const response = await api.get('/health');
    return response.data;
  },
};

export default api;
