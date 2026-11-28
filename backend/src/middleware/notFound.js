import { ApiError } from '../lib/ApiError.js';

export function notFoundHandler(_req, _res, next) {
  next(new ApiError(404, 'NOT_FOUND', 'Endpoint tidak ditemukan.'));
}
