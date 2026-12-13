import '@cms/core/styles.css';
import logo from '@cms/core/logo.jpg';
import { applyTheme, choseGuestRole, headerHtml, installDropdowns, installMenuFocus, installScrollLock, rememberGuestRole, toggleTheme } from '@cms/core';
import { OfficeFinance } from './officeFinance';

// A fictional view only. Do not turn this marker into permission for school data.
const root = document.getElementById('app')!;
const currentAccount = () => choseGuestRole('finance') ? 'finance:guest-fixture' : '';
const finance = new OfficeFinance(true);
const url = new URL(location.href);
if (url.searchParams.get('role') === 'finance') {
  rememberGuestRole('finance');
  history.replaceState(null, '', '/explore/finance/');
}
applyTheme();
installMenuFocus();
installDropdowns();
installScrollLock();
let menuOpen = false, menuView: 'main' | 'switch' = 'main';
function topHtml() {
  const account = currentAccount();
  return headerHtml({ logo, session: account ? { userId: account, name: 'Finance', role: 'finance', email: '' } : null,
    open: menuOpen && !!account, view: menuView, demo: false, guest: true });
}
function updateHeader() {
  const top = root.querySelector<HTMLElement>('#finance-top');
  if (top) top.innerHTML = topHtml();
}
function render() {
  const account = currentAccount();
  finance.setAccount(account);
  const top = `<div id="finance-top">${topHtml()}</div>`;
  const chooser = '<a class="chg" href="/explore/">Choose a role</a>';
  if (!account) {
    root.innerHTML = `${top}<main class="wrap"><div class="content"><h1>Choose the Finance view</h1>${chooser}</div></main>`;
    return;
  }
  root.innerHTML = `${top}<div class="wrap"><div class="content"><div class="wide"><div id="finance-workspace"></div></div></div></div>`;
  finance.mount(root.querySelector<HTMLElement>('#finance-workspace')!, currentAccount);
}
root.addEventListener('click', e => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'theme') { toggleTheme(); updateHeader(); root.querySelector<HTMLElement>('[data-act="theme"]')?.focus(); }
  else if (act === 'menu' && currentAccount()) { menuOpen = !menuOpen; menuView = 'main'; updateHeader(); }
  else if (act === 'menuswitch' && menuOpen) { menuView = 'switch'; updateHeader(); }
  else if (act === 'menuback') { menuView = 'main'; updateHeader(); }
  else if (act === 'menuclose') { menuOpen = false; updateHeader(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) { menuOpen = false; updateHeader(); } });
window.addEventListener('storage', () => { if (!currentAccount()) render(); });
window.addEventListener('pageshow', () => { if (!currentAccount()) render(); });
render();
