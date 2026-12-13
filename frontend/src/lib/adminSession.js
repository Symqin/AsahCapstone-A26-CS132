const STORAGE_KEY = 'dk_admin_session';

function defaultStore() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function isSessionExpired(session, now = Date.now()) {
  return !session || typeof session.expiresAt !== 'number' || session.expiresAt <= now;
}

export function saveAdminSession(data, { now = Date.now(), store = defaultStore() } = {}) {
  const session = {
    accessToken: data.accessToken,
    username: data.username ?? null,
    expiresAt: now + Number(data.expiresIn ?? 0) * 1000,
  };
  store?.setItem(STORAGE_KEY, JSON.stringify(session));
  return session;
}

export function readAdminSession(now = Date.now(), store = defaultStore()) {
  if (!store) return null;

  let session = null;
  try {
    session = JSON.parse(store.getItem(STORAGE_KEY) ?? 'null');
  } catch {
    session = null;
  }

  if (isSessionExpired(session, now)) {
    store.removeItem(STORAGE_KEY);
    return null;
  }
  return session;
}

export function clearAdminSession(store = defaultStore()) {
  store?.removeItem(STORAGE_KEY);
}

export { STORAGE_KEY };
