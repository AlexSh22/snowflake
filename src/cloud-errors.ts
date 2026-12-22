/** Codes the screens can translate. Anything else becomes 'failed'. */
const KNOWN = ['not-configured', 'not-signed-in', 'offline', 'bad-code', 'bad-value', 'no-access', 'too-many', 'too-big', 'no-photo', 'login-failed'];

type Raw = { message?: string; name?: string; code?: string; status?: number | string; statusCode?: number | string };
export function toError(e: unknown): Error {
  const x = (e ?? {}) as Raw;
  const text = x.message ?? '';
  const status = Number(x.statusCode ?? x.status ?? 0);
  const as = (code: string) => new Error(code);
  if (KNOWN.includes(text)) return as(text);
  if (/anonymous_provider_disabled|signup_disabled/.test(x.code ?? '')) return as('login-failed');
  if (x.code === '42501' || status === 403 || /row-level security/i.test(text)) return as('no-access');
  if (status === 401 || /^PGRST30[1-3]$/.test(x.code ?? '') || x.name === 'AuthSessionMissingError') return as('not-signed-in');
  if (status === 413 || /exceeded the maximum/i.test(text)) return as('too-big');
  if (/^(23514|23502|22\w{3})$/.test(x.code ?? '')) return as('bad-value');
  if (x.name === 'AuthRetryableFetchError' || /fetch|network|load failed|resolve host|timed? ?out|connection/i.test(text)) return as('offline');
  return as('failed');
}

/** Same rule as private.clean_name in the database. */
export function cleanName(meta: Record<string, unknown> | undefined) {
  for (const v of [meta?.full_name, meta?.name]) {
    const n = typeof v === 'string' ? v.replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim() : '';
    if (n && !n.includes('@')) return [...n].slice(0, 60).join('');
  }
  return 'חבר';
}

/** The one-time code in a login link. Null when the person refused; throws for a link that isn't ours. */
export function loginCode(url: string, back: string): string | null {
  const rest = url.slice(back.length);
  if (!url.startsWith(back) || (rest && !/^\/?[?#]/.test(rest))) throw new Error('login-failed');
  const q = new URLSearchParams(rest.replace(/^\/?[?#]/, '').replace('#', '&'));
  const code = q.get('code');
  if (code && /^[\w-]{8,200}$/.test(code)) return code;
  if (q.get('error') === 'access_denied') return null;
  throw new Error('login-failed');
}

export function imageType(b: Uint8Array) {
  const s = String.fromCharCode(...b.slice(0, 12));
  if (s.startsWith('\u0089PNG')) return 'image/png';
  if (s.startsWith('RIFF') && s.endsWith('WEBP')) return 'image/webp';
  if (s.slice(4, 8) === 'ftyp') return 'image/heic';
  return 'image/jpeg';
}

/** Reads which outside logins are on from Supabase's public settings. */
export function switchedOn(settings: unknown): ('google' | 'facebook')[] {
  const external = (settings as { external?: Record<string, unknown> } | null)?.external ?? {};
  return (['google', 'facebook'] as const).filter((p) => external[p] === true);
}
