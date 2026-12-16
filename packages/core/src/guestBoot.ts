import { stagingDirectEntry } from "./stagingDirectEntry";

/** The exploration entry is compiled separately and needs an exact host and fictional-mode marker. */
export async function mayStartGuest(fetchRuntime: typeof fetch = fetch): Promise<boolean> {
  const { hostname, pathname, protocol } = location;
  const local = hostname === '127.0.0.1' || hostname === 'localhost';
  const entryMode = import.meta.env.VITE_PORTAL_PUBLIC_ENTRY === '1';
  const environment = import.meta.env.VITE_PORTAL_GUEST_TARGET === 'production' ? 'production' : 'staging';
  const expectedHost = environment === 'production' ? 'colourstrings-portal.pages.dev' : 'staging.colourstrings-portal.pages.dev';
  const sharedPreview = entryMode && import.meta.env.VITE_PORTAL_SHARED_PRELAUNCH === '1';
  const knownPreviewHost = hostname === 'colourstrings-portal.pages.dev' || hostname === 'staging.colourstrings-portal.pages.dev';
  const validHost = sharedPreview ? (knownPreviewHost || stagingDirectEntry()) && protocol === 'https:' : local || (hostname === expectedHost && protocol === 'https:');
  const finance = entryMode && environment === 'staging' && pathname.startsWith('/explore/finance/');
  const admissions = import.meta.env.VITE_PORTAL_ADMISSIONS_REVIEW === '1' && stagingDirectEntry() && ['/explore/admissions/','/explore/admissions/guide/'].includes(pathname);
  if (!validHost ||
      (!finance && !admissions && !/^\/explore\/(?:$|(?:staff|parents)(?:\/|$))/.test(pathname))) return false;
  try {
    const request: RequestInit = { cache: 'no-store', redirect: 'error', credentials: 'omit' };
    const manifest = await fetchRuntime(entryMode ? '/explore/guest-config.json' : '/explore/staging-guest.json', request);
    if (!manifest.ok || !manifest.headers.get('content-type')?.includes('application/json')) return false;
    const marker = await manifest.json();
    if (marker?.format !== 1 || marker.environment !== (sharedPreview ? 'preview-release' : environment) || marker.data !== 'fictional' || marker.backend !== false || (entryMode && (marker.entry !== 'guest-only' || marker.signIn !== false))) return false;
    const runtime = await fetchRuntime('/portal-runtime.json', request);
    return runtime.status === 404 || (!entryMode && runtime.ok && /\btext\/html\b/i.test(runtime.headers.get('content-type') ?? ''));
  } catch { return false; }
}
