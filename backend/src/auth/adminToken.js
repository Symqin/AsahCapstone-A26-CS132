import { SignJWT, jwtVerify } from 'jose';
import { ApiError } from '../lib/ApiError.js';

export const ADMIN_TOKEN_TTL_SECONDS = 43_200;
const ALGORITHM = 'HS256';
const ISSUER = 'dee-kitchen';

function encodeSecret(rawSecret) {
  if (!rawSecret) {
    throw new ApiError(503, 'SERVICE_UNAVAILABLE', 'Autentikasi admin belum dikonfigurasi.');
  }
  return new TextEncoder().encode(rawSecret);
}

export async function signAdminToken({
  username,
  secret = process.env.JWT_SECRET,
  ttlSeconds = ADMIN_TOKEN_TTL_SECONDS,
} = {}) {
  const key = encodeSecret(secret);
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;

  return new SignJWT({ username })
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuer(ISSUER)
    .setSubject(username)
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(key);
}

export async function verifyAdminToken(token) {
  const { payload } = await jwtVerify(token, encodeSecret(process.env.JWT_SECRET), {
    algorithms: [ALGORITHM],
    issuer: ISSUER,
  });
  return payload;
}
