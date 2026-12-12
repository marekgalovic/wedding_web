import { Buffer } from 'node:buffer';
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

function signature(uuid, secret) {
  if (typeof secret !== 'string' || !/^[0-9a-f]{64}$/i.test(secret)) {
    throw new Error('SIGNING_KEY must be 32 random bytes encoded as 64 hex characters.');
  }
  return createHmac('sha256', Buffer.from(secret, 'hex')).update(uuid).digest();
}

export function createSignedUuid(secret) {
  const uuid = Buffer.from(randomUUID().replaceAll('-', ''), 'hex');
  return Buffer.concat([uuid, signature(uuid, secret)]).toString('base64url');
}

export function verifyToken(token, secret) {
  if (!/^[A-Za-z0-9_-]{64}$/.test(token)) return false;
  const bytes = Buffer.from(token, 'base64url');
  return timingSafeEqual(bytes.subarray(16), signature(bytes.subarray(0, 16), secret));
}
