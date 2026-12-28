import { TEACHER_CONTACTS_PATH, teacherContactsAvailable } from '../../../packages/core/src/teacherContactsRoute';
import { isAdmissionsGuestRoute } from '../../../packages/core/src/admissionsGuestRoute';
import { mayStartGuest } from '../../../packages/core/src/guestBoot';
import { clearReloadGuard, installPreloadErrorHandler, renderViewUnavailable, startView } from '../../../packages/core/src/viewUnavailable';
// A deploy can replace the chunks this page needs; catch that instead of leaving a blank page.
installPreloadErrorHandler();
if (await mayStartGuest()) {
  const mounted = await startView(async () => {
    if (location.pathname === TEACHER_CONTACTS_PATH && teacherContactsAvailable()) await import('./teacherContacts');
    else if (isAdmissionsGuestRoute(location.pathname)) await import('./admissionsGuest');
    else if (import.meta.env.VITE_PORTAL_GUEST_TARGET === 'staging' && location.pathname.startsWith('/explore/finance/')) await import('./financeGuest');
    else await import('./main');
  });
  if (mounted) clearReloadGuard(window.sessionStorage);
} else {
  renderViewUnavailable();
}
