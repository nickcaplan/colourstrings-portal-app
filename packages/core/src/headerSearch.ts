import { icon } from "./icons";
import { portalTypoMatch } from "./portalSearchMatching";
import { closeNavigationPanel, openNavigationPanel } from "./shared-navigation.js";
import { installSuggest, type SuggestItem } from "./suggest";

type SearchResume = (trigger: HTMLElement) => void;
export type SearchLocation = { query: string; resultId: string; scroll: number; resultScroll: number };
export type HeaderSearchItem = SuggestItem & { suggest?: boolean } & (
  { open: () => void; openOverSearch?: never; openFromSearch?: never } |
  { open?: never; openOverSearch: (option: HTMLElement, search: HTMLDialogElement) => void; openFromSearch?: never } |
  { open?: never; openOverSearch?: never; openFromSearch: (trigger: HTMLElement, resume: SearchResume, source: SearchLocation) => void }
);

/** The panel is scoped to the current signed-in header and discarded on app navigation. */
export function toggleHeaderSearch(trigger: HTMLElement, load: () => HeaderSearchItem[] | Promise<HeaderSearchItem[]>, saved?: SearchLocation): void {
  const header = trigger.closest('.cms-head');
  if (!header) return;
  const phone = window.matchMedia('(width < 700px)');
  const existing = document.getElementById('portal-search');
  if (existing?.id === 'portal-search') {
    existing.querySelector<HTMLButtonElement>('button')?.click();
    return;
  }
  const panel = document.createElement('dialog');
  panel.id = 'portal-search';
  panel.className = 'portal-search portal-search-modal';
  panel.setAttribute('aria-labelledby', 'portal-search-title');
  const inputHtml = '<input class="field" id="portal-query" type="search" autocomplete="off" maxlength="80">';
  const closeHtml = `<button class="notebtn sec overlay-close" type="button" data-act="searchclose" aria-label="Close">${icon("close")}</button>`;
  panel.innerHTML = `<div class="portal-search-top"><h2 id="portal-search-title">Search<span class="portal-search-title-detail"> the Portal</span></h2>${closeHtml}</div><div class="portal-search-row">${inputHtml}</div><p id="portal-suggestion-label" class="portal-suggestion-label" hidden>Suggested pages</p>`;
  panel.insertAdjacentHTML('beforeend', '<div class="sg-box" id="portal-options" hidden></div><p class="portal-search-status" role="status" hidden></p>');
  header.after(panel);
  const input = panel.querySelector<HTMLInputElement>('input')!;
  if (saved) input.value = saved.query;
  if (phone.matches) {
    input.placeholder = 'Page or name';
    input.insertAdjacentHTML('beforebegin', '<svg class="portal-search-cue" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>');
  }
  const status = panel.querySelector<HTMLElement>('[role=status]')!;
  input.setAttribute('aria-labelledby', 'portal-search-title');
  let cleanup = () => {};
  const close = () => { void closeNavigationPanel(panel); };
  panel.querySelector('button')!.addEventListener('click', close);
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
  const paint = installSuggest(input, box, () => items, (item, option) => {
    const choice = items.find(x => x.id === item.id);
    if (!panel.isConnected || !choice) return;
    if (choice.openOverSearch) { choice.openOverSearch(option, panel); return; }
    if (choice.openFromSearch) {
      const source = {query:input.value, resultId:choice.id, scroll:panel.scrollTop, resultScroll:box.scrollTop};
      void closeNavigationPanel(panel).then(sameRoute => {
        if (sameRoute) choice.openFromSearch?.(trigger, next => toggleHeaderSearch(next, load, source), source);
      });
      return;
    }
    void closeNavigationPanel(panel,{restoreFocus:false}).then(sameRoute => { if (sameRoute) choice.open?.(); });
  }, {
    onEscape: close,
    fallbackMatch: portalTypoMatch,
    // On open, suggest only pages already allowed by the current role's search.
    emptyItems: () => items.filter(item => item.suggest).slice(0, 4),
    scrollActive: true,
    keepVisibleOnBlur: true,
    keepOpenOnPick: item => !!items.find(choice => choice.id === item.id)?.openOverSearch,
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
  if (!openNavigationPanel(panel,trigger,{
    initial:input,
    findTrigger:() => document.querySelector('.portal-shared-head [data-act="search"]'),
    onClose:() => { cleanup(); panel.remove(); },
  })) { cleanup(); panel.remove(); return; }
  void Promise.resolve().then(load).then(results => {
    if (!panel.isConnected) return;
    items = results; settled = true; paint();
    if (saved && input.value === saved.query) {
      panel.scrollTop = saved.scroll;
      box.scrollTop = saved.resultScroll;
      Array.from(box.querySelectorAll<HTMLElement>('[data-sg-id]'))
        .find(option => option.dataset.sgId === saved.resultId)?.focus({preventScroll:true});
    }
  }, () => { if (panel.isConnected) { status.hidden = false; status.textContent = 'Search is unavailable'; } });
}
