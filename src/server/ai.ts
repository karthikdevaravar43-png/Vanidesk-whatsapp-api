import { GoogleGenAI } from '@google/genai';
import {
  appendMessage,
  createBooking,
  getBusinessConfig,
  getConversationMessages,
} from './db.ts';
import type { Booking, BookingSource, BusinessConfig, ToolCallRecord } from '../types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function buildSystemPrompt(config: BusinessConfig): string {
  return `
You are the polite, concise WhatsApp receptionist for ${config.name}.
Address: ${config.address}
Timings: ${config.timings}
Services & Pricing:
${config.services}
Doctor / Owner Callback Line: ${config.escalation_phone || 'Clinic front desk'}

Rules:
1. Always reply in the SAME language the user writes in (English, Kannada, Hindi, Tamil, Telugu, Kanglish, Hinglish, etc.).
2. Keep replies short, friendly, and clear (2–4 lines max, suitable for WhatsApp).
3. If the user wants to book an appointment, collect their name, service needed, and preferred date/time, then call \`book_appointment\`.
4. If the user has an urgent medical emergency or complaint, politely say the doctor/owner will call them back shortly.
`.trim();
}

const BOOK_APPOINTMENT_TOOL = {
  type: 'function' as const,
  name: 'book_appointment',
  description: 'Save a confirmed appointment request into the clinic database.',
  parameters: {
    type: 'object',
    properties: {
      customer_name: {
        type: 'string',
        description: 'Full name of the patient or customer booking the appointment.',
      },
      service: {
        type: 'string',
        description: 'The dental or clinic service requested (e.g., General Checkup, Teeth Cleaning, Root Canal, Braces Consultation).',
      },
      preferred_datetime: {
        type: 'string',
        description: 'Preferred appointment date and time as stated by the customer (e.g., Tomorrow 5:00 PM, Saturday 11:00 AM).',
      },
    },
    required: ['customer_name', 'service', 'preferred_datetime'],
  },
};

export interface ReceptionistReplyResult {
  reply: string;
  toolCalls: ToolCallRecord[];
  createdBookings: Booking[];
}

export async function generateAiReply(
  customerPhone: string,
  userText: string,
  channel: 'whatsapp' | 'simulator'
): Promise<ReceptionistReplyResult> {
  const ai = getAiClient();
  const config = getBusinessConfig();
  const systemInstruction = buildSystemPrompt(config);

  // Load recent conversation turns before saving the current user turn (keep last 9 prior + current = 10 turns)
  const priorMessages = getConversationMessages(customerPhone, 9);

  // Save incoming user message
  appendMessage({
    customer_phone: customerPhone,
    role: 'user',
    content: userText,
    channel,
  });

  // Build stateless input turns preserving conversation history
  const conversationTurns = priorMessages.map((msg) => ({
    type: msg.role === 'user' ? ('user_input' as const) : ('model_output' as const),
    content: [{ type: 'text' as const, text: msg.content }],
  }));

  const currentUserTurn = {
    type: 'user_input' as const,
    content: [{ type: 'text' as const, text: userText }],
  };

  let interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: [...conversationTurns, currentUserTurn],
    system_instruction: systemInstruction,
    tools: [BOOK_APPOINTMENT_TOOL],
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const executedToolCalls: ToolCallRecord[] = [];
  const createdBookings: Booking[] = [];
  const accumulatedSteps: unknown[] = [...(interaction.steps ?? [])];

  // Handle function_call steps if requested by Gemini
  for (let round = 0; round < 3; round += 1) {
    const functionCalls = (interaction.steps ?? []).filter(
      (step): step is Extract<typeof step, { type: 'function_call' }> =>
        step.type === 'function_call'
    );

    if (functionCalls.length === 0) {
      break;
    }

    const resultSteps = functionCalls.map((call) => {
      const args = (call.arguments ?? {}) as Record<string, unknown>;
      if (call.name === 'book_appointment') {
        const customerName = String(args.customer_name ?? 'Guest');
        const service = String(args.service ?? 'General Consultation');
        const preferredDatetime = String(args.preferred_datetime ?? 'Next available slot');
        const source: BookingSource = channel === 'whatsapp' ? 'whatsapp' : 'simulator';

        const booking = createBooking({
          customer_phone: customerPhone,
          customer_name: customerName,
          service,
          preferred_datetime: preferredDatetime,
          source,
        });

        createdBookings.push(booking);
        const resultText = `Booked for ${booking.customer_name} (${booking.service}) on ${booking.preferred_datetime}. Booking ID: #${booking.id}.`;

        executedToolCalls.push({
          name: 'book_appointment',
          arguments: {
            customer_name: customerName,
            service,
            preferred_datetime: preferredDatetime,
          },
          result: resultText,
          bookingId: booking.id,
        });

        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify({ status: 'confirmed', booking_id: booking.id, message: resultText }),
        };
      }

      return {
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({ error: `Unknown tool: ${call.name}` }),
      };
    });

    accumulatedSteps.push(...resultSteps);

    interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      input: [...conversationTurns, currentUserTurn, ...(accumulatedSteps as any[])],
      system_instruction: systemInstruction,
      tools: [BOOK_APPOINTMENT_TOOL],
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    if (interaction.steps) {
      accumulatedSteps.push(...interaction.steps);
    }
  }

  const replyText =
    interaction.output_text?.trim() ||
    'Thanks for messaging us! Our team will get back to you shortly.';

  appendMessage({
    customer_phone: customerPhone,
    role: 'model',
    content: replyText,
    tool_calls: executedToolCalls,
    channel,
  });

  return {
    reply: replyText,
    toolCalls: executedToolCalls,
    createdBookings,
  };
}
