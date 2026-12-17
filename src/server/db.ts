import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import type {
  Booking,
  BookingSource,
  BookingStatus,
  BusinessConfig,
  ChatMessage,
  ConversationSummary,
  ToolCallRecord,
  WebhookEvent,
} from '../types.ts';

const DB_PATH = path.resolve(process.cwd(), 'vanidesk.db');
const db = new DatabaseSync(DB_PATH);

export const DEFAULT_BUSINESS_CONFIG: Omit<BusinessConfig, 'updated_at'> = {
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
};

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_phone TEXT NOT NULL,
      customer_name TEXT NOT NULL,
      service TEXT NOT NULL,
      preferred_datetime TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed',
      notes TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'whatsapp',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS business_config (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      name TEXT NOT NULL,
      address TEXT NOT NULL,
      timings TEXT NOT NULL,
      services TEXT NOT NULL,
      escalation_phone TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_phone TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      tool_calls_json TEXT NOT NULL DEFAULT '[]',
      channel TEXT NOT NULL DEFAULT 'simulator',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhook_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      method TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      summary TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const existingConfig = db.prepare('SELECT id FROM business_config WHERE id = 1').get();
  if (!existingConfig) {
    db.prepare(
      `INSERT INTO business_config (id, name, address, timings, services, escalation_phone, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?)`
    ).run(
      DEFAULT_BUSINESS_CONFIG.name,
      DEFAULT_BUSINESS_CONFIG.address,
      DEFAULT_BUSINESS_CONFIG.timings,
      DEFAULT_BUSINESS_CONFIG.services,
      DEFAULT_BUSINESS_CONFIG.escalation_phone,
      new Date().toISOString()
    );
  }
}

export function getBusinessConfig(): BusinessConfig {
  const row = db
    .prepare('SELECT name, address, timings, services, escalation_phone, updated_at FROM business_config WHERE id = 1')
    .get() as unknown as BusinessConfig | undefined;

  if (!row) {
    return {
      ...DEFAULT_BUSINESS_CONFIG,
      updated_at: new Date().toISOString(),
    };
  }
  return row;
}

export function updateBusinessConfig(input: Partial<Omit<BusinessConfig, 'updated_at'>>): BusinessConfig {
  const current = getBusinessConfig();
  const next: BusinessConfig = {
    name: input.name?.trim() || current.name,
    address: input.address?.trim() || current.address,
    timings: input.timings?.trim() || current.timings,
    services: input.services?.trim() || current.services,
    escalation_phone: input.escalation_phone?.trim() ?? current.escalation_phone,
    updated_at: new Date().toISOString(),
  };

  db.prepare(
    `UPDATE business_config
     SET name = ?, address = ?, timings = ?, services = ?, escalation_phone = ?, updated_at = ?
     WHERE id = 1`
  ).run(next.name, next.address, next.timings, next.services, next.escalation_phone, next.updated_at);

  return next;
}

export function createBooking(input: {
  customer_phone: string;
  customer_name: string;
  service: string;
  preferred_datetime: string;
  notes?: string;
  source?: BookingSource;
}): Booking {
  const createdAt = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO bookings (customer_phone, customer_name, service, preferred_datetime, status, notes, source, created_at)
       VALUES (?, ?, ?, ?, 'confirmed', ?, ?, ?)`
    )
    .run(
      input.customer_phone.trim() || 'Not provided',
      input.customer_name.trim(),
      input.service.trim(),
      input.preferred_datetime.trim(),
      input.notes?.trim() ?? '',
      input.source ?? 'whatsapp',
      createdAt
    );

  const id = Number(result.lastInsertRowid);
  const inserted = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as unknown as Booking;
  return inserted;
}

export function listBookings(filters?: { search?: string; status?: string; limit?: number }): Booking[] {
  const limit = filters?.limit ?? 100;
  const rows = db
    .prepare('SELECT * FROM bookings ORDER BY id DESC LIMIT ?')
    .all(limit) as unknown as Booking[];

  return rows.filter((row) => {
    if (filters?.status && filters.status !== 'all' && row.status !== filters.status) {
      return false;
    }
    if (filters?.search && filters.search.trim()) {
      const q = filters.search.trim().toLowerCase();
      return (
        row.customer_name.toLowerCase().includes(q) ||
        row.customer_phone.toLowerCase().includes(q) ||
        row.service.toLowerCase().includes(q) ||
        row.preferred_datetime.toLowerCase().includes(q)
      );
    }
    return true;
  });
}

export function updateBooking(
  id: number,
  updates: { status?: BookingStatus; notes?: string }
): Booking | null {
  const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as unknown as Booking | undefined;
  if (!existing) {
    return null;
  }

  const nextStatus = updates.status ?? existing.status;
  const nextNotes = updates.notes ?? existing.notes;
  db.prepare('UPDATE bookings SET status = ?, notes = ? WHERE id = ?').run(nextStatus, nextNotes, id);
  return db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as unknown as Booking;
}

export function deleteBooking(id: number): boolean {
  const result = db.prepare('DELETE FROM bookings WHERE id = ?').run(id);
  return Number(result.changes) > 0;
}

export function appendMessage(input: {
  customer_phone: string;
  role: 'user' | 'model';
  content: string;
  tool_calls?: ToolCallRecord[];
  channel: 'whatsapp' | 'simulator';
}): ChatMessage {
  const createdAt = new Date().toISOString();
  const toolCallsJson = JSON.stringify(input.tool_calls ?? []);
  const res = db
    .prepare(
      `INSERT INTO messages (customer_phone, role, content, tool_calls_json, channel, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(input.customer_phone, input.role, input.content, toolCallsJson, input.channel, createdAt);

  return {
    id: Number(res.lastInsertRowid),
    customer_phone: input.customer_phone,
    role: input.role,
    content: input.content,
    tool_calls: input.tool_calls ?? [],
    channel: input.channel,
    created_at: createdAt,
  };
}

export function getConversationMessages(customerPhone: string, limit = 50): ChatMessage[] {
  const rows = db
    .prepare(
      `SELECT id, customer_phone, role, content, tool_calls_json, channel, created_at
       FROM messages
       WHERE customer_phone = ?
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(customerPhone, limit) as Array<{
    id: number;
    customer_phone: string;
    role: 'user' | 'model';
    content: string;
    tool_calls_json: string;
    channel: 'whatsapp' | 'simulator';
    created_at: string;
  }>;

  return rows.reverse().map((r) => ({
    id: r.id,
    customer_phone: r.customer_phone,
    role: r.role,
    content: r.content,
    tool_calls: safeParseToolCalls(r.tool_calls_json),
    channel: r.channel,
    created_at: r.created_at,
  }));
}

export function listConversations(): ConversationSummary[] {
  const rows = db
    .prepare(
      `SELECT
         m.customer_phone,
         m.content AS last_message,
         m.role AS last_role,
         m.channel,
         m.created_at AS updated_at,
         counts.message_count
       FROM messages m
       INNER JOIN (
         SELECT customer_phone, MAX(id) AS max_id, COUNT(*) AS message_count
         FROM messages
         GROUP BY customer_phone
       ) counts ON m.id = counts.max_id
       ORDER BY m.id DESC`
    )
    .all() as unknown as ConversationSummary[];

  return rows;
}

export function clearConversation(customerPhone: string): number {
  const res = db.prepare('DELETE FROM messages WHERE customer_phone = ?').run(customerPhone);
  return Number(res.changes);
}

export function logWebhookEvent(input: {
  method: 'GET' | 'POST';
  status_code: number;
  summary: string;
  payload: unknown;
}): WebhookEvent {
  const createdAt = new Date().toISOString();
  const payloadStr = typeof input.payload === 'string' ? input.payload : JSON.stringify(input.payload, null, 2);
  const res = db
    .prepare(
      `INSERT INTO webhook_events (method, status_code, summary, payload, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(input.method, input.status_code, input.summary, payloadStr, createdAt);

  return {
    id: Number(res.lastInsertRowid),
    method: input.method,
    status_code: input.status_code,
    summary: input.summary,
    payload: payloadStr,
    created_at: createdAt,
  };
}

export function listWebhookEvents(limit = 25): WebhookEvent[] {
  return db
    .prepare('SELECT * FROM webhook_events ORDER BY id DESC LIMIT ?')
    .all(limit) as unknown as WebhookEvent[];
}

function safeParseToolCalls(raw: string): ToolCallRecord[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
