import { getSupabaseAdminClient, getSupabaseClient } from '../db/supabase.js';
import { ApiError } from '../lib/ApiError.js';

const MESSAGE_COLUMNS = 'id, role, content, intent, confidence, route, action, recommendation, degraded, created_at';
const MENU_COLUMNS = 'slug, name, category, description, price, unit, min_qty, is_available, sort_order';
const DEFAULT_IDLE_HOURS = 24;

export function idleCutoff(now = Date.now(), hours = Number(process.env.CHAT_SESSION_IDLE_HOURS) || DEFAULT_IDLE_HOURS) {
  return new Date(now - hours * 60 * 60 * 1000).toISOString();
}

function dbUnavailable() {
  return new ApiError(503, 'SERVICE_UNAVAILABLE', 'Riwayat chat belum dapat diakses.');
}

export function sessionNotFound() {
  return new ApiError(404, 'SESSION_NOT_FOUND', 'Sesi chat tidak ditemukan atau sudah kedaluwarsa.');
}

async function run(query) {
  const { data, error } = await query;
  if (error) {
    if (error.code === 'P0001') throw sessionNotFound();
    console.error('[chat-db]', error.code ?? 'error', error.message);
    throw dbUnavailable();
  }
  return data;
}

export const supabaseChatStore = {
  async listMenus() {
    const { data, error } = await getSupabaseClient()
      .from('menus')
      .select(MENU_COLUMNS)
      .order('sort_order', { ascending: true });
    if (error) throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Data menu belum dapat diakses.');
    return data;
  },

  async findActiveSession(sessionId) {
    return run(
      getSupabaseAdminClient()
        .from('chat_sessions')
        .select('id')
        .eq('id', sessionId)
        .gt('expires_at', new Date().toISOString())
        .gt('last_message_at', idleCutoff())
        .maybeSingle(),
    );
  },

  async createSession() {
    return run(getSupabaseAdminClient().from('chat_sessions').insert({}).select('id').single());
  },

  async deleteSession(sessionId) {
    await run(getSupabaseAdminClient().from('chat_sessions').delete().eq('id', sessionId));
  },

  async latestMessages(sessionId, limit) {
    const rows = await run(
      getSupabaseAdminClient()
        .from('chat_messages')
        .select(MESSAGE_COLUMNS)
        .eq('session_id', sessionId)
        .order('created_at', { ascending: false })
        .limit(limit),
    );
    return rows.reverse();
  },

  async saveExchange(sessionId, userContent, assistant) {
    const now = Date.now();
    const rows = await run(
      getSupabaseAdminClient()
        .from('chat_messages')
        .insert([
          {
            session_id: sessionId,
            role: 'user',
            content: userContent,
            intent: null,
            confidence: null,
            route: null,
            action: null,
            recommendation: null,
            degraded: false,
            created_at: new Date(now).toISOString(),
          },
          { session_id: sessionId, role: 'assistant', ...assistant, created_at: new Date(now + 1).toISOString() },
        ])
        .select('id, role, created_at'),
    );
    return rows.find((row) => row.role === 'assistant');
  },
};
