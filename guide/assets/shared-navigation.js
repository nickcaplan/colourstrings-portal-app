// Shared by the Portal and the static Guide. No destination or account data lives here.
const STATE_KEY = '__colourstringsNavigationPanel';
const canonical = url => {
  let path = url.pathname;
  if (path.startsWith('/guide/')) path = path.replace(/\/index\.html$/,'/').replace(/\.html$/,'');
  return path + url.search + url.hash;
};
const FOCUS_KEY = 'colourstringsNavigationFocus';
let serial = 0;
let active;
let listening = false;

let suppressReturnUrl;
const focus = node => node?.focus({preventScroll:true});
const visibleControls = panel => [...panel.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')]
  .filter(node => node.tabIndex >= 0 && !node.matches(':disabled') && node.getClientRects().length > 0);

function restorePosition(state) {
  if (location.href !== state.url) return;
  if (window.scrollX !== state.x || window.scrollY !== state.y) {
    window.scrollTo({left:state.x,top:state.y,behavior:'instant'});
  }
  focus(state.trigger.isConnected ? state.trigger : state.findTrigger?.());
}

function retire(state) {
  state.events.abort();
  state.observer.disconnect();
  if (state.panel.open) state.panel.close();
  state.trigger.setAttribute('aria-expanded','false');
  document.documentElement.classList.remove('shared-panel-open');
  state.onClose?.();
}

function complete(state, restore, navigated = false) {
  if (active === state) active = undefined;
  if (!state.retired) { state.retired = true; retire(state); }
  if (restore) restorePosition(state);
  history.scrollRestoration = state.scrollMode;
  state.finish?.(!navigated);
}

function listenForBack() {
  if (listening) return;
  listening = true;
  // Capture keeps transient history entries away from the apps' own route handlers.
  window.addEventListener('popstate',event => {
    const state = active;
    if (!state && suppressReturnUrl === location.href && !event.state?.[STATE_KEY]) {
      suppressReturnUrl = undefined;
      event.stopImmediatePropagation();
      return;
    }
    if (!state) {
      if (event.state?.[STATE_KEY]) {
        const clean = {...event.state}; delete clean[STATE_KEY];
        event.stopImmediatePropagation();
        const nav = window.navigation;
        if (nav) {
          const next = nav.entries()[nav.currentEntry.index + 1];
          if (next) history.forward();
          else { suppressReturnUrl = location.href; history.back(); }
        } else {
          history.replaceState(clean,'');
        }
      }
      return;
    }
    if (location.href === state.url && event.state?.[STATE_KEY] !== state.token) {
      event.stopImmediatePropagation();
      complete(state,state.shouldRestore !== false);
    } else if (location.href !== state.url) {
      complete(state,false,true);
    }
  },true);
  window.addEventListener('pagehide',() => { if (active) complete(active,false,true); });
}

/** Open a transient, labelled native dialog over the current route. */
export function openNavigationPanel(panel,trigger,options = {}) {
  if (active || panel.open || !panel.isConnected || !trigger.isConnected) return false;
  listenForBack();
  const events = new AbortController();
  const state = {panel,trigger,events,url:location.href,x:window.scrollX,y:window.scrollY,token:++serial,
    findTrigger:options.findTrigger,onClose:options.onClose,scrollMode:history.scrollRestoration};
  state.observer = new MutationObserver(() => {
    if (!panel.isConnected && active === state && !state.retired) void closeNavigationPanel(panel);
  });
  panel.showModal();
  try {
    history.scrollRestoration = 'manual';
    const prior = history.state && typeof history.state === 'object' ? history.state : {};
    history.pushState({...prior,[STATE_KEY]:state.token},'',state.url);
  } catch (error) {
    panel.close();
    history.scrollRestoration = state.scrollMode;
    throw error;
  }
  active = state;
  panel.scrollTop = 0;
  trigger.setAttribute('aria-expanded','true');
  document.documentElement.classList.add('shared-panel-open');
  state.observer.observe(document.body,{childList:true,subtree:true});
  const dismiss = event => {
    event.preventDefault();
    event.stopPropagation();
    void closeNavigationPanel(panel);
  };
  panel.addEventListener('cancel',dismiss,{signal:events.signal});
  panel.addEventListener('click',event => {
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dismiss(event);
  },{signal:events.signal});
  panel.addEventListener('keydown',event => {
    if (event.key === 'Escape') { dismiss(event); return; }
    if (event.key !== 'Tab') return;
    const items = visibleControls(panel);
    if (!items.length) return;
    const current = items.indexOf(document.activeElement);
    if (event.shiftKey ? current <= 0 : current === items.length-1) {
      event.preventDefault();
      focus(event.shiftKey ? items.at(-1) : items[0]);
    }
  },{signal:events.signal});
  focus(options.initial ?? visibleControls(panel)[0] ?? panel);
  return true;
}

/** Dismiss without leaving the page. Await this before selecting a destination. */
export function closeNavigationPanel(panel,{restoreFocus = true} = {}) {
  const state = active;
  if (!state || state.panel !== panel) return Promise.resolve(false);
  if (state.pending) return state.pending;
  state.shouldRestore = restoreFocus;
  state.pending = new Promise(resolve => { state.finish = resolve; });
  if (location.href === state.url && history.state?.[STATE_KEY] === state.token) history.back();
  else complete(state,restoreFocus,location.href !== state.url);
  return state.pending;
}

/** Keep declared links normal; only an ordinary same-tab click consumes the dialog. */
export function navigationLinkSelected(event) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

export async function followNavigationLink(event,panel,link,inApp) {
  if (!navigationLinkSelected(event) || link.target || link.hasAttribute('download')) return;
  event.preventDefault();
  const url = new URL(link.href);
  const same = url.origin === location.origin && canonical(url) === canonical(location);
  if (!await closeNavigationPanel(panel,{restoreFocus:same}) || same) return;
  rememberNavigationFocus(url);
  if (inApp?.(url)) return;
  const fragmentOnly = url.origin === location.origin && url.pathname === location.pathname && url.search === location.search;
  location.assign(url.href);
  if (fragmentOnly) restoreNavigationFocus();
}

export function rememberNavigationFocus(url) {
  if (url.origin !== location.origin) return;
  try { sessionStorage.setItem(FOCUS_KEY,canonical(url)); } catch { /* storage can be unavailable */ }
}

export function restoreNavigationFocus() {
  try {
    const wanted = sessionStorage.getItem(FOCUS_KEY);
    if (!wanted) return;
    sessionStorage.removeItem(FOCUS_KEY);
    if (wanted !== canonical(location)) return;
    const id = decodeURIComponent(location.hash.slice(1));
    const heading = (id && document.getElementById(id)) || (document.querySelector('main h1, [role="main"] h1, .content h1') ?? document.querySelector('main, [role="main"], .content'));
    if (!heading) return;
    if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
    focus(heading);
    if (id) heading.scrollIntoView({block:'start',behavior:'instant'});
  } catch { /* preserving a route never depends on browser storage */ }
}

// The same fit rule is used by the Portal, Guide and account menu. Items keep
// their DOM identity, labels and destinations; only the current page is shown.
const mobileMenu = '(max-width: 699px), (max-height: 520px) and (pointer: coarse)';
export function fitMobileMenu(panel, list, exclude = '') {
  const layout = window.matchMedia(mobileMenu);
  const viewport = window.visualViewport;
  const events = new AbortController();
  const options = {signal:events.signal};
  let pages = [], current = 0, frame;
  const pager = document.createElement('div');
  pager.className = 'menu-fit-pager';
  pager.hidden = true;
  const step = (label, direction) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'menu-fit-step';
    button.setAttribute('aria-label',label);
    const glyph = document.createElement('span');
    glyph.setAttribute('aria-hidden','true');
    glyph.textContent = direction === -1 ? '‹' : '›';
    button.append(glyph);
    button.addEventListener('click',() => {
      const next = current + direction;
      if (next < 0 || next >= pages.length) return;
      current = next;
      showPage();
      for (const item of pages[current]) {
        const control = item.matches('a[href],button:not([disabled])') ? item : item.querySelector('a[href],button:not([disabled])');
        if (control) { focus(control); break; }
      }
    },options);
    return button;
  };
  const back = step('Previous menu page',-1);
  const next = step('Next menu page',1);
  const status = document.createElement('span');
  status.setAttribute('role','status');
  status.setAttribute('aria-atomic','true');
  pager.append(back,status,next);
  const marker = document.createElement('span');
  marker.className = 'menu-fit-measure';
  marker.setAttribute('aria-hidden','true');
  panel.append(pager,marker);
  const items = () => [...list.children].filter(item => item !== pager && item !== marker && (!exclude || !item.matches(exclude)));
  const clearItems = () => items().forEach(item => {
    item.removeAttribute('data-menu-other-page');
    item.removeAttribute('data-menu-heading-folded');
  });
  function showPage() {
    pages.flat().forEach(item => item.toggleAttribute('data-menu-other-page',!pages[current].includes(item)));
    const text = `${current + 1} of ${pages.length}`;
    if (status.textContent !== text) status.textContent = text;
    back.setAttribute('aria-disabled',String(current === 0));
    next.setAttribute('aria-disabled',String(current === pages.length - 1));
  }
  function fit() {
    if (!panel.isConnected || !panel.getClientRects().length) return;
    const active = document.activeElement;
    const anchor = items().find(item => item.contains(active)) ?? pages[current]?.[0];
    const singlePage = () => {
      pages = []; current = 0;
      if (pager.contains(active)) focus(anchor?.matches('a[href],button:not([disabled])') ? anchor : anchor?.querySelector('a[href],button:not([disabled])'));
    };
    clearItems();
    pager.hidden = true;
    panel.classList.toggle('menu-fit-controlled',layout.matches);
    panel.classList.remove('menu-fit-compact');
    if (!layout.matches) { singlePage(); return; }
    const px = value => parseFloat(value) || 0;
    const bottom = () => Math.min(panel.getBoundingClientRect().bottom,(viewport?.offsetTop ?? 0)+(viewport?.height ?? innerHeight))
      - px(getComputedStyle(panel).paddingBottom) - px(getComputedStyle(panel).borderBottomWidth);
    const visible = items().filter(item => item.getClientRects().length);
    const last = visible.at(-1);
    const fits = () => last.getBoundingClientRect().bottom + (list === panel ? 0 : px(getComputedStyle(list).paddingBottom)) <= bottom() + .25;
    if (!last || fits()) { singlePage(); return; }
    panel.classList.add('menu-fit-compact');
    if (fits()) { singlePage(); return; }
    const measure = rows => rows.map(item => {
      const r = item.getBoundingClientRect();
      return {item,top:r.top,bottom:r.bottom};
    });
    // Reserve the actual footer height and its gap before choosing any breaks.
    pager.hidden = false;
    const limit = bottom() - pager.getBoundingClientRect().height - px(getComputedStyle(panel).rowGap) - 6;
    let content = measure(visible);
    const budget = limit - content[0].top;
    for (const [i,row] of content.entries()) {
      if (row.item.hasAttribute('data-menu-keep-with-next') && (!content[i+1] || content[i+1].bottom - row.top > budget)) {
        // The name and role remain on each destination. A redundant section
        // heading must never occupy its own screen when the pair cannot fit.
        row.item.setAttribute('data-menu-heading-folded','');
      }
    }
    content = measure(visible.filter(item => !item.hasAttribute('data-menu-heading-folded')));
    pages = [];
    let page = [], start = content[0]?.top ?? limit;
    const pageBudget = limit - start;
    for (const [i,row] of content.entries()) {
      const end = row.item.hasAttribute('data-menu-keep-with-next') ? (content[i+1]?.bottom ?? row.bottom) : row.bottom;
      if (page.length && end - start > pageBudget) { pages.push(page); page = []; start = row.top; }
      page.push(row.item);
    }
    if (page.length) pages.push(page);
    if (pages.length < 2) { pager.hidden = true; singlePage(); return; }
    current = Math.max(0,pages.findIndex(group => group.includes(anchor)));
    showPage();
    if (active instanceof HTMLElement && !active.matches(':focus') && active.getClientRects().length) focus(active);
  }
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); };
  const observer = new ResizeObserver(schedule);
  observer.observe(marker);
  layout.addEventListener('change',schedule,options);
  viewport?.addEventListener('resize',schedule,options);
  window.addEventListener('resize',schedule,options);
  document.fonts?.ready.then(() => { if (!events.signal.aborted) schedule(); });
  fit();
  return () => {
    events.abort(); observer.disconnect(); cancelAnimationFrame(frame);
    clearItems(); pager.remove(); marker.remove(); panel.classList.remove('menu-fit-controlled','menu-fit-compact');
  };
}
