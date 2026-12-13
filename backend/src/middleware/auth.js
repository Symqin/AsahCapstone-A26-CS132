import { verifyAdminToken } from '../auth/adminToken.js';
import { ApiError } from '../lib/ApiError.js';

const BEARER_TOKEN = /^Bearer\s+(\S+)$/i;

export async function requireAdmin(req, _res, next) {
  try {
    const match = BEARER_TOKEN.exec((req.get('authorization') ?? '').trim());

    if (!match) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Token admin tidak ditemukan.');
    }

    try {
      const payload = await verifyAdminToken(match[1]);
      req.admin = { username: payload.username ?? payload.sub };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(401, 'UNAUTHORIZED', 'Token admin tidak valid atau sudah kedaluwarsa.');
    }

    return next();
  } catch (error) {
    return next(error);
  }
}
