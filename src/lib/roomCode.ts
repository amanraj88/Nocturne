/**
 * Backend-verified room slug pattern (matches src/pages/api/rooms/index.ts).
 */
export const ROOM_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_INPUT_LENGTH = 200;
const MAX_SLUG_LENGTH = 70;

const ALLOWED_ROOM_HOSTS = new Set([
  'nocturne-listen.vercel.app',
  'localhost',
  '127.0.0.1',
]);

function resolveAllowedHost(origin?: string): string | null {
  if (!origin) return null;
  try {
    return new URL(origin).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/**
 * Safely extracts and validates a room slug from raw user input or an invite URL.
 * Returns '' for any malformed, disallowed, or potentially unsafe input.
 */
export function extractRoomCode(raw: string, currentOrigin?: string): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > MAX_INPUT_LENGTH) return '';

  let candidate = '';

  if (/^https?:\/\//i.test(trimmed)) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return '';
    }

    if (parsed.username || parsed.password) {
      return '';
    }

    const hostname = parsed.hostname.toLowerCase();
    const runtimeOrigin =
      currentOrigin ?? (typeof window !== 'undefined' ? window.location.origin : undefined);
    const currentHost = resolveAllowedHost(runtimeOrigin);

    if (!ALLOWED_ROOM_HOSTS.has(hostname) && hostname !== currentHost) {
      return '';
    }

    const pathMatch = parsed.pathname.match(/^\/room\/([^/?#]+)\/?$/);
    if (!pathMatch) return '';

    try {
      candidate = decodeURIComponent(pathMatch[1]);
    } catch {
      return '';
    }
  } else if (trimmed.startsWith('/room/')) {
    const withoutQueryOrHash = trimmed.split(/[?#]/)[0];
    const pathMatch = withoutQueryOrHash.match(/^\/room\/([^/]+)\/?$/);
    if (!pathMatch) return '';

    try {
      candidate = decodeURIComponent(pathMatch[1]);
    } catch {
      return '';
    }
  } else {
    if (
      trimmed.includes('://') ||
      trimmed.includes(':') ||
      trimmed.includes('..') ||
      trimmed.includes('/') ||
      trimmed.includes('\\') ||
      trimmed.includes('%') ||
      trimmed.includes('?') ||
      trimmed.includes('#')
    ) {
      return '';
    }
    candidate = trimmed;
  }

  const normalized = candidate.trim().toLowerCase();
  if (!normalized || normalized.length > MAX_SLUG_LENGTH) return '';
  if (!ROOM_SLUG_REGEX.test(normalized)) return '';

  return normalized;
}
