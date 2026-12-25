/** Only the reviewed, fictional Pages staging build can infer a role from a URL.
 * Callers run after guestBoot has checked the marker and absence of a runtime.
 */
export const stagingDirectEntry = () => import.meta.env.VITE_PORTAL_STAGING_DIRECT_ENTRY === '1'
  && import.meta.env.VITE_PORTAL_PUBLIC_ENTRY === '1'
  && import.meta.env.VITE_PORTAL_GUEST_TARGET === 'staging'
  && import.meta.env.MODE === 'portal-guest' && location.protocol === 'https:'
  && location.hostname === 'colourstrings-portal-staging.pages.dev';

/** The staff app shares its root, and Notes/person pages, between both roles. */
export function roleForStagingStaff(section: string, selected?: string | null): 'teacher' | 'office' | undefined {
  if (['registers', 'rooms', 'people', 'activity'].includes(section)) return 'office';
  if (['register', 'timetable', 'messages'].includes(section)) return 'teacher';
  if (['', 'notes', 'pupils', 'teachers', 'carers'].includes(section)) return selected === 'office' ? 'office' : 'teacher';
  return undefined;
}
