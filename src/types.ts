export type BookingStatus = 'confirmed' | 'completed' | 'cancelled';
export type BookingSource = 'whatsapp' | 'simulator' | 'manual';

export interface Booking {
  id: number;
  customer_phone: string;
  customer_name: string;
  service: string;
  preferred_datetime: string;
  status: BookingStatus;
  notes: string;
  source: BookingSource;
  created_at: string;
}

export interface BusinessConfig {
  name: string;
  address: string;
  timings: string;
  services: string;
  escalation_phone: string;
  updated_at: string;
}

export interface ToolCallRecord {
  name: string;
  arguments: Record<string, string>;
  result: string;
  bookingId?: number;
}

export interface ChatMessage {
  id: number;
  customer_phone: string;
  role: 'user' | 'model';
  content: string;
  tool_calls: ToolCallRecord[];
  channel: 'whatsapp' | 'simulator';
  created_at: string;
}

export interface ConversationSummary {
  customer_phone: string;
  last_message: string;
  last_role: 'user' | 'model';
  message_count: number;
  channel: 'whatsapp' | 'simulator';
  updated_at: string;
}

export interface WebhookEvent {
  id: number;
  method: 'GET' | 'POST';
  status_code: number;
  summary: string;
  payload: string;
  created_at: string;
}

export interface SystemStatus {
  hasGeminiKey: boolean;
  hasWhatsappToken: boolean;
  hasPhoneNumberId: boolean;
  verifyToken: string;
  webhookUrl: string;
}
