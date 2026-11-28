import { ApiError } from '../lib/ApiError.js';

export function errorHandler(error, _req, res, _next) {
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Format JSON tidak valid.',
        details: [],
      },
    });
  }

  const apiError = error instanceof ApiError
    ? error
    : new ApiError(500, 'INTERNAL_ERROR', 'Terjadi kesalahan pada server.');

  return res.status(apiError.status).json({
    error: {
      code: apiError.code,
      message: apiError.message,
      details: apiError.details,
    },
  });
}
