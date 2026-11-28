import { Router } from 'express';
import { ApiError } from '../lib/ApiError.js';

const router = Router();

router.post('/', (_req, _res, next) => {
  next(new ApiError(503, 'SERVICE_UNAVAILABLE', 'Layanan Dee Bot belum dikonfigurasi.'));
});

export default router;
