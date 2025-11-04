import { Ticket } from '@/lib/api';
import SeverityBadge from './SeverityBadge';
import { formatDistanceToNow } from 'date-fns';
import { Clock, User, Folder } from 'lucide-react';

interface TicketCardProps {
  ticket: Ticket;
  onClick?: () => void;
}

export default function TicketCard({ ticket, onClick }: TicketCardProps) {
  const hasStackTrace = /at\s+\w+\.\w+\(|Traceback|Exception|Error:/i.test(ticket.description);
  const urgencyKeywords = ['crash', 'critical', 'urgent', 'blocking', 'broken', 'failure'];
  const hasUrgency = urgencyKeywords.some(kw =>
    ticket.title.toLowerCase().includes(kw) || ticket.description.toLowerCase().includes(kw)
  );

  return (
    <div
      onClick={onClick}
      className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-mono text-gray-500">{ticket.ticket_number}</span>
            {hasUrgency && (
              <span className="text-xs bg-red-100 text-red-700 px-2 py-0.5 rounded">URGENT</span>
            )}
            {hasStackTrace && (
              <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded">Has Stack Trace</span>
            )}
          </div>
          <h3 className="text-base font-semibold text-gray-900 line-clamp-2">
            {ticket.title}
          </h3>
        </div>
        {ticket.predicted_severity && (
          <SeverityBadge
            severity={ticket.predicted_severity}
            confidence={ticket.severity_confidence}
            size="sm"
          />
        )}
      </div>

      <p className="text-sm text-gray-600 line-clamp-2 mb-3">
        {ticket.description}
      </p>

      <div className="flex items-center justify-between text-xs text-gray-500">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            <Folder className="w-3 h-3" />
            <span>{ticket.component}</span>
          </div>
          {ticket.reporter && (
            <div className="flex items-center gap-1">
              <User className="w-3 h-3" />
              <span>{ticket.reporter.split('@')[0]}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1">
          <Clock className="w-3 h-3" />
          <span>{formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true })}</span>
        </div>
      </div>

      {ticket.severity_probabilities && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <div className="flex gap-2 text-xs">
            <div className="flex-1">
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">P0</span>
                <span className="font-medium">{(ticket.severity_probabilities.P0 * 100).toFixed(0)}%</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div
                  className="bg-red-500 h-1.5 rounded-full"
                  style={{ width: `${ticket.severity_probabilities.P0 * 100}%` }}
                />
              </div>
            </div>
            <div className="flex-1">
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">P1</span>
                <span className="font-medium">{(ticket.severity_probabilities.P1 * 100).toFixed(0)}%</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div
                  className="bg-orange-500 h-1.5 rounded-full"
                  style={{ width: `${ticket.severity_probabilities.P1 * 100}%` }}
                />
              </div>
            </div>
            <div className="flex-1">
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">P2</span>
                <span className="font-medium">{(ticket.severity_probabilities.P2 * 100).toFixed(0)}%</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div
                  className="bg-yellow-500 h-1.5 rounded-full"
                  style={{ width: `${ticket.severity_probabilities.P2 * 100}%` }}
                />
              </div>
            </div>
            <div className="flex-1">
              <div className="flex justify-between mb-1">
                <span className="text-gray-500">P3</span>
                <span className="font-medium">{(ticket.severity_probabilities.P3 * 100).toFixed(0)}%</span>
              </div>
              <div className="w-full bg-gray-100 rounded-full h-1.5">
                <div
                  className="bg-green-500 h-1.5 rounded-full"
                  style={{ width: `${ticket.severity_probabilities.P3 * 100}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
