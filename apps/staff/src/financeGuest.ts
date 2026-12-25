import '@cms/core/styles.css';
import logo from '@cms/core/logo.jpg';
import { applyTheme, choseGuestRole, focusQuiet, headerHtml, installDropdowns, installMenuFocus, installHeaderNavigation, syncHeaderLocation, installNav, installScrollLock, MockStore, rememberGuestRole, stagingDirectEntry, teacherContactsHref, toggleHeaderSearch, toggleHeaderTheme } from '@cms/core';
import { installFinancePdfPreview } from './financePdfPreview';
import { FinanceMessages } from './financeMessages';
import { OfficeFinance } from './officeFinance';
import { openFinanceProfile } from './financeProfiles';

// A fictional view only. Do not turn this marker into permission for school data.
const root = document.getElementById('app')!;
const direct = stagingDirectEntry();
const currentAccount = () => direct || choseGuestRole('finance') ? 'finance:guest-fixture' : '';
const finance = new OfficeFinance(true);
const inbox = direct ? new FinanceMessages(new MockStore('staff', true, 'cms-portal-guest-v1')) : null;
let messagesOpen = false, bellOpen = false;
const url = new URL(location.href);
if (direct || url.searchParams.get('role') === 'finance') rememberGuestRole('finance');
if (url.searchParams.get('role') === 'finance') {
  history.replaceState(null, '', '/explore/finance/');
}
applyTheme();
installMenuFocus();
installHeaderNavigation();
installDropdowns();
installScrollLock();
if (direct) { installNav(); installFinancePdfPreview(root); }
let openView: Parameters<OfficeFinance['searchItems']>[0] | undefined;
let menuOpen = false, menuView: 'main' | 'switch' = 'main';
const viewFromPath = () => location.pathname.match(/^\/explore\/finance\/([a-z]+)\/?$/)?.[1] ?? 'balances';
const pathForView = (view: string) => view === 'balances' ? '/explore/finance/' : `/explore/finance/${view}/`;
const navigateToView = (view: string) => {
  if (location.pathname !== pathForView(view)) history.pushState(null, '', pathForView(view));
  syncHeaderLocation();
};
function topHtml() {
  const account = currentAccount();
  return headerHtml({ logo, homeHref:'/explore/', destinations: [
    {label:'Finance',href:pathForView('balances')}, {label:'Extras invoices',href:pathForView('extras')},
    {label:'Staff invoices',href:pathForView('staff')}, {label:'Bursary report',href:pathForView('bursary')},
    {label:'Payment exceptions',href:pathForView('exceptions')}, {label:'Payment reminders',href:pathForView('reminders')},
    {label:'Deposits',href:pathForView('deposits')},
    ...(direct ? [{ label: 'Teachers', href: teacherContactsHref('finance') }] : []),
  ], session: account ? { userId: account, name: 'Finance', role: 'finance', email: '' } : null,
    open: menuOpen && !!account, view: menuView, demo: false, guest: true, search: direct,
    messages: inbox ? {unread:inbox.unread,active:messagesOpen,act:'finance-messages'} : undefined,
    notices: inbox ? {items:inbox.notices,open:bellOpen,showLog:false} : undefined });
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
  const workspace = root.querySelector<HTMLElement>('#finance-workspace')!;
  if (inbox && messagesOpen) { workspace.innerHTML = '<main class="pr-shell" id="finance-inbox"></main>'; inbox.mount(workspace.querySelector('main')!, updateHeader); }
  else { finance.showView(viewFromPath()); openView = finance.mount(workspace, currentAccount, direct, navigateToView); }
}
root.addEventListener('click', e => {
  const trigger = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  const act = trigger?.dataset.act;
  const showMessages = (id = '') => {
    if (!messagesOpen) history.pushState(null, '', location.href);
    inbox?.open(id); messagesOpen = true; bellOpen = menuOpen = false; render();
    focusQuiet(root.querySelector<HTMLElement>(id ? '#finance-thread-title' : '#finance-messages-title'));
  };
  if (act === 'home') { location.assign('/explore/'); return; }
  if (direct && act === 'search' && trigger) {
    toggleHeaderSearch(trigger, () => [
      ...finance.searchItems((view, invoice) => {
        if (messagesOpen) { messagesOpen = false; render(); }
        openView?.(view, invoice);
      }, (kind, name) => {
        const workspace = root.querySelector<HTMLElement>('#finance-workspace');
        const profileTrigger = root.querySelector<HTMLElement>('#finance-top [data-act=search]');
        if (workspace && profileTrigger) openFinanceProfile(workspace, profileTrigger, kind, name);
      }),
      {id:'finance-messages',label:'Messages',open:()=>showMessages()},
    ]);
    return;
  }
  if (inbox && act === 'finance-messages') { if (messagesOpen) { messagesOpen = false; render(); focusQuiet(root.querySelector<HTMLElement>('.pr-head h1')); } else showMessages(); return; }
  if (inbox && act === 'bell') { bellOpen = !bellOpen; menuOpen = false; updateHeader(); return; }
  if (inbox && act === 'noticeopen' && trigger?.dataset.id) { showMessages(trigger.dataset.id); return; }
  if (inbox && act === 'noticesread') { inbox.readAll(); updateHeader(); return; }
  if (act === 'theme') { toggleHeaderTheme(root); }
  else if (act === 'menu' && currentAccount()) { menuOpen = !menuOpen; bellOpen = false; menuView = 'main'; updateHeader(); }
  else if (act === 'menuswitch' && menuOpen) { menuView = 'switch'; updateHeader(); }
  else if (act === 'menuback') { menuView = 'main'; updateHeader(); }
  else if (act === 'menuclose') { const bell = bellOpen; menuOpen = bellOpen = false; updateHeader(); if (bell) focusQuiet(root.querySelector<HTMLElement>('.hd-bell')); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && (menuOpen || bellOpen)) { const bell = bellOpen; menuOpen = bellOpen = false; updateHeader(); if (bell) focusQuiet(root.querySelector<HTMLElement>('.hd-bell')); } });
window.addEventListener('popstate', () => {
  if (messagesOpen) { messagesOpen = false; bellOpen = false; }
  render();
  if (!messagesOpen) focusQuiet(root.querySelector<HTMLElement>('.pr-head h1'));
});
window.addEventListener('storage', () => { if (!currentAccount()) render(); });
window.addEventListener('pageshow', () => { if (!currentAccount()) render(); });
render();
