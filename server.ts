import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  clearConversation,
  createBooking,
  deleteBooking,
  getBusinessConfig,
  getConversationMessages,
  initDatabase,
  listBookings,
  listConversations,
  listWebhookEvents,
  logWebhookEvent,
  updateBooking,
  updateBusinessConfig,
} from './src/server/db.ts';
import { generateAiReply } from './src/server/ai.ts';
import type { BookingStatus } from './src/types.ts';

const PORT = 3000;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || 'vanidesk_verify_123';

initDatabase();

async function sendWhatsAppMessage(toPhone: string, text: string): Promise<{ sent: boolean; reason?: string }> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneNumberId = process.env.PHONE_NUMBER_ID;

  if (!token || !phoneNumberId) {
    return {
      sent: false,
      reason: 'WHATSAPP_TOKEN or PHONE_NUMBER_ID not configured; reply recorded locally.',
    };
  }

  const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: toPhone,
      type: 'text',
      text: { body: text },
    }),
  });

  if (!resp.ok) {
    const errBody = await resp.text();
    throw new Error(`Meta Graph API error (${resp.status}): ${errBody}`);
  }

  return { sent: true };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // --- Meta WhatsApp Webhook Verification ---
  app.get('/webhook', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token === VERIFY_TOKEN && typeof challenge === 'string') {
      logWebhookEvent({
        method: 'GET',
        status_code: 200,
        summary: 'Meta webhook verification succeeded',
        payload: { mode, verify_token: '***', challenge },
      });
      res.status(200).type('text/plain').send(challenge);
      return;
    }

    logWebhookEvent({
      method: 'GET',
      status_code: 403,
      summary: 'Meta webhook verification failed (invalid token or mode)',
      payload: { mode, token_provided: Boolean(token) },
    });
    res.status(403).json({ detail: 'Verification failed' });
  });

  // --- Incoming WhatsApp Messages ---
  app.post('/webhook', async (req, res) => {
    const body = req.body as Record<string, unknown>;
    try {
      const entries = (body?.entry as Array<Record<string, unknown>>) ?? [];
      const entry = entries[0];
      const changes = (entry?.changes as Array<Record<string, unknown>>) ?? [];
      const changeValue = (changes[0]?.value as Record<string, unknown>) ?? {};
      const messages = changeValue?.messages as Array<Record<string, unknown>> | undefined;

      if (!messages || messages.length === 0) {
        logWebhookEvent({
          method: 'POST',
          status_code: 200,
          summary: 'Ignored non-message webhook event (e.g. delivery status)',
          payload: body,
        });
        res.json({ status: 'ignored' });
        return;
      }

      const msg = messages[0];
      const sender = String(msg.from ?? 'unknown');
      const msgType = String(msg.type ?? 'unknown');

      let incomingText = '';
      if (msgType === 'text') {
        const textObj = msg.text as Record<string, unknown> | undefined;
        incomingText = String(textObj?.body ?? '');
      } else {
        incomingText =
          '[Customer sent a voice note or media file — ask them politely to type briefly while voice support is being enabled]';
      }

      const result = await generateAiReply(sender, incomingText, 'whatsapp');
      const dispatch = await sendWhatsAppMessage(sender, result.reply);

      logWebhookEvent({
        method: 'POST',
        status_code: 200,
        summary: `Processed ${msgType} message from ${sender}${result.createdBookings.length > 0 ? ` · Created ${result.createdBookings.length} booking` : ''}`,
        payload: {
          sender,
          type: msgType,
          incomingText,
          reply: result.reply,
          whatsappDispatch: dispatch,
          bookings: result.createdBookings,
        },
      });

      res.json({
        status: 'ok',
        reply: result.reply,
        whatsappDispatch: dispatch,
        createdBookings: result.createdBookings,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown webhook processing error';
      console.error('Webhook error:', message);
      logWebhookEvent({
        method: 'POST',
        status_code: 500,
        summary: `Webhook error: ${message}`,
        payload: body,
      });
      res.status(500).json({ status: 'error', error: message });
    }
  });

  // --- Exact /bookings route from original FastAPI spec ---
  app.get('/bookings', (_req, res) => {
    const bookings = listBookings({ limit: 50 });
    res.json({ bookings });
  });

  // --- Console REST API Routes ---
  app.get('/api/bookings', (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const bookings = listBookings({ search, status, limit: 200 });
    res.json({ bookings });
  });

  app.post('/api/bookings', (req, res) => {
    const { customer_phone, customer_name, service, preferred_datetime, notes } = req.body as {
      customer_phone?: string;
      customer_name?: string;
      service?: string;
      preferred_datetime?: string;
      notes?: string;
    };

    if (!customer_name?.trim() || !service?.trim() || !preferred_datetime?.trim()) {
      res.status(400).json({ error: 'Name, service, and preferred date/time are required.' });
      return;
    }

    const booking = createBooking({
      customer_phone: customer_phone || 'Walk-in',
      customer_name,
      service,
      preferred_datetime,
      notes,
      source: 'manual',
    });

    res.status(201).json({ booking });
  });

  app.patch('/api/bookings/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const { status, notes } = req.body as { status?: BookingStatus; notes?: string };
    const updated = updateBooking(id, { status, notes });
    if (!updated) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    res.json({ booking: updated });
  });

  app.delete('/api/bookings/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'Invalid booking ID.' });
      return;
    }

    const deleted = deleteBooking(id);
    if (!deleted) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    res.json({ deleted: true });
  });

  app.get('/api/config', (req, res) => {
    const config = getBusinessConfig();
    const host = req.get('host');
    const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const baseUrl = process.env.APP_URL || (host ? `${protocol}://${host}` : `http://localhost:${PORT}`);

    res.json({
      config,
      system: {
        hasGeminiKey: Boolean(process.env.GEMINI_API_KEY),
        hasWhatsappToken: Boolean(process.env.WHATSAPP_TOKEN),
        hasPhoneNumberId: Boolean(process.env.PHONE_NUMBER_ID),
        verifyToken: VERIFY_TOKEN,
        webhookUrl: `${baseUrl.replace(/\/$/, '')}/webhook`,
      },
    });
  });

  app.put('/api/config', (req, res) => {
    const { name, address, timings, services, escalation_phone } = req.body as Partial<{
      name: string;
      address: string;
      timings: string;
      services: string;
      escalation_phone: string;
    }>;

    const updated = updateBusinessConfig({
      name,
      address,
      timings,
      services,
      escalation_phone,
    });

    res.json({ config: updated });
  });

  app.get('/api/conversations', (_req, res) => {
    const conversations = listConversations();
    res.json({ conversations });
  });

  app.get('/api/conversations/:phone', (req, res) => {
    const phone = decodeURIComponent(req.params.phone);
    const messages = getConversationMessages(phone, 100);
    res.json({ messages });
  });

  app.delete('/api/conversations/:phone', (req, res) => {
    const phone = decodeURIComponent(req.params.phone);
    const cleared = clearConversation(phone);
    res.json({ cleared });
  });

  app.post('/api/simulate-chat', async (req, res) => {
    const { phone, message } = req.body as { phone?: string; message?: string };
    const customerPhone = phone?.trim() || '+91 98450 11223';
    const userMessage = message?.trim();

    if (!userMessage) {
      res.status(400).json({ error: 'Message text cannot be empty.' });
      return;
    }

    try {
      const result = await generateAiReply(customerPhone, userMessage, 'simulator');
      const messages = getConversationMessages(customerPhone, 100);
      res.json({
        reply: result.reply,
        toolCalls: result.toolCalls,
        createdBookings: result.createdBookings,
        messages,
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to generate AI receptionist reply.';
      console.error('Simulate chat error:', err);
      res.status(500).json({ error: errorMsg });
    }
  });

  app.get('/api/webhook-events', (_req, res) => {
    const events = listWebhookEvents(25);
    res.json({ events });
  });

  // --- Vite Middleware (Dev) or Static Assets (Prod) ---
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VaniDesk server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VaniDesk server:', err);
  process.exit(1);
});
