import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { consentCookie, ownerCookie } from '../../shared/analytics.ts';

export const authSeconds = 8 * 60 * 60;
export const sessionCookie = 'portfolio_analytics_admin';

export function digest(secret: string, purpose: string, value: string) {
  return createHmac('sha256', secret)
    .update(purpose)
    .update('\0')
    .update(value)
    .digest('base64url');
}

export function issueSession(secret: string, now: number) {
  const id = randomBytes(32).toString('base64url');
  const value = `${id}.${Math.floor(now / 1000) + authSeconds}`;
  return {
    token: `${value}.${digest(secret, 'admin-cookie', value)}`,
    key: digest(secret, 'admin-key', id),
  };
}

export function checkSession(token: string, secret: string, now: number) {
  const match = /^([\w-]{43})\.(\d{10})\.([\w-]{43})$/.exec(token);
  if (!match || Number(match[2]) <= Math.floor(now / 1000)) return;
  const expected = digest(secret, 'admin-cookie', `${match[1]}.${match[2]}`);
  if (timingSafeEqual(Buffer.from(match[3]), Buffer.from(expected))) {
    return digest(secret, 'admin-key', match[1]);
  }
}

export function cookieValue(request: Request, name: string) {
  const part = request.headers
    .get('cookie')
    ?.split(';')
    .find((item) => item.trimStart().startsWith(`${name}=`));
  return part?.trim().slice(name.length + 1) ?? '';
}

export function sessionCookieName(secure: boolean) {
  return secure ? `__Host-${sessionCookie}` : sessionCookie;
}

export function adminCookie(value: string, seconds: number, secure: boolean) {
  return `${sessionCookieName(secure)}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function ownerPreference(excluded: boolean, secure: boolean) {
  return `${ownerCookie}=${excluded ? 'yes' : ''}; Path=/; Max-Age=${excluded ? 31_536_000 : 0}; SameSite=Strict${secure ? '; Secure' : ''}`;
}

export function ownerExcluded(request: Request) {
  return cookieValue(request, ownerCookie) === 'yes';
}

export function hasConsent(request: Request) {
  return (
    request.headers.get('sec-gpc') !== '1' &&
    cookieValue(request, consentCookie) === 'yes' &&
    !ownerExcluded(request)
  );
}

export function sameOrigin(request: Request) {
  const site = request.headers.get('sec-fetch-site');
  return (
    request.headers.get('origin') === new URL(request.url).origin &&
    (!site || site === 'same-origin')
  );
}
