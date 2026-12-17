import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Download,
  MessageSquare,
  Search,
  Trash2,
} from 'lucide-react';
import type { Booking, BookingStatus } from '../types.ts';

interface BookingsViewProps {
  bookings: Booking[];
  loading: boolean;
  onUpdateStatus: (id: number, status: BookingStatus) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onOpenNewModal: () => void;
  onNavigateToSimulator: () => void;
}

const STATUS_LABELS: Record<BookingStatus, string> = {
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const STATUS_CLASSES: Record<BookingStatus, string> = {
  confirmed: 'text-emerald-700',
  completed: 'text-slate-700',
  cancelled: 'text-red-700',
};

export function BookingsView({
  bookings,
  loading,
  onUpdateStatus,
  onDelete,
  onOpenNewModal,
  onNavigateToSimulator,
}: BookingsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [busyId, setBusyId] = useState<number | null>(null);

  const filteredBookings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.customer_name.toLowerCase().includes(q) ||
        b.customer_phone.toLowerCase().includes(q) ||
        b.service.toLowerCase().includes(q) ||
        b.preferred_datetime.toLowerCase().includes(q)
      );
    });
  }, [bookings, search, statusFilter]);

  const metrics = useMemo(() => {
    const total = bookings.length;
    const confirmed = bookings.filter((b) => b.status === 'confirmed').length;
    const completed = bookings.filter((b) => b.status === 'completed').length;
    const aiBooked = bookings.filter(
      (b) => b.source === 'whatsapp' || b.source === 'simulator'
    ).length;
    return { total, confirmed, completed, aiBooked };
  }, [bookings]);

  function handleExportCsv() {
    const headers = [
      'ID',
      'Patient Name',
      'Phone',
      'Service',
      'Preferred Slot',
      'Status',
      'Source',
      'Created At',
    ];
    const rows = filteredBookings.map((b) => [
      String(b.id),
      escapeCsv(b.customer_name),
      escapeCsv(b.customer_phone),
      escapeCsv(b.service),
      escapeCsv(b.preferred_datetime),
      b.status,
      b.source,
      b.created_at,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vanidesk-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleStatusChange(id: number, next: BookingStatus) {
    setBusyId(id);
    try {
      await onUpdateStatus(id, next);
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(id: number) {
    setBusyId(id);
    try {
      await onDelete(id);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* 4-Column Full-Width KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Total Bookings</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {metrics.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Confirmed Upcoming</div>
          <div className="text-2xl font-semibold text-emerald-700 mt-1 tabular-nums">
            {metrics.confirmed}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Completed Visits</div>
          <div className="text-2xl font-semibold text-slate-900 mt-1 tabular-nums">
            {metrics.completed}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-500">Booked via AI Receptionist</div>
          <div className="text-2xl font-semibold text-teal-700 mt-1 tabular-nums">
            {metrics.aiBooked}
          </div>
        </div>
      </div>

      {/* Main Bookings Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <div className="relative flex-1 max-w-xs">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, service..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'confirmed', 'completed', 'cancelled'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    statusFilter === status
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status === 'all' ? 'All' : STATUS_LABELS[status]}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredBookings.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>Add Booking</span>
            </button>
          </div>
        </div>

        {/* Table Content */}
        {loading ? (
          <div className="p-5 space-y-2.5">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="py-16 px-6 text-center max-w-md mx-auto">
            <h3 className="text-sm font-semibold text-slate-900">
              {bookings.length === 0 ? 'No appointments booked yet' : 'No matching appointments'}
            </h3>
            <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
              {bookings.length === 0
                ? 'Bookings created via WhatsApp webhook, the Live Receptionist chat, or manual desk entry will appear here.'
                : 'Try adjusting your search query or status filter.'}
            </p>
            {bookings.length === 0 && (
              <div className="flex items-center justify-center gap-2.5 mt-5">
                <button
                  type="button"
                  onClick={onNavigateToSimulator}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Test in WhatsApp Simulator</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenNewModal}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Log Manual Entry</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-2.5 px-4">ID</th>
                  <th className="py-2.5 px-4">Patient</th>
                  <th className="py-2.5 px-4">Phone</th>
                  <th className="py-2.5 px-4">Service</th>
                  <th className="py-2.5 px-4">Preferred Slot</th>
                  <th className="py-2.5 px-4">Channel</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80 transition-colors h-11">
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums">
                      #{b.id}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {b.customer_name}
                      {b.notes && (
                        <div className="text-[11px] font-normal text-slate-500 truncate max-w-[180px]">
                          {b.notes}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                      {b.customer_phone}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{b.service}</td>
                    <td className="py-2.5 px-4 text-slate-700 tabular-nums whitespace-nowrap">
                      {b.preferred_datetime}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 capitalize">{b.source}</td>
                    <td className="py-2.5 px-4">
                      <select
                        aria-label={`Status for ${b.customer_name}`}
                        value={b.status}
                        disabled={busyId === b.id}
                        onChange={(e) =>
                          void handleStatusChange(b.id, e.target.value as BookingStatus)
                        }
                        className={`text-xs font-medium bg-transparent border border-slate-200 rounded-md px-2 py-1 focus:outline-none focus:border-teal-700 ${STATUS_CLASSES[b.status]}`}
                      >
                        <option value="confirmed">Confirmed</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void handleDelete(b.id)}
                        title="Delete booking"
                        aria-label={`Delete booking for ${b.customer_name}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded-md hover:bg-red-50 disabled:opacity-40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function escapeCsv(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
