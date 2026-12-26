import { esc } from './format';
import { icon, type IconName } from './icons';
import { tourReadOnly } from './tourState';
import { guideDestination } from './guideDestination';
import { installNavigationHistory, presentMenu, closeNavigationPanel, followNavigationLink, navigationLinkSelected, openNavigationPanel, rememberNavigationFocus, restoreNavigationFocus } from './shared-navigation.js';

export interface HeaderDestination { label: string; href: string; guide?: boolean }

function position(href: string): 'within' | 'page' | '' {
  const url = new URL(href, location.href);
  if (url.origin !== location.origin) return '';
  const target = url.pathname.replace(/\/$/, '');
  const current = location.pathname.replace(/\/$/, '');
  if (target === current && (!url.search || url.search === location.search)) return 'page';
  return target && current.startsWith(`${target}/`) ? 'within' : '';
}

const menuIcons: Record<string,IconName> = {
  Home:'home', Register:'register', Registers:'register', Timetable:'calendar', Notes:'note', Messages:'mail',
  Activity:'activity', People:'people', Teachers:'teaching', Rooms:'room', Onboarding:'invite', Reports:'report', Finance:'invoice',
  Invoices:'invoice', 'Extras invoices':'invoice', 'Staff invoices':'invoice', 'Bursary report':'report',
  'Payment exceptions':'report', 'Payment reminders':'mail', Deposits:'invoice', Admissions:'invite', 'User guide':'guide',
};
const li = ({href,label,guide}: HeaderDestination, inMenu = false): string => {
  const selected = position(href);
  return `<li><a href="${esc(href)}"${guide ? " data-portal-guide" : ""}${selected === 'page' ? ' aria-current="page"' : selected === 'within' ? ' class="within"' : ''}>${inMenu ? `<span class="portal-menu-symbol">${icon(menuIcons[label] ?? 'guide')}</span><span>${esc(label)}</span><span class="portal-menu-arrow">${icon('arrow')}</span>` : esc(label)}</a></li>`;
};

export function headerNavigation(destinations: HeaderDestination[], support: HeaderDestination[], themeControl: string, searchIcon: string): { button: string; shortcuts: string; panel: string } {
  const searchControl = searchIcon ? `<button type="button" class="portal-menu-control" data-shared-search aria-label="Search" title="Search" aria-haspopup="dialog" aria-controls="portal-search">${searchIcon}</button>` : '';
  return {
    button: '<button type="button" class="hd-icon" data-shared-menu aria-label="Menu" title="Menu" aria-haspopup="dialog" aria-expanded="false" aria-controls="portal-menu"><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 5h14M3 10h14M3 15h14"/></svg></button>',
    shortcuts: destinations.length ? `<nav class="portal-shortcuts" aria-label="Portal navigation"><ul>${destinations.slice(0,4).map(item=>li(item)).join('')}</ul></nav>` : '',
    panel: `<dialog id="portal-menu" class="portal-search-modal portal-menu" aria-labelledby="portal-menu-title"><div class="portal-search-top"><h2 id="portal-menu-title">Menu</h2><div class="portal-menu-controls">${searchControl}${themeControl}<button class="portal-menu-control" type="button" data-shared-close aria-label="Close" title="Close">${icon('close')}</button></div></div><nav aria-label="Portal navigation"><ul>${[...destinations,...support].map(item=>li(item,true)).join('')}</ul></nav></dialog>`,
  };
}

/** Update the contextual help when an in-place view has no route of its own. */
export function setHeaderGuideContext(href: string): void {
  const head = document.querySelector<HTMLElement>('.portal-shared-head');
  if (!head) return;
  head.dataset.guideContext = href;
  syncHeaderLocation();
}

export function syncHeaderLocation(): void {
  const home = document.querySelector<HTMLAnchorElement>('.portal-shared-head .hd-logo');
  if (!home) return;
  const head = home.closest<HTMLElement>('.portal-shared-head');
  const guideHref = head?.dataset.guideContext ?? guideDestination(head?.dataset.guideRole ?? '',location.pathname);
  for (const guide of Array.from(document.querySelectorAll<HTMLAnchorElement>('a[data-portal-guide]'))) {
    if (guide.getAttribute('href') !== guideHref) guide.setAttribute('href',guideHref);
  }
  const title = document.querySelector<HTMLElement>('.portal-crumb');
  let parent: HTMLAnchorElement | undefined;
  for (const link of Array.from(document.querySelectorAll<HTMLAnchorElement>('.portal-shared-head .hd-logo, .portal-shortcuts a, #portal-menu a'))) {
    const state = position(link.href);
    if (state === 'page') link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
    link.classList.toggle('within',state === 'within');
    if (link.closest('#portal-menu') && state === 'within' && (!parent || parent.href.length < link.href.length)) parent = link;
  }
  if (title) {
    const label = new URL(location.href).pathname.endsWith('/profile') ? 'Profile' : parent?.textContent ?? '';
    title.hidden = !label;
    if (title.textContent !== label) title.textContent = label;
  }
}

export function installHeaderNavigation(): void {
  // Register before the app's popstate handlers so transient Search history
  // is consumed before route rendering (including a return that reopens Search).
  installNavigationHistory();
  let head: HTMLElement | null;
  let shortcuts: HTMLElement | null;
  let consumedUrl: string | undefined;
  const layout = () => {
    if (!head || !shortcuts) return;
    const styles = getComputedStyle(head);
    const controlWidth = Array.from(head.children).filter(el => el !== shortcuts).reduce((sum, el) => sum + el.getBoundingClientRect().width,0);
    const available = head.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
    const required = controlWidth + (head.children.length-1) * parseFloat(styles.columnGap) + (shortcuts.firstElementChild?.getBoundingClientRect().width ?? 0);
    head.classList.toggle('portal-no-shortcuts',required > available - 10);
  };
  const size = typeof ResizeObserver === 'function' ? new ResizeObserver(layout) : undefined;
  const update = () => {
    const current = document.querySelector<HTMLElement>('.portal-shared-head');
    if (current !== head) {
      size?.disconnect();
      head = current;
      shortcuts = head?.querySelector<HTMLElement>('.portal-shortcuts') ?? null;
      if (head) size?.observe(head);
      if (shortcuts?.firstElementChild) size?.observe(shortcuts.firstElementChild);
      layout();
      syncHeaderLocation();
    }
    if (head && consumedUrl !== location.href && document.querySelector('main h1, main, [role="main"], .content')) {
      consumedUrl = location.href;
      restoreNavigationFocus();
    }
  };
  new MutationObserver(update).observe(document.body,{childList:true,subtree:true});
  update();
  // Keep the tour and its write guard alive when navigating within the same app.
  const followDuringTour = (url: URL): boolean => {
    if (!tourReadOnly() || url.origin !== location.origin) return false;
    const home = head?.querySelector<HTMLAnchorElement>(':scope > .hd-logo');
    if (!home || !/^\/(?:staff|parents)\/$/.test(home.pathname) || !url.pathname.startsWith(home.pathname)) return false;
    history.pushState(null,'',url.href);
    window.dispatchEvent(new PopStateEvent('popstate'));
    return true;
  };
  document.addEventListener('click',event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLElement>('[data-shared-menu]');
    if (button) {
      const panel = document.querySelector<HTMLDialogElement>('#portal-menu');
      if (panel) {
        let unfit: (() => void) | undefined;
        const opened = openNavigationPanel(panel,button,{initial:panel.querySelector<HTMLElement>('[data-shared-close]'),findTrigger:() => document.querySelector('[data-shared-menu]'),onClose:() => unfit?.()});
        if (opened) unfit = presentMenu(panel);
      }
      return;
    }
    const panel = event.target.closest<HTMLDialogElement>('#portal-menu');
    if (panel && event.target.closest('[data-shared-search]')) {
      // Clear the Menu's transient history before opening the role's existing Search.
      void closeNavigationPanel(panel).then(sameRoute => {
        const search = document.querySelector<HTMLButtonElement>('.portal-shared-head [data-act="search"]');
        if (sameRoute && search?.getAttribute('aria-expanded') === 'false') search.click();
      });
      return;
    }
    if (panel && event.target.closest('[data-shared-close]')) { void closeNavigationPanel(panel); return; }
    const link = event.target.closest<HTMLAnchorElement>('a[href]');
    if (panel && link) { void followNavigationLink(event,panel,link,followDuringTour); return; }
    if (link?.closest('.portal-shortcuts,.portal-shared-head .hd-logo') && navigationLinkSelected(event)) {
      const url = new URL(link.href);
      if (url.href === location.href) return;
      rememberNavigationFocus(url);
      if (followDuringTour(url)) event.preventDefault();
    }
  });
}
