'use client';

import { useEffect, useState } from 'react';
import { ticketsApi, Ticket, DashboardStats } from '@/lib/api';
import { wsClient } from '@/lib/websocket';
import TicketCard from '@/components/TicketCard';
import StatsCard from '@/components/StatsCard';
import { AlertCircle, TrendingUp, CheckCircle, Clock, Bug } from 'lucide-react';

export default function Dashboard() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<string>('all');
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    loadDashboard();

    // Connect WebSocket
    wsClient.connect();

    const unsubscribe = wsClient.subscribe((update: any) => {
      console.log('WebSocket update:', update);

      if (update.type === 'connected') {
        setIsConnected(true);
      } else if (update.type === 'ticket_predicted' || update.type === 'ticket_updated') {
        // Refresh tickets when new prediction arrives
        loadTickets();
      }
    });

    return () => {
      unsubscribe();
      wsClient.disconnect();
    };
  }, []);

  useEffect(() => {
    loadTickets();
  }, [filter]);

  const loadDashboard = async () => {
    try {
      const data = await ticketsApi.getDashboardStats();
      setStats(data.stats);
      setTickets(data.recentTickets);
      setLoading(false);
    } catch (error) {
      console.error('Failed to load dashboard:', error);
      setLoading(false);
    }
  };

  const loadTickets = async () => {
    try {
      const params: any = { limit: 20, sort: 'created_at', order: 'DESC' };

      if (filter !== 'all') {
        params.severity = filter;
      }

      const data = await ticketsApi.list(params);
      setTickets(data.tickets);
    } catch (error) {
      console.error('Failed to load tickets:', error);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto" />
          <p className="mt-4 text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
                <Bug className="w-8 h-8 text-blue-500" />
                BugSense
              </h1>
              <p className="text-gray-600 mt-1">AI-powered bug severity ranking</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : 'bg-red-500'} animate-pulse`} />
                <span className="text-sm text-gray-600">
                  {isConnected ? 'Live' : 'Disconnected'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Grid */}
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
            <StatsCard
              title="Total Tickets"
              value={stats.total_tickets}
              icon={<Bug className="w-6 h-6" />}
              color="gray"
            />
            <StatsCard
              title="P0 - Critical"
              value={stats.p0_count}
              icon={<AlertCircle className="w-6 h-6" />}
              color="red"
            />
            <StatsCard
              title="P1 - High"
              value={stats.p1_count}
              icon={<TrendingUp className="w-6 h-6" />}
              color="orange"
            />
            <StatsCard
              title="P2 - Medium"
              value={stats.p2_count}
              icon={<Clock className="w-6 h-6" />}
              color="yellow"
            />
            <StatsCard
              title="P3 - Low"
              value={stats.p3_count}
              icon={<CheckCircle className="w-6 h-6" />}
              color="green"
            />
          </div>
        )}

        {/* Filters */}
        <div className="bg-white border border-gray-200 rounded-lg p-4 mb-6">
          <div className="flex items-center gap-4">
            <span className="text-sm font-medium text-gray-700">Filter by severity:</span>
            <div className="flex gap-2">
              {['all', 'P0', 'P1', 'P2', 'P3'].map((sev) => (
                <button
                  key={sev}
                  onClick={() => setFilter(sev)}
                  className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                    filter === sev
                      ? 'bg-blue-500 text-white'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  {sev === 'all' ? 'All' : sev}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tickets Grid */}
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-gray-900">
            Recent Tickets
            <span className="ml-2 text-sm font-normal text-gray-500">
              ({tickets.length} tickets)
            </span>
          </h2>

          {tickets.length === 0 ? (
            <div className="bg-white border border-gray-200 rounded-lg p-12 text-center">
              <Bug className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">No tickets found</p>
              <p className="text-sm text-gray-500 mt-1">Try adjusting your filters</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {tickets.map((ticket) => (
                <TicketCard key={ticket.id} ticket={ticket} />
              ))}
            </div>
          )}
        </div>

        {/* ML Info */}
        <div className="mt-8 bg-blue-50 border border-blue-200 rounded-lg p-6">
          <h3 className="text-lg font-semibold text-blue-900 mb-2">About BugSense ML</h3>
          <p className="text-blue-800 text-sm mb-3">
            BugSense uses a hybrid machine learning pipeline combining PyTorch embeddings and LightGBM classification
            to automatically predict bug severity with high accuracy.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            <div className="bg-white rounded p-3">
              <div className="font-semibold text-blue-900 mb-1">Text Analysis</div>
              <div className="text-gray-600">PyTorch-based semantic embeddings extract meaning from bug descriptions</div>
            </div>
            <div className="bg-white rounded p-3">
              <div className="font-semibold text-blue-900 mb-1">Smart Features</div>
              <div className="text-gray-600">Analyzes urgency keywords, stack traces, duplicates, and component history</div>
            </div>
            <div className="bg-white rounded p-3">
              <div className="font-semibold text-blue-900 mb-1">Fast Inference</div>
              <div className="text-gray-600">Sub-200ms prediction using ONNX-optimized model serving</div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
