import { createHash, createHmac, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

export const sha = (value: string): string => createHash('sha256').update(value).digest('hex');
export const newToken = (): string => randomBytes(32).toString('base64url');
export const digits = (count: number): string => Array.from({ length: count }, () => randomInt(10)).join('');
export const sign = (value: string, secret: string): string => createHmac('sha256', secret).update(value).digest('base64url').slice(0, 27);

export function same(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString('base64')}.${(await derive(password, salt, 64)).toString('base64')}`;
}

export async function checkPassword(password: string, stored: string | null): Promise<boolean> {
  // Work is done even without a stored password, so the time taken gives nothing away.
  const [salt, hash] = (stored ?? `${'A'.repeat(24)}.${'A'.repeat(88)}`).split('.') as [string, string];
  const actual = await derive(password, Buffer.from(salt, 'base64'), 64);
  const expected = Buffer.from(hash, 'base64');
  return !!stored && actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Small in-memory limiter: `take` returns false once a key passes its allowance. */
export function limiter(max: number, windowMs: number): { take: (key: string) => boolean } {
  const hits = new Map<string, { count: number; resets: number }>();
  return {
    take(key) {
      const now = Date.now();
      if (hits.size > 5000) for (const [name, entry] of hits) if (entry.resets < now) hits.delete(name);
      const entry = hits.get(key);
      if (!entry || entry.resets < now) {
        hits.set(key, { count: 1, resets: now + windowMs });
        return true;
      }
      entry.count += 1;
      return entry.count <= max;
    },
  };
}

/** The picture type from its first bytes. The name and type sent by the client are not trusted. */
export function imageType(bytes: Uint8Array): string | null {
  const start = Buffer.from(bytes.subarray(0, 12));
  if (start.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (start.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (start.toString('latin1', 0, 4) === 'RIFF' && start.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
