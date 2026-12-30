import { createHmac, timingSafeEqual } from 'crypto';

/**
 * A browser link cannot send a token, so the gateway hands a signed-in user links that carry their own proof:
 * an expiry time and a signature over the path, the other query values and that time.
 */
const LINK_LIFETIME_MS = 8 * 60 * 60 * 1000;

/** Only these read-only routes can be linked to. */
const LINKABLE = /^\/(minio\/download\/|diagnostics\/runs\/[^/]+\/report$|diagnostics\/compare\/report$)/i;

const key = (): string => {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is required to sign links');
  return `links:${secret}`;
};

const signature = (url: URL, expires: string): string => {
  const query = [...url.searchParams]
    .filter(([name]) => name !== 'exp' && name !== 'sig')
    .map(([name, value]) => `${name}=${value}`)
    .sort()
    .join('&');
  return createHmac('sha256', key()).update(`${url.pathname}\n${query}\n${expires}`).digest('base64url');
};

const parse = (path: string): URL => new URL(path, 'http://gateway.invalid');

export const isLinkable = (path: unknown): path is string =>
  typeof path === 'string' && path.startsWith('/') && !path.startsWith('//') && LINKABLE.test(parse(path).pathname);

export const signPath = (path: string, expiresAt: number = Date.now() + LINK_LIFETIME_MS): string => {
  const url = parse(path);
  const expires = String(expiresAt);
  url.searchParams.set('exp', expires);
  url.searchParams.set('sig', signature(url, expires));
  return `${url.pathname}${url.search}`;
};

export const hasValidSignature = (originalUrl: string): boolean => {
  if (!isLinkable(originalUrl)) return false;
  const url = parse(originalUrl);
  const expires = url.searchParams.get('exp') ?? '';
  const sent = Buffer.from(url.searchParams.get('sig') ?? '');
  if (!(Number(expires) > Date.now()) || !process.env.SESSION_SECRET) return false;
  const expected = Buffer.from(signature(url, expires));
  return sent.length === expected.length && timingSafeEqual(sent, expected);
};
