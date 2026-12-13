import { mayStartGuest } from '../../../packages/core/src/guestBoot';
if (await mayStartGuest()) {
  await import('./main');
} else {
  const message = document.createElement('p');
  message.setAttribute('role', 'alert');
  message.textContent = 'This view is unavailable.';
  document.getElementById('app')?.append(message);
}
