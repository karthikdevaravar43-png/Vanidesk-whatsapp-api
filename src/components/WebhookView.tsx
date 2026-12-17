import { useEffect, useState } from 'react';
import { Check, Copy, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import type { Booking, SystemStatus, WebhookEvent } from '../types.ts';

interface WebhookViewProps {
  systemStatus: SystemStatus;
  onBookingCreated: (bookings: Booking[]) => void;
}

export function WebhookView({ systemStatus, onBookingCreated }: WebhookViewProps) {
  const [events, setEvents] = useState<WebhookEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [testOutput, setTestOutput] = useState<{ title: string; body: string; ok: boolean } | null>(
    null
  );
  const [runningTest, setRunningTest] = useState<string | null>(null);
  const [expandedEventId, setExpandedEventId] = useState<number | null>(null);

  useEffect(() => {
    void fetchEvents();
  }, []);

  async function fetchEvents() {
    setLoadingEvents(true);
    try {
      const resp = await fetch('/api/webhook-events');
      if (resp.ok) {
        const data = (await resp.json()) as { events: WebhookEvent[] };
        setEvents(data.events);
      }
    } finally {
      setLoadingEvents(false);
    }
  }

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(key);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // ignore clipboard denial
    }
  }

  async function runVerificationTest() {
    setRunningTest('verify');
    setTestOutput(null);
    try {
      const challenge = 'vanidesk_challenge_9042';
      const url = `/webhook?hub.mode=subscribe&hub.verify_token=${encodeURIComponent(
        systemStatus.verifyToken
      )}&hub.challenge=${challenge}`;
      const resp = await fetch(url);
      const text = await resp.text();
      setTestOutput({
        title: `GET /webhook (${resp.status})`,
        body: text,
        ok: resp.ok && text === challenge,
      });
      await fetchEvents();
    } catch (err) {
      setTestOutput({
        title: 'GET /webhook failed',
        body: err instanceof Error ? err.message : 'Request failed',
        ok: false,
      });
    } finally {
      setRunningTest(null);
    }
  }

  async function runSamplePostWebhook(kind: 'text' | 'audio') {
    setRunningTest(kind);
    setTestOutput(null);
    const payload =
      kind === 'text'
        ? {
            object: 'whatsapp_business_account',
            entry: [
              {
                id: 'WHATSAPP_BUSINESS_ACCOUNT_ID',
                changes: [
                  {
                    field: 'messages',
                    value: {
                      messaging_product: 'whatsapp',
                      messages: [
                        {
                          from: '919845099887',
                          id: `wamid.test_${Date.now()}`,
                          timestamp: String(Math.floor(Date.now() / 1000)),
                          type: 'text',
                          text: {
                            body: 'Hi, my name is Karthik. Please book a General Checkup for Friday at 4:00 PM.',
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          }
        : {
            object: 'whatsapp_business_account',
            entry: [
              {
                id: 'WHATSAPP_BUSINESS_ACCOUNT_ID',
                changes: [
                  {
                    field: 'messages',
                    value: {
                      messaging_product: 'whatsapp',
                      messages: [
                        {
                          from: '919845099887',
                          id: `wamid.audio_${Date.now()}`,
                          timestamp: String(Math.floor(Date.now() / 1000)),
                          type: 'audio',
                          audio: { id: 'media_sample_01', mime_type: 'audio/ogg' },
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          };

    try {
      const resp = await fetch('/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as {
        createdBookings?: Booking[];
        [key: string]: unknown;
      };
      if (data.createdBookings && data.createdBookings.length > 0) {
        onBookingCreated(data.createdBookings);
      }
      setTestOutput({
        title: `POST /webhook (${resp.status})`,
        body: JSON.stringify(data, null, 2),
        ok: resp.ok,
      });
      await fetchEvents();
    } catch (err) {
      setTestOutput({
        title: 'POST /webhook failed',
        body: err instanceof Error ? err.message : 'Request failed',
        ok: false,
      });
    } finally {
      setRunningTest(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top 2-Column Endpoint Configuration & Live Tester */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Meta WhatsApp Cloud API Webhook
            </h2>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              Configure these endpoints in your Meta Developer App under WhatsApp &rarr; Configuration to route live patient messages to VaniDesk.
            </p>
          </div>

          <div className="space-y-3.5">
            <div>
              <div className="text-xs font-medium text-slate-700 mb-1">Callback URL</div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800 truncate">
                  {systemStatus.webhookUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('url', systemStatus.webhookUrl)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedField === 'url' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'url' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700 mb-1">Verify Token</div>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg text-slate-800 truncate">
                  {systemStatus.verifyToken}
                </code>
                <button
                  type="button"
                  onClick={() => void copyText('token', systemStatus.verifyToken)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedField === 'token' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-700" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedField === 'token' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-900 mb-3">
              Server Environment Readiness
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-2 flex items-center justify-between">
                <span className="font-mono text-slate-700">GEMINI_API_KEY</span>
                <span
                  className={
                    systemStatus.hasGeminiKey
                      ? 'font-medium text-emerald-700'
                      : 'font-medium text-amber-700'
                  }
                >
                  {systemStatus.hasGeminiKey ? 'Configured in Secrets' : 'Not detected'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="font-mono text-slate-700">WHATSAPP_TOKEN</span>
                <span
                  className={
                    systemStatus.hasWhatsappToken
                      ? 'font-medium text-emerald-700'
                      : 'font-medium text-slate-500'
                  }
                >
                  {systemStatus.hasWhatsappToken
                    ? 'Configured (live replies enabled)'
                    : 'Not set (local log mode)'}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between">
                <span className="font-mono text-slate-700">PHONE_NUMBER_ID</span>
                <span
                  className={
                    systemStatus.hasPhoneNumberId
                      ? 'font-medium text-emerald-700'
                      : 'font-medium text-slate-500'
                  }
                >
                  {systemStatus.hasPhoneNumberId
                    ? 'Configured'
                    : 'Not set (local log mode)'}
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="xl:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Webhook Endpoint Tester</h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Invoke the live Express <code className="font-mono">/webhook</code> handlers directly using authentic Meta Graph API v21.0 payloads.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={runningTest !== null}
                onClick={() => void runVerificationTest()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-teal-700" />
                <span>{runningTest === 'verify' ? 'Verifying...' : 'Test GET Verification'}</span>
              </button>

              <button
                type="button"
                disabled={runningTest !== null}
                onClick={() => void runSamplePostWebhook('text')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {runningTest === 'text' ? 'Running...' : 'Simulate Text Booking Webhook'}
                </span>
              </button>

              <button
                type="button"
                disabled={runningTest !== null}
                onClick={() => void runSamplePostWebhook('audio')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{runningTest === 'audio' ? 'Running...' : 'Simulate Voice Note Fallback'}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 flex flex-col">
            <div className="text-xs font-medium text-slate-700 mb-1.5">Response Output</div>
            {testOutput ? (
              <div
                className={`flex-1 p-3.5 rounded-lg border text-xs font-mono overflow-auto max-h-60 ${
                  testOutput.ok
                    ? 'bg-slate-50 border-slate-200 text-slate-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <div className="font-semibold mb-1.5">{testOutput.title}</div>
                <pre className="whitespace-pre-wrap leading-relaxed">{testOutput.body}</pre>
              </div>
            ) : (
              <div className="flex-1 p-6 rounded-lg border border-dashed border-slate-200 bg-slate-50/50 flex items-center justify-center text-xs text-slate-500 text-center">
                Run any test action above to inspect the live server response.
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Webhook Activity Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Recent Webhook Events</h3>
          </div>
          <button
            type="button"
            onClick={() => void fetchEvents()}
            disabled={loadingEvents}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingEvents ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {events.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No webhook requests recorded yet. Trigger a test webhook above or connect Meta Cloud API.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {events.map((ev) => {
              const isExpanded = expandedEventId === ev.id;
              return (
                <div key={ev.id} className="px-5 py-3 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setExpandedEventId(isExpanded ? null : ev.id)}
                      className="flex items-center gap-3 text-left min-w-0 flex-1"
                    >
                      <span className="font-mono text-xs font-semibold text-slate-700 shrink-0">
                        {ev.method}
                      </span>
                      <span
                        className={`font-mono text-xs font-medium tabular-nums shrink-0 ${
                          ev.status_code >= 400 ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {ev.status_code}
                      </span>
                      <span className="text-xs text-slate-800 truncate">{ev.summary}</span>
                    </button>
                    <span className="text-xs font-mono text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                      {new Date(ev.created_at).toLocaleTimeString()}
                    </span>
                  </div>

                  {isExpanded && (
                    <pre className="mt-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-mono text-slate-700 overflow-x-auto max-h-56">
                      {ev.payload}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
