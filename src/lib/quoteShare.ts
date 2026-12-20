export const SHARE_TOKEN_REGEX = /^[A-Za-z0-9_-]{16,128}$/;

export function isValidShareToken(token: unknown): token is string {
  return typeof token === 'string' && SHARE_TOKEN_REGEX.test(token.trim());
}

export function buildClientSignatureUrl(origin: string, token: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanToken = token.trim();
  if (!cleanOrigin || !isValidShareToken(cleanToken)) {
    return '';
  }
  return `${cleanOrigin}/?sign=${encodeURIComponent(cleanToken)}`;
}

export function extractShareTokenFromSearch(search: string): string {
  const params = new URLSearchParams(search || '');
  const raw = params.get('sign')?.trim() || '';
  return isValidShareToken(raw) ? raw : '';
}
