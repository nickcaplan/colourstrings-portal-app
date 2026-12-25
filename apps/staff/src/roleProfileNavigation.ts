type ProfileState = { trigger: HTMLElement; x: number; y: number };
let activePanel: HTMLDialogElement | undefined;
const states = new WeakMap<HTMLDialogElement, ProfileState>();

function restore(panel: HTMLDialogElement): void {
  const state = states.get(panel);
  if (activePanel === panel) activePanel = undefined;
  states.delete(panel);
  if (!state) return;
  window.scrollTo({ left: state.x, top: state.y, behavior: 'instant' });
  if (state.trigger.isConnected) state.trigger.focus({ preventScroll: true });
}

function wirePanel(panel: HTMLDialogElement): void {
  if (panel.dataset.profilePanelWired) return;
  panel.dataset.profilePanelWired = 'true';
  panel.addEventListener('close', () => restore(panel));
  panel.addEventListener('click', event => {
    if (event.target !== panel) return;
    const box = panel.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) panel.close();
  });
}

/** Open a profile over the current view without rerendering its controls. */
export function openRoleProfilePanel(panel: HTMLDialogElement, trigger: HTMLElement, initial?: HTMLElement | null): boolean {
  if (activePanel || panel.open || !panel.isConnected || !trigger.isConnected) return false;
  wirePanel(panel);
  states.set(panel, { trigger, x: window.scrollX, y: window.scrollY });
  activePanel = panel;
  panel.showModal();
  panel.scrollTop = 0;
  (initial ?? panel).focus({ preventScroll: true });
  return true;
}

/** Close the profile and return focus to the name that opened it. */
export function closeRoleProfilePanel(panel: HTMLDialogElement): Promise<boolean> {
  if (!panel.open) return Promise.resolve(false);
  panel.close();
  return Promise.resolve(true);
}
