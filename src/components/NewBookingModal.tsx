import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Booking } from '../types.ts';

interface NewBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (booking: Booking) => void;
  suggestedServices: string[];
}

export function NewBookingModal({
  isOpen,
  onClose,
  onCreated,
  suggestedServices,
}: NewBookingModalProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [service, setService] = useState(suggestedServices[0] || 'General Checkup');
  const [preferredDatetime, setPreferredDatetime] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const resp = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: customerName,
          customer_phone: customerPhone || 'Walk-in',
          service,
          preferred_datetime: preferredDatetime,
          notes,
        }),
      });
      const data = (await resp.json()) as { booking?: Booking; error?: string };
      if (!resp.ok || !data.booking) {
        throw new Error(data.error || 'Could not create booking.');
      }

      onCreated(data.booking);
      setCustomerName('');
      setCustomerPhone('');
      setPreferredDatetime('');
      setNotes('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save booking.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-booking-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 id="new-booking-title" className="text-base font-semibold text-slate-900">
            New Appointment
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="booking-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Patient Name
            </label>
            <input
              id="booking-name"
              type="text"
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="e.g. Ananya Kulkarni"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div>
            <label htmlFor="booking-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
              Phone Number
            </label>
            <input
              id="booking-phone"
              type="text"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="+91 98450 11223"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div>
            <label htmlFor="booking-service" className="block text-xs font-medium text-slate-700 mb-1.5">
              Service Needed
            </label>
            <input
              id="booking-service"
              type="text"
              required
              list="clinic-services-datalist"
              value={service}
              onChange={(e) => setService(e.target.value)}
              placeholder="General Checkup"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
            <datalist id="clinic-services-datalist">
              {suggestedServices.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>

          <div>
            <label htmlFor="booking-time" className="block text-xs font-medium text-slate-700 mb-1.5">
              Preferred Date & Time
            </label>
            <input
              id="booking-time"
              type="text"
              required
              value={preferredDatetime}
              onChange={(e) => setPreferredDatetime(e.target.value)}
              placeholder="Tomorrow, 5:00 PM"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div>
            <label htmlFor="booking-notes" className="block text-xs font-medium text-slate-700 mb-1.5">
              Notes (Optional)
            </label>
            <input
              id="booking-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="First-time consultation"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'Saving...' : 'Create Booking'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
