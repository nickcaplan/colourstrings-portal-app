import { mayStartGuest } from '../../../packages/core/src/guestBoot';
import { clearReloadGuard, installPreloadErrorHandler, renderViewUnavailable, startView } from '../../../packages/core/src/viewUnavailable';
// A deploy can replace the chunks this page needs; catch that instead of leaving a blank page.
installPreloadErrorHandler();
if (await mayStartGuest()) {
  const mounted = await startView(() => import('./main'));
  if (mounted) clearReloadGuard(window.sessionStorage);
} else {
  renderViewUnavailable();
}
