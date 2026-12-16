import { stagingDirectEntry } from '../../../packages/core/src/stagingDirectEntry';
import { mayStartGuest } from '../../../packages/core/src/guestBoot';
if (await mayStartGuest()) {
  if (import.meta.env.VITE_PORTAL_ADMISSIONS_REVIEW === '1' && stagingDirectEntry() && ['/explore/admissions/','/explore/admissions/guide/'].includes(location.pathname)) await import('./admissionsGuest');
  else if (import.meta.env.VITE_PORTAL_GUEST_TARGET === 'staging' && location.pathname.startsWith('/explore/finance/')) await import('./financeGuest');
  else await import('./main');
} else {
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = 'This view is unavailable.';
  document.getElementById('app')?.append(message);
}
