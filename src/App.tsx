import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarCheck2,
  CalendarPlus,
  Menu,
  MessageSquare,
  Webhook,
  X,
} from 'lucide-react';
import { BookingsView } from './components/BookingsView.tsx';
import { NewBookingModal } from './components/NewBookingModal.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { SimulatorView } from './components/SimulatorView.tsx';
import { WebhookView } from './components/WebhookView.tsx';
import type {
  Booking,
  BookingStatus,
  BusinessConfig,
  SystemStatus,
} from './types.ts';

type ActiveTab = 'receptionist' | 'bookings' | 'profile' | 'webhook';

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  icon: typeof MessageSquare;
}> = [
  { id: 'receptionist', label: 'Live Receptionist', icon: MessageSquare },
  { id: 'bookings', label: 'Appointments', icon: CalendarCheck2 },
  { id: 'profile', label: 'Clinic Profile', icon: Building2 },
  { id: 'webhook', label: 'WhatsApp Webhook', icon: Webhook },
];

const INITIAL_CONFIG: BusinessConfig = {
  name: 'SmileCare Dental Clinic',
  address: 'MG Road, Dharwad, Karnataka',
  timings: 'Mon–Sat, 9:30 AM to 8:00 PM (Closed Sunday)',
  services:
    '- General Checkup: ₹300\n- Teeth Cleaning / Scaling: ₹1,000\n- Root Canal: starting ₹3,500\n- Braces Consultation: ₹500',
  escalation_phone: '+91 836 244 8100',
  updated_at: new Date().toISOString(),
};

const INITIAL_SYSTEM: SystemStatus = {
  hasGeminiKey: true,
  hasWhatsappToken: false,
  hasPhoneNumberId: false,
  verifyToken: 'vanidesk_verify_123',
  webhookUrl: `${typeof window !== 'undefined' ? window.location.origin : ''}/webhook`,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('receptionist');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [config, setConfig] = useState<BusinessConfig>(INITIAL_CONFIG);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>(INITIAL_SYSTEM);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [newBookingOpen, setNewBookingOpen] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoadingBookings(true);
    try {
      const resp = await fetch('/api/bookings');
      if (resp.ok) {
        const data = (await resp.json()) as { bookings: Booking[] };
        setBookings(data.bookings);
      }
    } finally {
      setLoadingBookings(false);
    }
  }, []);

  const loadConfig = useCallback(async () => {
    try {
      const resp = await fetch('/api/config');
      if (resp.ok) {
        const data = (await resp.json()) as {
          config: BusinessConfig;
          system: SystemStatus;
        };
        setConfig(data.config);
        setSystemStatus(data.system);
      }
    } catch {
      // keep fallback config
    }
  }, []);

  useEffect(() => {
    void loadConfig();
    void loadBookings();
  }, [loadConfig, loadBookings]);

  const suggestedServices = useMemo(() => {
    return config.services
      .split('\n')
      .map((line) => line.replace(/^-\s*/, '').split(':')[0]?.trim())
      .filter(Boolean);
  }, [config.services]);

  async function handleUpdateBookingStatus(id: number, status: BookingStatus) {
    const resp = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { booking: Booking };
      setBookings((prev) => prev.map((b) => (b.id === id ? data.booking : b)));
    }
  }

  async function handleDeleteBooking(id: number) {
    const resp = await fetch(`/api/bookings/${id}`, {
      method: 'DELETE',
    });
    if (resp.ok) {
      setBookings((prev) => prev.filter((b) => b.id !== id));
    }
  }

  function handleBookingsCreated(created: Booking[]) {
    setBookings((prev) => {
      const existingIds = new Set(prev.map((b) => b.id));
      const fresh = created.filter((b) => !existingIds.has(b.id));
      return [...fresh, ...prev];
    });
  }

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab)!;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white border-r border-slate-200">
        <div className="h-14 px-5 border-b border-slate-200 flex items-center">
          <a
            href="/"
            className="text-lg font-bold tracking-tight text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            VaniDesk
          </a>
        </div>

        <nav className="flex-1 p-3 space-y-1" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-teal-50 text-teal-900'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-teal-700' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'bookings' && bookings.length > 0 && (
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {bookings.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-500 space-y-1">
          <div className="font-medium text-slate-800 truncate">{config.name}</div>
          <div className="truncate">{config.address}</div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-64 bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-14 px-5 border-b border-slate-200 flex items-center justify-between">
              <span className="text-lg font-bold tracking-tight text-slate-900 font-display">
                VaniDesk
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label="Close navigation menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-xs font-medium rounded-lg transition-colors ${
                      active
                        ? 'bg-teal-50 text-teal-900'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        className={`w-4 h-4 ${
                          active ? 'text-teal-700' : 'text-slate-400'
                        }`}
                      />
                      <span>{item.label}</span>
                    </span>
                    {item.id === 'bookings' && bookings.length > 0 && (
                      <span className="font-mono text-[11px] tabular-nums text-slate-500">
                        {bookings.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-14 bg-white border-b border-slate-200 px-5 lg:px-8 flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-medium text-slate-900 truncate">{config.name}</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setNewBookingOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <CalendarPlus className="w-3.5 h-3.5" />
              <span>New Booking</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'receptionist' && (
            <SimulatorView
              config={config}
              onBookingCreated={handleBookingsCreated}
              onNavigateToBookings={() => setActiveTab('bookings')}
            />
          )}

          {activeTab === 'bookings' && (
            <BookingsView
              bookings={bookings}
              loading={loadingBookings}
              onUpdateStatus={handleUpdateBookingStatus}
              onDelete={handleDeleteBooking}
              onOpenNewModal={() => setNewBookingOpen(true)}
              onNavigateToSimulator={() => setActiveTab('receptionist')}
            />
          )}

          {activeTab === 'profile' && (
            <ProfileView config={config} onUpdated={(next) => setConfig(next)} />
          )}

          {activeTab === 'webhook' && (
            <WebhookView
              systemStatus={systemStatus}
              onBookingCreated={handleBookingsCreated}
            />
          )}
        </main>
      </div>

      <NewBookingModal
        isOpen={newBookingOpen}
        onClose={() => setNewBookingOpen(false)}
        onCreated={(booking) => handleBookingsCreated([booking])}
        suggestedServices={suggestedServices}
      />
    </div>
  );
}
