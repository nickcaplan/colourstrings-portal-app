// While any sheet, dialog or dropdown is open, the page behind it must not scroll.
// Works by watching for an open sheet (.sheet.on) or dropdown (.dd-panel). Uses position:fixed
// on the body, which is the only thing that stops background scroll on iOS Safari, and puts the
// page back at the same spot on close.
let locked = false, y = 0;
const anyOpen = () => !!document.querySelector(".sheet.on, .dd-panel:not(.menu-document)");
function sync(): void {
  const want = anyOpen();
  if (want === locked) return;
  const b = document.body, h = document.documentElement;
  if (want) {
    y = window.scrollY;
    b.style.top = `-${y}px`;
    b.classList.add("cms-lock"); h.classList.add("cms-lock");
  } else {
    b.classList.remove("cms-lock"); h.classList.remove("cms-lock");
    b.style.top = "";
    window.scrollTo(0, y);
  }
  locked = want;
}
export function installScrollLock(): void {
  new MutationObserver(sync).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  sync();
}
