const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL ?? 'http://localhost:3000/api/v1').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details ?? [];
  }
}

export async function request(path, { method = 'GET', body, signal, token } = {}) {
  const headers = {};
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body && !isFormData) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      signal,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
      body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError(0, 'NETWORK_ERROR', 'Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.');
  }

  const json = await response.json().catch(() => null);
  if (!response.ok) {
    const error = json?.error ?? {};
    throw new ApiError(
      response.status,
      error.code ?? 'UNKNOWN_ERROR',
      error.message ?? 'Terjadi kesalahan. Coba lagi sebentar.',
      error.details,
    );
  }
  return json?.data;
}

export async function getMenus(signal) {
  const data = await request('/menus', { signal });
  if (!Array.isArray(data)) {
    throw new ApiError(500, 'BAD_RESPONSE', 'Format data menu dari server tidak sesuai.');
  }
  return data;
}

export function createWhatsAppLink(order) {
  return request('/orders/whatsapp-link', { method: 'POST', body: order });
}

export function getChatHistory(sessionId, signal) {
  return request(`/chat/${encodeURIComponent(sessionId)}/messages?limit=20`, { signal });
}

export function sendChat({ message, sessionId }) {
  return request('/chat', { method: 'POST', body: sessionId ? { message, sessionId } : { message } });
}
