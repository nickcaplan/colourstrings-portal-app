import { installSuggest, type SuggestItem } from "./suggest";

export interface HeaderSearchItem extends SuggestItem { open: () => void; suggest?: boolean }

/** The panel is scoped to the current signed-in header and discarded on app navigation. */
export function toggleHeaderSearch(trigger: HTMLElement, load: () => HeaderSearchItem[] | Promise<HeaderSearchItem[]>): void {
  const header = trigger.closest('.cms-head');
  if (!header) return;
  const wide = window.matchMedia('(min-width: 700px)');
  const existing = header.nextElementSibling;
  if (existing?.id === 'portal-search') {
    if (existing instanceof HTMLDialogElement) existing.querySelector<HTMLButtonElement>('button')?.click();
    else { existing.remove(); trigger.setAttribute('aria-expanded', 'false'); }
    return;
  }
  const dialog = wide.matches ? document.createElement('dialog') : null;
  const panel = dialog ?? document.createElement('section');
  panel.id = 'portal-search';
  panel.className = dialog ? 'portal-search portal-search-modal' : 'portal-search';
  const inputHtml = '<input class="field" id="portal-query" type="search" autocomplete="off" maxlength="80">';
  const closeHtml = '<button class="notebtn sec" type="button" data-act="searchclose">Close</button>';
  if (dialog) {
    dialog.setAttribute('aria-labelledby', 'portal-search-title');
    panel.innerHTML = `<div class="portal-search-top"><h2 id="portal-search-title">Search the Portal</h2>${closeHtml}</div><div class="portal-search-row">${inputHtml}</div><p id="portal-suggestion-label" class="portal-suggestion-label" hidden>Suggested pages</p>`;
  } else {
    panel.setAttribute('role', 'search');
    panel.setAttribute('aria-label', 'Portal');
    panel.innerHTML = `<label for="portal-query" class="addlbl">Search the Portal</label><div class="portal-search-row">${inputHtml}${closeHtml}</div>`;
  }
  panel.insertAdjacentHTML('beforeend', '<div class="sg-box" id="portal-options" hidden></div><p class="portal-search-status" role="status" hidden></p>');
  header.after(panel);
  trigger.setAttribute('aria-expanded', 'true');
  const input = panel.querySelector<HTMLInputElement>('input')!;
  const status = panel.querySelector<HTMLElement>('[role=status]')!;
  if (dialog) input.setAttribute('aria-labelledby', 'portal-search-title');
  const close = () => {
    if (!panel.isConnected) return;
    dialog?.close();
    panel.remove();
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus({ preventScroll: !!dialog });
  };
  const closeButton = panel.querySelector('button')!;
  closeButton.addEventListener('click', close);
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (dialog) e.preventDefault(); e.stopPropagation(); close(); }
    if (dialog && e.key === 'Tab' && (e.target === input || e.target === closeButton)) {
      e.preventDefault();
      (e.target === input ? closeButton : input).focus();
    }
  });
  if (dialog) {
    dialog.addEventListener('cancel', e => { e.preventDefault(); close(); });
    const outside = (e: MouseEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.target === dialog && (e.clientX < r.left || e.clientX >= r.right || e.clientY < r.top || e.clientY >= r.bottom);
    };
    let startedOutside = false;
    dialog.addEventListener('pointerdown', e => { startedOutside = outside(e); });
    dialog.addEventListener('click', e => { if (startedOutside && outside(e)) close(); startedOutside = false; });
  }
  let items: HeaderSearchItem[] = [];
  let settled = false;
  const suggestionLabel = panel.querySelector<HTMLElement>('#portal-suggestion-label');
  const box = panel.querySelector<HTMLElement>('.sg-box')!;
  if (dialog) box.setAttribute('aria-label', 'Search results');
  const paint = installSuggest(input, box, () => items, item => {
    const choice = items.find(x => x.id === item.id);
    if (!panel.isConnected || !choice) return;
    close(); choice.open();
  }, {
    onEscape: close,
    // On open, suggest only pages already allowed by the current role's search.
    emptyItems: dialog ? () => items.filter(item => item.suggest).slice(0, 4) : undefined,
    scrollActive: !!dialog,
    keepVisibleOnBlur: !!dialog,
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
  if (dialog) {
    input.autofocus = true;
    dialog.showModal();
  }
  input.focus();
  void Promise.resolve().then(load).then(results => {
    if (!panel.isConnected) return;
    items = results; settled = true; paint();
  }, () => { if (panel.isConnected) { status.hidden = false; status.textContent = 'Search is unavailable'; } });
}
