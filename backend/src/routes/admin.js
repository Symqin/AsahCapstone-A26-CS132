import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import multer from 'multer';
import { ADMIN_TOKEN_TTL_SECONDS, signAdminToken } from '../auth/adminToken.js';
import { getSupabaseAdminClient } from '../db/supabase.js';
import { ApiError } from '../lib/ApiError.js';
import { requireAdmin } from '../middleware/auth.js';
import { rateLimit } from '../middleware/rateLimit.js';

const DUMMY_HASH = '$2b$10$8ydrRobX28Nn8BRLeM2nqelpbCtvoH31P2Hl/.lpbZ2yN6aprggqu';
const BUCKET = 'menu-images';
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

const uploadImage = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      callback(null, true);
      return;
    }
    const error = new Error('Tipe foto tidak didukung.');
    error.code = 'UNSUPPORTED_IMAGE_TYPE';
    callback(error);
  },
}).single('file');

function parseUpload(req, res, next) {
  uploadImage(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    if (error.code === 'LIMIT_FILE_SIZE') {
      next(new ApiError(422, 'VALIDATION_ERROR', 'Foto terlalu besar.', [
        { field: 'file', message: 'Ukuran foto maksimal 2 MB.' },
      ]));
      return;
    }
    if (error.code === 'UNSUPPORTED_IMAGE_TYPE' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      next(new ApiError(422, 'VALIDATION_ERROR', 'Tipe foto tidak didukung.', [
        { field: 'file', message: 'Gunakan foto JPG, PNG, atau WebP pada field "file".' },
      ]));
      return;
    }
    next(error);
  });
}

function sniffImageType(buffer) {
  if (!buffer || buffer.length < 12) return null;
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'png';
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpeg';
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function parseCredentials(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'BAD_REQUEST', 'Body harus berupa objek JSON.');
  }

  const details = Object.keys(body)
    .filter((key) => !['username', 'password'].includes(key))
    .map((key) => ({ field: key, message: 'Field tidak dikenal.' }));

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username) details.push({ field: 'username', message: 'Username wajib diisi.' });
  else if (username.length > 100) details.push({ field: 'username', message: 'Username maksimal 100 karakter.' });

  if (!password) details.push({ field: 'password', message: 'Password wajib diisi.' });
  else if (password.length > 200) details.push({ field: 'password', message: 'Password maksimal 200 karakter.' });

  if (details.length) throw new ApiError(400, 'BAD_REQUEST', 'Isian login tidak valid.', details);
  return { username, password };
}

export function createAdminRouter({
  loginLimiter = rateLimit({
    limit: 5,
    message: 'Terlalu banyak percobaan masuk. Tunggu 1 menit lalu coba lagi.',
  }),
  comparePassword = bcrypt.compare,
  signToken = signAdminToken,
  getStorage = getSupabaseAdminClient,
  makeObjectName = () => randomUUID(),
} = {}) {
  const router = Router();

  router.post('/session', loginLimiter, async (req, res, next) => {
    try {
      const { username, password } = parseCredentials(req.body);
      const configuredUsername = process.env.ADMIN_USERNAME;
      const passwordHash = process.env.ADMIN_PASSWORD_HASH;

      if (!configuredUsername || !passwordHash) {
        throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Autentikasi admin belum dikonfigurasi.');
      }

      const usernameMatches = username === configuredUsername;
      const passwordMatches = await comparePassword(
        password,
        usernameMatches ? passwordHash : DUMMY_HASH,
      );

      if (!usernameMatches || !passwordMatches) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Username atau password salah.');
      }

      const accessToken = await signToken({ username: configuredUsername });

      return res.json({
        data: {
          accessToken,
          tokenType: 'Bearer',
          expiresIn: ADMIN_TOKEN_TTL_SECONDS,
        },
      });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/uploads', requireAdmin, parseUpload, async (req, res, next) => {
    try {
      if (!req.file) {
        throw new ApiError(422, 'VALIDATION_ERROR', 'Foto wajib dipilih.', [
          { field: 'file', message: 'Pilih foto JPG, PNG, atau WebP.' },
        ]);
      }

      const imageType = sniffImageType(req.file.buffer);
      if (!imageType) {
        throw new ApiError(422, 'VALIDATION_ERROR', 'Isi file bukan gambar yang didukung.', [
          { field: 'file', message: 'Gunakan foto JPG, PNG, atau WebP.' },
        ]);
      }

      const contentType = imageType === 'jpeg' ? 'image/jpeg' : `image/${imageType}`;
      const objectPath = `menus/${makeObjectName()}.${imageType}`;
      const storage = getStorage().storage.from(BUCKET);

      const { error } = await storage.upload(objectPath, req.file.buffer, {
        contentType,
        upsert: false,
        cacheControl: '31536000',
      });

      if (error) {
        throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Foto belum dapat diunggah.');
      }

      const { data } = storage.getPublicUrl(objectPath);
      return res.status(201).json({ data: { imageUrl: data.publicUrl } });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export default createAdminRouter();
