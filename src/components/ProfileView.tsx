import { useEffect, useState, type FormEvent } from 'react';
import { Check, Save } from 'lucide-react';
import { ClinicAvatar } from './ClinicAvatar.tsx';
import type { BusinessConfig } from '../types.ts';

interface ProfileViewProps {
  config: BusinessConfig;
  onUpdated: (next: BusinessConfig) => void;
}

const CLIENT_TEMPLATES: Array<{
  label: string;
  values: Omit<BusinessConfig, 'updated_at'>;
}> = [
  {
    label: 'SmileCare Dental (Default)',
    values: {
      name: 'SmileCare Dental Clinic',
      address: 'MG Road, Dharwad, Karnataka',
      timings: 'Mon–Sat, 9:30 AM to 8:00 PM (Closed Sunday)',
      services: [
        '- General Checkup: ₹300',
        '- Teeth Cleaning / Scaling: ₹1,000',
        '- Root Canal: starting ₹3,500',
        '- Braces Consultation: ₹500',
      ].join('\n'),
      escalation_phone: '+91 836 244 8100',
    },
  },
  {
    label: 'Prana Physio Studio',
    values: {
      name: 'Prana Physiotherapy & Rehab',
      address: 'Vidyanagar, Hubballi, Karnataka',
      timings: 'Mon–Sat, 8:00 AM to 7:30 PM (Sunday by emergency appointment)',
      services: [
        '- Initial Assessment: ₹400',
        '- Spine & Back Therapy Session: ₹700',
        '- Sports Injury Rehab (5 sessions): ₹3,000',
        '- Dry Needling & Cupping: ₹900',
      ].join('\n'),
      escalation_phone: '+91 836 237 4200',
    },
  },
  {
    label: 'Drishti Eye Care',
    values: {
      name: 'Drishti Eye & Retina Centre',
      address: 'Jayanagar 4th Block, Bengaluru',
      timings: 'Mon–Sun, 9:00 AM to 6:30 PM',
      services: [
        '- Comprehensive Eye Checkup: ₹500',
        '- Contact Lens Fitting: ₹600',
        '- Pediatric Vision Screening: ₹450',
        '- Cataract Surgery Evaluation: ₹800',
      ].join('\n'),
      escalation_phone: '+91 80 2663 9100',
    },
  },
];

export function ProfileView({ config, onUpdated }: ProfileViewProps) {
  const [name, setName] = useState(config.name);
  const [address, setAddress] = useState(config.address);
  const [timings, setTimings] = useState(config.timings);
  const [services, setServices] = useState(config.services);
  const [escalationPhone, setEscalationPhone] = useState(config.escalation_phone);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(config.name);
    setAddress(config.address);
    setTimings(config.timings);
    setServices(config.services);
    setEscalationPhone(config.escalation_phone);
  }, [config]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedNotice(false);

    try {
      const resp = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          address,
          timings,
          services,
          escalation_phone: escalationPhone,
        }),
      });
      const data = (await resp.json()) as { config?: BusinessConfig; error?: string };
      if (!resp.ok || !data.config) {
        throw new Error(data.error || 'Failed to save clinic profile.');
      }
      onUpdated(data.config);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  }

  function applyTemplate(template: Omit<BusinessConfig, 'updated_at'>) {
    setName(template.name);
    setAddress(template.address);
    setTimings(template.timings);
    setServices(template.services);
    setEscalationPhone(template.escalation_phone);
    setSavedNotice(false);
  }

  const compiledPrompt = `You are the polite, concise WhatsApp receptionist for ${name || '...'}.\nAddress: ${address || '...'}\nTimings: ${timings || '...'}\nServices & Pricing:\n${services || '...'}\nDoctor / Owner Callback Line: ${escalationPhone || 'Clinic front desk'}\n\nRules:\n1. Always reply in the SAME language the user writes in (English, Kannada, Hindi, Tamil, Telugu, Kanglish, Hinglish, etc.).\n2. Keep replies short, friendly, and clear (2–4 lines max, suitable for WhatsApp).\n3. If the user wants to book an appointment, collect their name, service needed, and preferred date/time, then call \`book_appointment\`.\n4. If the user has an urgent medical emergency or complaint, politely say the doctor/owner will call them back shortly.`;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <section className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div className="flex items-center gap-3.5">
            <ClinicAvatar clinicName={name || config.name} sizeClass="w-12 h-12" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Business Profile</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Changes take effect immediately across WhatsApp webhooks and the live simulator.
              </p>
            </div>
          </div>
        </div>

        {/* Client Swap Templates */}
        <div className="py-4 border-b border-slate-100 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 mr-1">Swap client preset:</span>
          {CLIENT_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => applyTemplate(tpl.values)}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-md hover:border-teal-600 hover:text-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              {tpl.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSave} className="pt-5 space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="clinic-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Business / Clinic Name
              </label>
              <input
                id="clinic-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
            </div>

            <div>
              <label htmlFor="clinic-escalation" className="block text-xs font-medium text-slate-700 mb-1.5">
                Urgent Callback Line
              </label>
              <input
                id="clinic-escalation"
                type="text"
                value={escalationPhone}
                onChange={(e) => setEscalationPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <label htmlFor="clinic-address" className="block text-xs font-medium text-slate-700 mb-1.5">
              Clinic Address
            </label>
            <input
              id="clinic-address"
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div>
            <label htmlFor="clinic-timings" className="block text-xs font-medium text-slate-700 mb-1.5">
              Operating Hours
            </label>
            <input
              id="clinic-timings"
              type="text"
              required
              value={timings}
              onChange={(e) => setTimings(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div>
            <label htmlFor="clinic-services" className="block text-xs font-medium text-slate-700 mb-1.5">
              Services & Pricing
            </label>
            <textarea
              id="clinic-services"
              rows={5}
              required
              value={services}
              onChange={(e) => setServices(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono leading-relaxed bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
            />
          </div>

          <div className="flex items-center justify-between pt-2">
            <div className="text-xs text-slate-500">
              {savedNotice ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                  <Check className="w-3.5 h-3.5" />
                  Profile saved to database
                </span>
              ) : (
                <span>
                  Last updated {new Date(config.updated_at).toLocaleString()}
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </div>
        </form>
      </section>

      <aside className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Compiled Receptionist Prompt</h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          This system instruction is sent server-side on every incoming WhatsApp message alongside the{' '}
          <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">
            book_appointment
          </code>{' '}
          function declaration.
        </p>
        <pre className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed">
          {compiledPrompt}
        </pre>
      </aside>
    </div>
  );
}
