import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CalendarCheck2,
  Check,
  MessageSquare,
  Phone,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import { ClinicAvatar } from './ClinicAvatar.tsx';
import type {
  Booking,
  BusinessConfig,
  ChatMessage,
  ConversationSummary,
} from '../types.ts';

interface SimulatorViewProps {
  config: BusinessConfig;
  onBookingCreated: (bookings: Booking[]) => void;
  onNavigateToBookings: () => void;
}

const SAMPLE_PROMPTS = [
  {
    label: 'English Booking',
    text: 'Hi! My name is Aarav. Can I book Teeth Cleaning for tomorrow at 5:30 PM?',
  },
  {
    label: 'Kannada',
    text: 'ನಮಸ್ಕಾರ, ನಾಳೆ ಬೆಳಿಗ್ಗೆ 11 ಗಂಟೆಗೆ ಜನರಲ್ ಚೆಕಪ್ ಬುಕ್ ಮಾಡಬಹುದಾ? ನನ್ನ ಹೆಸರು ಕಾವ್ಯಾ.',
  },
  {
    label: 'Kanglish',
    text: 'Hello, braces consultation fee eshtu? Nale evening 6 PM slot idiya?',
  },
  {
    label: 'Hinglish',
    text: 'Namaste, mujhe Root Canal ka cost janna hai aur Saturday 10 AM appointment chahiye. Mera naam Rohan hai.',
  },
  {
    label: 'Urgent Pain',
    text: 'Doctor, I have severe tooth pain and swelling since morning. Please help urgently!',
  },
];

export function SimulatorView({
  config,
  onBookingCreated,
  onNavigateToBookings,
}: SimulatorViewProps) {
  const [activePhone, setActivePhone] = useState('+91 98450 11223');
  const [customPhoneInput, setCustomPhoneInput] = useState('+91 98450 11223');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [draft, setDraft] = useState('');
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recentBookings, setRecentBookings] = useState<Booking[]>([]);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void fetchConversations();
  }, []);

  useEffect(() => {
    void fetchMessages(activePhone);
  }, [activePhone]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  async function fetchConversations() {
    try {
      const resp = await fetch('/api/conversations');
      if (resp.ok) {
        const data = (await resp.json()) as { conversations: ConversationSummary[] };
        setConversations(data.conversations);
      }
    } catch {
      // ignore initial list failure
    }
  }

  async function fetchMessages(phone: string) {
    setLoadingMessages(true);
    setError(null);
    try {
      const resp = await fetch(`/api/conversations/${encodeURIComponent(phone)}`);
      if (resp.ok) {
        const data = (await resp.json()) as { messages: ChatMessage[] };
        setMessages(data.messages);
      }
    } catch {
      setError('Could not load conversation history.');
    } finally {
      setLoadingMessages(false);
    }
  }

  async function sendMessage(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    setSending(true);
    setError(null);
    setDraft('');

    // Optimistic user bubble
    const optimisticMsg: ChatMessage = {
      id: Date.now(),
      customer_phone: activePhone,
      role: 'user',
      content: trimmed,
      tool_calls: [],
      channel: 'simulator',
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMsg]);

    try {
      const resp = await fetch('/api/simulate-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: activePhone,
          message: trimmed,
        }),
      });
      const data = (await resp.json()) as {
        messages?: ChatMessage[];
        createdBookings?: Booking[];
        error?: string;
      };

      if (!resp.ok) {
        throw new Error(data.error || 'AI receptionist failed to respond.');
      }

      if (data.messages) {
        setMessages(data.messages);
      }
      if (data.createdBookings && data.createdBookings.length > 0) {
        setRecentBookings((prev) => [...data.createdBookings!, ...prev]);
        onBookingCreated(data.createdBookings);
      }
      await fetchConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
      // Re-sync actual DB messages on error
      await fetchMessages(activePhone);
    } finally {
      setSending(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(draft);
  }

  function handleSwitchPhone(e: FormEvent) {
    e.preventDefault();
    const clean = customPhoneInput.trim();
    if (clean) {
      setActivePhone(clean);
    }
  }

  async function handleClearThread() {
    setError(null);
    try {
      await fetch(`/api/conversations/${encodeURIComponent(activePhone)}`, {
        method: 'DELETE',
      });
      setMessages([]);
      await fetchConversations();
    } catch {
      setError('Failed to clear conversation.');
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
      {/* Main WhatsApp Receptionist Chat Panel */}
      <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col min-h-[640px] max-h-[calc(100vh-140px)] overflow-hidden">
        {/* Chat Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4 bg-white">
          <div className="flex items-center gap-3 min-w-0">
            <ClinicAvatar clinicName={config.name} sizeClass="w-10 h-10" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">{config.name}</h2>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>WhatsApp Business Receptionist</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{activePhone}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <form onSubmit={handleSwitchPhone} className="flex items-center gap-1.5">
              <label htmlFor="patient-phone-input" className="sr-only">
                Patient phone number
              </label>
              <input
                id="patient-phone-input"
                type="text"
                value={customPhoneInput}
                onChange={(e) => setCustomPhoneInput(e.target.value)}
                placeholder="+91 98450 11223"
                className="w-36 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                Switch
              </button>
            </form>

            <button
              type="button"
              onClick={handleClearThread}
              disabled={messages.length === 0 || sending}
              title="Clear thread"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded-lg hover:text-red-700 hover:border-red-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Multilingual Test Prompts Bar */}
        <div className="px-5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2 overflow-x-auto">
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            Quick test:
          </span>
          {SAMPLE_PROMPTS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={sending}
              onClick={() => void sendMessage(preset.text)}
              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-teal-600 hover:text-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Chat Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F3F5F4]">
          {loadingMessages ? (
            <div className="space-y-3 py-6">
              <div className="h-12 w-2/3 bg-slate-200/70 rounded-xl animate-pulse" />
              <div className="h-14 w-1/2 ml-auto bg-teal-100/60 rounded-xl animate-pulse" />
            </div>
          ) : messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12">
              <div className="w-11 h-11 rounded-full bg-white border border-slate-200 flex items-center justify-center text-teal-700 mb-3">
                <MessageSquare className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">
                Start a WhatsApp reception session
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Message {config.name} in English, Kannada, Hindi, Tamil, Telugu, Kanglish, or Hinglish. When you share your name, service, and preferred slot, the receptionist books directly into SQLite.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div key={msg.id} className="space-y-2">
                  <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[78%] rounded-xl px-4 py-2.5 border ${
                        isUser
                          ? 'bg-[#DCFCE7] border-[#BBF7D0] text-slate-900'
                          : 'bg-white border-slate-200 text-slate-900'
                      }`}
                    >
                      <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                      <div className="flex items-center justify-end gap-1.5 mt-1 text-[11px] text-slate-500 tabular-nums">
                        <span>{msg.channel === 'whatsapp' ? 'WhatsApp' : 'Simulator'}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {new Date(msg.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isUser && <Check className="w-3 h-3 text-teal-700" />}
                      </div>
                    </div>
                  </div>

                  {msg.tool_calls && msg.tool_calls.length > 0 && (
                    <div className="flex justify-start">
                      <div className="max-w-[78%] bg-teal-50/90 border border-teal-200 rounded-lg px-3.5 py-2 text-xs text-teal-900 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2 min-w-0">
                          <CalendarCheck2 className="w-4 h-4 text-teal-700 shrink-0" />
                          <span className="truncate font-medium">
                            Tool executed: {msg.tool_calls[0].result}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={onNavigateToBookings}
                          className="text-teal-800 hover:text-teal-950 font-medium underline underline-offset-2 whitespace-nowrap shrink-0"
                        >
                          View Ledger
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex justify-start">
              <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-500">
                Receptionist is replying...
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Error Banner */}
        {error && (
          <div className="px-5 py-2.5 bg-red-50 border-t border-red-200 text-xs text-red-700 flex items-center justify-between gap-4">
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError(null)}
              className="font-medium underline whitespace-nowrap shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={handleFormSubmit}
          className="p-3.5 border-t border-slate-200 bg-white flex items-center gap-2.5"
        >
          <label htmlFor="chat-composer" className="sr-only">
            Type a patient WhatsApp message
          </label>
          <input
            id="chat-composer"
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={sending}
            placeholder="Type a message in English, Kannada, Hindi, Kanglish..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </section>

      {/* Right Context & Threads Column */}
      <aside className="xl:col-span-4 flex flex-col gap-6">
        {/* Active Patient Threads */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Patient Threads</h3>
            <button
              type="button"
              onClick={() => void fetchConversations()}
              className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-100 transition-colors"
              title="Refresh threads"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {conversations.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No saved threads yet. Send a message or click a quick test prompt to start.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {conversations.map((conv) => {
                const isSelected = conv.customer_phone === activePhone;
                return (
                  <button
                    key={conv.customer_phone}
                    type="button"
                    onClick={() => {
                      setActivePhone(conv.customer_phone);
                      setCustomPhoneInput(conv.customer_phone);
                    }}
                    className={`w-full text-left py-2.5 px-2.5 rounded-lg transition-colors flex items-start justify-between gap-3 ${
                      isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="text-xs font-mono font-medium text-slate-900 tabular-nums truncate">
                          {conv.customer_phone}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate mt-0.5">{conv.last_message}</p>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                      {conv.message_count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Session Bookings Created */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Bookings From Chat</h3>
            <button
              type="button"
              onClick={onNavigateToBookings}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap shrink-0"
            >
              <span>All bookings</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentBookings.length === 0 ? (
            <p className="text-xs text-slate-500 leading-relaxed">
              When the AI collects a patient&apos;s name, service, and preferred slot, it invokes{' '}
              <code className="font-mono text-[11px] bg-slate-100 px-1 py-0.5 rounded">
                book_appointment
              </code>{' '}
              and logs the booking here.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentBookings.slice(0, 4).map((b) => (
                <div key={b.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">
                      {b.customer_name}
                    </span>
                    <span className="text-[11px] font-mono text-teal-700 tabular-nums shrink-0">
                      #{b.id}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
                    <span>{b.service}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{b.preferred_datetime}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Clinic Context */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Active Clinic Knowledge</h3>
          <div className="text-xs text-slate-600 space-y-1.5">
            <p>
              <span className="font-medium text-slate-800">Address:</span> {config.address}
            </p>
            <p>
              <span className="font-medium text-slate-800">Timings:</span> {config.timings}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100">
            <div className="text-xs font-medium text-slate-800 mb-1.5">Services & Pricing</div>
            <pre className="text-xs font-mono text-slate-600 whitespace-pre-wrap leading-relaxed">
              {config.services}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
}
