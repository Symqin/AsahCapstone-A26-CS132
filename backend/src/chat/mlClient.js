import { ApiError } from '../lib/ApiError.js';

const DEFAULT_TIMEOUT_MS = 15000;

function unavailable() {
  return new ApiError(503, 'AI_UNAVAILABLE', 'Dee Bot sedang tidak tersedia. Coba lagi sebentar lagi.');
}

function mlConfig() {
  const baseUrl = process.env.ML_SERVICE_URL;
  const key = process.env.INTERNAL_API_KEY;
  if (!baseUrl || !key) return null;
  const timeoutMs = Number(process.env.ML_SERVICE_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS;
  return { baseUrl: baseUrl.replace(/\/+$/, ''), key, timeoutMs };
}

export async function askMlService({ message, history, menuContext }, fetchImpl = fetch) {
  const config = mlConfig();
  if (!config) throw unavailable();

  let res;
  try {
    res = await fetchImpl(`${config.baseUrl}/v1/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-internal-key': config.key },
      body: JSON.stringify({ message, history, menu_context: menuContext }),
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error) {
    console.error('[ml-service] tidak bisa dihubungi:', error.name);
    throw unavailable();
  }

  if (!res.ok) {
    console.error(`[ml-service] status ${res.status}`);
    throw unavailable();
  }

  let body;
  try {
    body = await res.json();
  } catch {
    throw unavailable();
  }

  if (typeof body?.reply !== 'string' || !body.reply.trim() || typeof body.intent !== 'string') {
    console.error('[ml-service] respons tidak sesuai kontrak');
    throw unavailable();
  }
  return body;
}

export async function checkMlHealth(fetchImpl = fetch) {
  const config = mlConfig();
  if (!config) return 'down';
  try {
    const res = await fetchImpl(`${config.baseUrl}/health`, { signal: AbortSignal.timeout(2000) });
    if (!res.ok) return 'down';
    const body = await res.json();
    return body?.status === 'ok' && body?.model_loaded ? 'ok' : 'down';
  } catch {
    return 'down';
  }
}
