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

export function installNavigationHistory() {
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
  installNavigationHistory();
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
      const next = event.shiftKey ? items.at(-1) : items[0];
      if (panel.classList.contains('menu-document')) next.focus();
      else focus(next);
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

// Keep menus as overlays when they fit. An overlong menu becomes the whole
// document view, so the browser's own scrolling reveals every unchanged item.
const smallMenu = '(max-width: 699px), (max-height: 520px) and (pointer: coarse)';
export function presentMenu(panel) {
  const layout = window.matchMedia(smallMenu);
  const viewport = window.visualViewport;
  const events = new AbortController();
  const options = {signal:events.signal};
  const doc = document.documentElement;
  const isDialog = panel instanceof HTMLDialogElement;
  const usesSharedHistory = active?.panel === panel;
  const path = [];
  let frame, previous, close;
  function fit() {
    if (!panel.isConnected || !panel.getClientRects().length || previous) return;
    panel.classList.toggle('menu-fit-controlled',layout.matches);
    panel.classList.remove('menu-fit-compact');
    const fits = () => {
      const box = panel.getBoundingClientRect();
      const bottom = (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight);
      return box.bottom <= bottom + 1 && panel.scrollHeight <= panel.clientHeight + 1;
    };
    if (fits()) return;
    if (layout.matches) {
      panel.classList.add('menu-fit-compact');
      if (fits()) return;
    }
    previous = {url:location.href,x:scrollX,y:scrollY};
    const focused = panel.contains(document.activeElement) ? document.activeElement : undefined;
    panel.classList.remove('menu-fit-compact');
    panel.classList.add('menu-document');
    for (let ancestor = panel.parentElement; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
      path.push(ancestor);
      ancestor.classList.add('menu-document-path');
    }
    doc.classList.add('menu-document-open');
    if (isDialog) {
      panel.close();
      panel.setAttribute('aria-modal','true');
      panel.show();
    } else if (!panel.querySelector('.hd-switch-close')) {
      close = document.createElement('button');
      close.type = 'button';
      close.className = 'hd-menu-document-close overlay-close';
      close.dataset.act = 'menuclose';
      close.setAttribute('role','menuitem');
      close.setAttribute('aria-label','Close account menu');
      close.textContent = '×';
      panel.prepend(close);
    }
    scrollTo({top:0,left:0,behavior:'instant'});
    if (focused) focused.focus();
  }
  const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(fit); };
  const marker = document.createElement('span');
  marker.className = 'menu-fit-measure';
  marker.setAttribute('aria-hidden','true');
  panel.append(marker);
  const observer = new ResizeObserver(schedule);
  observer.observe(marker);
  layout.addEventListener('change',schedule,options);
  viewport?.addEventListener('resize',schedule,options);
  window.addEventListener('resize',schedule,options);
  document.fonts?.ready.then(() => { if (!events.signal.aborted) schedule(); });
  fit();
  return () => {
    events.abort(); observer.disconnect(); cancelAnimationFrame(frame);
    marker.remove(); close?.remove();
    if (previous) {
      path.forEach(el=>el.classList.remove('menu-document-path'));
      doc.classList.remove('menu-document-open');
      panel.classList.remove('menu-document');
      if (isDialog) panel.removeAttribute('aria-modal');
      if (!usesSharedHistory && previous.url === location.href) scrollTo({top:previous.y,left:previous.x,behavior:'instant'});
    }
    panel.classList.remove('menu-fit-controlled','menu-fit-compact');
  };
}
