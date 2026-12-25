type ProfileStep = { trigger: HTMLElement; content: DocumentFragment; scroll: number };
type ProfileState = { trigger: HTMLElement; x: number; y: number; steps: ProfileStep[]; suggestion?: { list:HTMLElement; input:HTMLInputElement; query:string; id:string } };
let activePanel: HTMLDialogElement | undefined;
const states = new WeakMap<HTMLDialogElement, ProfileState>();

function restore(panel: HTMLDialogElement): void {
  const state = states.get(panel);
  if (activePanel === panel) activePanel = undefined;
  states.delete(panel);
  if (!state) return;
  window.scrollTo({ left: state.x, top: state.y, behavior: 'instant' });
  if (state.trigger.isConnected && state.trigger.getClientRects().length) state.trigger.focus({preventScroll:true});
  else if (state.suggestion) {
    const {list,input,query,id} = state.suggestion;
    if (!input.isConnected || input.value !== query) return;
    input.focus({preventScroll:true});
    // Focusing the combobox may repaint and redecorate the suggestions.
    queueMicrotask(() => {
      if (document.activeElement !== input || input.value !== query || list.hidden) return;
      Array.from(list.querySelectorAll<HTMLElement>('[data-finance-suggestion]'))
        .find(link=>link.dataset.financeSuggestion===id)?.focus({preventScroll:true});
    });
  }
}

function wirePanel(panel: HTMLDialogElement): void {
  if (panel.dataset.profilePanelWired) return;
  panel.dataset.profilePanelWired = 'true';
  panel.addEventListener('close', () => restore(panel));
  panel.addEventListener('cancel', event => {
    event.preventDefault();
    closeRoleProfilePanel(panel);
  });
  panel.addEventListener('click', event => {
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) panel.close();
  });
}

/** Leave the underlying controls in place; a nested profile has its own Back step. */
export function openRoleProfilePanel(panel: HTMLDialogElement, trigger: HTMLElement, markup: string): void {
  if (!panel.isConnected || !trigger.isConnected) return;
  if (activePanel && !activePanel.isConnected) restore(activePanel);
  if (activePanel && activePanel !== panel) return;
  if (panel.open) {
    const state = states.get(panel);
    if (!state || !panel.contains(trigger) || state.steps.length >= 32) return;
    const content = document.createDocumentFragment(), scroll = panel.scrollTop;
    while (panel.firstChild) content.append(panel.firstChild);
    state.steps.push({trigger,content,scroll});
    panel.innerHTML = markup;
  } else {
    wirePanel(panel);
    const id = trigger.dataset.financeSuggestion;
    const list = id ? trigger.closest<HTMLElement>('.sg-box') : null;
    const input = list?.parentElement?.querySelector<HTMLInputElement>('input[role="combobox"]');
    const suggestion = id && list && input ? {id,list,input,query:input.value} : undefined;
    states.set(panel, {trigger, x:window.scrollX, y:window.scrollY, steps:[], suggestion});
    activePanel = panel;
    panel.innerHTML = markup;
    panel.showModal();
  }
  panel.scrollTop = 0;
  panel.querySelector<HTMLElement>('h2[tabindex="-1"]')?.focus({preventScroll:true});
}

export function closeRoleProfilePanel(panel: HTMLDialogElement): void {
  if (!panel.open) return;
  const step = states.get(panel)?.steps.pop();
  if (step) {
    panel.replaceChildren(step.content);
    panel.scrollTop = step.scroll;
    step.trigger.focus({preventScroll:true});
  } else panel.close();
}
