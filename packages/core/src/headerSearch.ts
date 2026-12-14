import { installSuggest, type SuggestItem } from "./suggest";

export interface HeaderSearchItem extends SuggestItem { open: () => void; suggest?: boolean }

/** The panel is scoped to the current signed-in header and discarded on app navigation. */
export function toggleHeaderSearch(trigger: HTMLElement, load: () => HeaderSearchItem[] | Promise<HeaderSearchItem[]>): void {
  const header = trigger.closest('.cms-head');
  if (!header) return;
  const phone = window.matchMedia('(width < 700px)');
  const startInField = !phone.matches || !window.matchMedia('(pointer: coarse)').matches;
  const existing = header.nextElementSibling;
  if (existing?.id === 'portal-search') {
    existing.querySelector<HTMLButtonElement>('button')?.click();
    return;
  }
  const panel = document.createElement('dialog');
  panel.id = 'portal-search';
  panel.className = 'portal-search portal-search-modal';
  panel.setAttribute('aria-labelledby', 'portal-search-title');
  const inputHtml = '<input class="field" id="portal-query" type="search" autocomplete="off" maxlength="80">';
  const closeHtml = '<button class="notebtn sec" type="button" data-act="searchclose">Close</button>';
  panel.innerHTML = `<div class="portal-search-top"><h2 id="portal-search-title">Search<span class="portal-search-title-detail"> the Portal</span></h2>${closeHtml}</div><div class="portal-search-row">${inputHtml}</div><p id="portal-suggestion-label" class="portal-suggestion-label" hidden>Suggested pages</p>`;
  panel.insertAdjacentHTML('beforeend', '<div class="sg-box" id="portal-options" hidden></div><p class="portal-search-status" role="status" hidden></p>');
  header.after(panel);
  trigger.setAttribute('aria-expanded', 'true');
  const input = panel.querySelector<HTMLInputElement>('input')!;
  if (phone.matches) {
    input.placeholder = 'Page or name';
    input.insertAdjacentHTML('beforebegin', '<svg class="portal-search-cue" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>');
  }
  const status = panel.querySelector<HTMLElement>('[role=status]')!;
  input.setAttribute('aria-labelledby', 'portal-search-title');
  let cleanup = () => {};
  const close = () => {
    if (!panel.isConnected) return;
    cleanup();
    panel.close();
    panel.remove();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus({ preventScroll: true });
  };
  const closeButton = panel.querySelector('button')!;
  const title = panel.querySelector('h2')!;
  closeButton.addEventListener('click', close);
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    if (e.key === 'Tab' && (e.target === input || e.target === closeButton || e.target === title)) {
      e.preventDefault();
      (e.target === input || (e.target === title && e.shiftKey) ? closeButton : input).focus();
    }
  });
  panel.addEventListener('cancel', e => { e.preventDefault(); close(); });
  const outside = (e: MouseEvent) => {
    const r = panel.getBoundingClientRect();
    return !phone.matches && e.target === panel && (e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom);
  };
  let startedOutside = false;
  panel.addEventListener('pointerdown', e => { startedOutside = outside(e); });
  panel.addEventListener('click', e => { if (startedOutside && outside(e)) close(); startedOutside = false; });
  const viewport = window.visualViewport;
  if (viewport) {
    const fit = () => {
      panel.style.setProperty('--search-vv-top', `${viewport.offsetTop}px`);
      panel.style.setProperty('--search-vv-height', `${viewport.height}px`);
      panel.classList.toggle('portal-search-compact-phone', viewport.height <= 300);
    };
    const events = new AbortController();
    for (const event of ['resize', 'scroll']) viewport.addEventListener(event, fit, { signal: events.signal });
    const removed = new MutationObserver(() => { if (!panel.isConnected) cleanup(); });
    removed.observe(header.parentElement!, { childList: true });
    cleanup = () => { events.abort(); removed.disconnect(); };
    fit();
  }
  let items: HeaderSearchItem[] = [];
  let settled = false;
  const suggestionLabel = panel.querySelector<HTMLElement>('#portal-suggestion-label');
  const box = panel.querySelector<HTMLElement>('.sg-box')!;
  box.setAttribute('aria-label', 'Search results');
  const paint = installSuggest(input, box, () => items, item => {
    const choice = items.find(x => x.id === item.id);
    if (!panel.isConnected || !choice) return;
    close(); choice.open();
  }, {
    onEscape: close,
    // On open, suggest only pages already allowed by the current role's search.
    emptyItems: () => items.filter(item => item.suggest).slice(0, 4),
    scrollActive: true,
    keepVisibleOnBlur: true,
    onMatch(count) {
      const hasQuery = !!input.value.trim();
      if (suggestionLabel) {
        suggestionLabel.hidden = hasQuery || count === 0;
        if (suggestionLabel.hidden) {
          box.removeAttribute('aria-labelledby');
          box.setAttribute('aria-label', 'Search results');
        } else {
          box.removeAttribute('aria-label');
          box.setAttribute('aria-labelledby', suggestionLabel.id);
        }
      }
      status.hidden = !settled || !hasQuery || count > 0;
      status.textContent = status.hidden ? '' : 'No results';
    },
  });
  // On a touch phone, leave room for the suggestions until the user taps Search.
  if (!startInField) title.tabIndex = -1;
  (startInField ? input : title).autofocus = true;
  panel.showModal();
  (startInField ? input : title).focus({ preventScroll: true });
  void Promise.resolve().then(load).then(results => {
    if (!panel.isConnected) return;
    items = results; settled = true; paint();
  }, () => { if (panel.isConnected) { status.hidden = false; status.textContent = 'Search is unavailable'; } });
}
