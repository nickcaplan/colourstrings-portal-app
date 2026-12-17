import { stagingDirectEntry } from './stagingDirectEntry';

const parityOrigins = new Set([
  'https://colourstrings-portal-staging.pages.dev',
  'https://colourstrings-portal.pages.dev',
]);

/** Fictional Explore only. This cannot open an authenticated route or choose a database. */
export function admissionsGuestAvailable(): boolean {
  if (import.meta.env.VITE_PORTAL_ADMISSIONS_REVIEW !== '1') return false;
  if (import.meta.env.VITE_PORTAL_CONTRACT_CANDIDATE !== '1') return stagingDirectEntry();
  return import.meta.env.VITE_PORTAL_PUBLIC_ENTRY === '1'
    && import.meta.env.VITE_PORTAL_SHARED_PRELAUNCH === '1'
    && import.meta.env.MODE === 'portal-guest'
    && parityOrigins.has(location.origin);
}

export function isAdmissionsGuestRoute(pathname: string): boolean {
  return admissionsGuestAvailable() && (pathname === '/explore/admissions/' || pathname === '/explore/admissions/guide/');
}
