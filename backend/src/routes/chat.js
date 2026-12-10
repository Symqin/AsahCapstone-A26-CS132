import { Router } from 'express';
import { supabaseChatStore, sessionNotFound } from '../chat/history.js';
import { toAssistantRecord, toHistoryMessage, toMenuContext } from '../chat/mapper.js';
import { askMlService } from '../chat/mlClient.js';
import { ApiError } from '../lib/ApiError.js';
import { rateLimit } from '../middleware/rateLimit.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTEXT_MESSAGES = 10;

function badRequest(message, details = []) {
  return new ApiError(400, 'BAD_REQUEST', message, details);
}

function parseChatBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Body harus berupa objek JSON.');
  }
  const details = [];
  const extra = Object.keys(body).filter((key) => !['message', 'sessionId'].includes(key));
  for (const key of extra) details.push({ field: key, message: 'Field tidak dikenal.' });

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) details.push({ field: 'message', message: 'Pesan wajib diisi.' });
  else if (message.length > 500) details.push({ field: 'message', message: 'Pesan maksimal 500 karakter.' });

  const { sessionId } = body;
  if (sessionId !== undefined && (typeof sessionId !== 'string' || !UUID.test(sessionId))) {
    details.push({ field: 'sessionId', message: 'sessionId harus UUID.' });
  }

  if (details.length) throw badRequest('Isian chat tidak valid.', details);
  return { message, sessionId };
}

export function createChatRouter({
  store = supabaseChatStore,
  askMl = askMlService,
  chatLimiter = rateLimit({ limit: 20 }),
  historyLimiter = rateLimit({ limit: 60 }),
} = {}) {
  const router = Router();

  router.post('/', chatLimiter, async (req, res, next) => {
    try {
      const { message, sessionId } = parseChatBody(req.body);

      let history = [];
      if (sessionId) {
        if (!(await store.findActiveSession(sessionId))) throw sessionNotFound();
        const rows = await store.latestMessages(sessionId, CONTEXT_MESSAGES);
        history = rows.map((row) => ({ role: row.role, content: row.content }));
      }

      const menus = await store.listMenus();
      const availableSlugs = new Set(menus.filter((menu) => menu.is_available).map((menu) => menu.slug));

      const ml = await askMl({ message, history, menuContext: toMenuContext(menus) });
      const assistant = toAssistantRecord(ml, availableSlugs);

      const activeSessionId = sessionId ?? (await store.createSession()).id;
      let saved;
      try {
        saved = await store.saveExchange(activeSessionId, message, assistant);
      } catch (error) {
        if (!sessionId) await store.deleteSession(activeSessionId).catch(() => {});
        throw error;
      }

      return res.json({
        data: {
          sessionId: activeSessionId,
          messageId: saved.id,
          reply: assistant.content,
          intent: assistant.intent,
          confidence: assistant.confidence,
          route: assistant.route,
          action: assistant.action,
          recommendation: assistant.recommendation,
          degraded: assistant.degraded,
          createdAt: saved.created_at,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/:sessionId/messages', historyLimiter, async (req, res, next) => {
    try {
      const { sessionId } = req.params;
      if (!UUID.test(sessionId)) throw badRequest('sessionId harus UUID.');

      const unknown = Object.keys(req.query).filter((key) => key !== 'limit');
      if (unknown.length) throw badRequest('Query parameter tidak dikenal.');

      let limit = 20;
      if (req.query.limit !== undefined) {
        limit = Number(req.query.limit);
        if (typeof req.query.limit !== 'string' || !Number.isInteger(limit) || limit < 1 || limit > 50) {
          throw badRequest('limit harus bilangan bulat 1–50.');
        }
      }

      if (!(await store.findActiveSession(sessionId))) throw sessionNotFound();
      const rows = await store.latestMessages(sessionId, limit);
      const messages = rows.map(toHistoryMessage);
      return res.json({ data: { sessionId, messages, count: messages.length } });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export default createChatRouter();
