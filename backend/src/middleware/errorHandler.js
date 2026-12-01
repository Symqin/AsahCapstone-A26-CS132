import { ApiError } from '../lib/ApiError.js';

export function errorHandler(error, req, res, _next) {
  if (error instanceof SyntaxError && 'body' in error) {
    return res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Format JSON tidak valid.',
        details: [],
      },
    });
  }

  if (error?.type === 'entity.too.large') {
    return res.status(400).json({
      error: {
        code: 'BAD_REQUEST',
        message: 'Ukuran request terlalu besar.',
        details: [],
      },
    });
  }

  if (!(error instanceof ApiError)) {
    // Jangan log body request: bisa berisi isi chat atau data pemesan.
    console.error(`[${req.method} ${req.path}]`, error);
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
