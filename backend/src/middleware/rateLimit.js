import { ApiError } from '../lib/ApiError.js';

export function rateLimit({
  limit,
  windowMs = 60_000,
  now = () => Date.now(),
  message = 'Terlalu banyak pesan. Tunggu sebentar lalu coba lagi.',
}) {
  const hits = new Map();

  return (req, res, next) => {
    const time = now();
    const key = req.ip ?? 'unknown';
    let entry = hits.get(key);
    if (!entry || time >= entry.resetAt) {
      entry = { count: 0, resetAt: time + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;

    if (hits.size > 10_000) {
      for (const [ip, value] of hits) if (time >= value.resetAt) hits.delete(ip);
    }

    if (entry.count > limit) {
      res.set('Retry-After', String(Math.ceil((entry.resetAt - time) / 1000)));
      return next(new ApiError(429, 'RATE_LIMITED', message));
    }
    return next();
  };
}
