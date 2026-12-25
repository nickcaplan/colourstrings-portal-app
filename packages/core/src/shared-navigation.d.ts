export function installNavigationHistory(): void;
export function openNavigationPanel(panel: HTMLDialogElement, trigger: HTMLElement, options?: {
  initial?: HTMLElement | null;
  findTrigger?: () => HTMLElement | null;
  onClose?: () => void;
}): boolean;
export function closeNavigationPanel(panel: HTMLDialogElement, options?: {restoreFocus?: boolean}): Promise<boolean>;
export function navigationLinkSelected(event: MouseEvent): boolean;
export function rememberNavigationFocus(url: URL): void;
export function restoreNavigationFocus(): void;
export function followNavigationLink(event: MouseEvent, panel: HTMLDialogElement, link: HTMLAnchorElement, inApp?: (url: URL) => boolean): Promise<void>;
export function presentMenu(panel: HTMLElement): () => void;
