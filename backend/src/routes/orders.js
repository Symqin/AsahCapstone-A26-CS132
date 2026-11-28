import { Router } from 'express';
import { ApiError } from '../lib/ApiError.js';

const router = Router();

router.post('/whatsapp-link', (_req, _res, next) => {
  next(new ApiError(503, 'SERVICE_UNAVAILABLE', 'Layanan pemesanan belum dikonfigurasi.'));
});

export default router;
