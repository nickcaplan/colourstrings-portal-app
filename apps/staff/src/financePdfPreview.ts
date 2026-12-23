import { focusQuiet, icon } from '@cms/core';

/** Only render locally generated invoice bytes; never load a URL or uploaded file. */
export function installFinancePdfPreview(root: HTMLElement) {
  root.addEventListener('click', async e => {
    const trigger = (e.target as Element).closest<HTMLAnchorElement>('a[data-finance-pdf]');
    if (!trigger || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const prefix = 'data:application/pdf;base64,';
    if (!trigger.href.startsWith(prefix)) return;
    e.preventDefault();
    if (root.querySelector('.finance-pdf-dialog')) return;
    const panel = document.createElement('dialog');
    panel.className = 'finance-pdf-dialog';
    panel.setAttribute('aria-labelledby', 'finance-pdf-title');
    panel.innerHTML = `<header><h2 id="finance-pdf-title">Invoice preview</h2><button type="button" class="notebtn sec overlay-close" aria-label="Close">${icon("close")}</button></header><div class="finance-pdf-body"><p role="status">Opening invoice…</p><canvas hidden></canvas><details class="finance-pdf-text" hidden><summary>Read invoice text</summary><pre></pre></details></div><footer></footer>`;
    const download = document.createElement('a');
    download.className = 'notebtn sec';
    download.href = trigger.href;
    download.download = trigger.download;
    download.textContent = 'Download PDF';
    const zoom = document.createElement('button');
    zoom.type = 'button'; zoom.className = 'notebtn sec'; zoom.hidden = true;
    zoom.textContent = 'Larger view'; zoom.setAttribute('aria-pressed','false');
    zoom.addEventListener('click', () => {
      const larger = panel.querySelector('.finance-pdf-body')!.classList.toggle('is-zoomed');
      zoom.setAttribute('aria-pressed',String(larger));
    });
    panel.querySelector('footer')!.append(zoom, download);
    const close = panel.querySelector('button')!;
    close.addEventListener('click', () => panel.close());
    let dispose = () => {};
    panel.addEventListener('close', () => { dispose(); panel.remove(); focusQuiet(trigger); }, {once:true});
    const status = panel.querySelector('p')!;
    const canvas = panel.querySelector('canvas')!;
    root.append(panel); panel.showModal(); close.focus();
    try {
      const [pdf, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?worker&url')]);
      if (!panel.open) return;
      pdf.GlobalWorkerOptions.workerSrc = worker.default;
      const data = Uint8Array.from(atob(trigger.href.slice(prefix.length)), x => x.charCodeAt(0));
      const task = pdf.getDocument({data, useSystemFonts:true, enableXfa:false, wasmUrl:undefined, useWasm:false, disableFontFace:true});
      dispose = () => { void task.destroy().catch(() => {}); };
      const doc = await task.promise;
      if (doc.numPages !== 1) throw new Error('Expected a single-page invoice');
      const page = await doc.getPage(1);
      if (!panel.open) return;
      const viewport = page.getViewport({scale:2});
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({canvas,viewport}).promise;
      if (!panel.open) return;
      canvas.hidden = false;
      zoom.hidden = false;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', `Invoice PDF ${trigger.download.replace(/\.pdf$/i,'')}`);
      const text = await page.getTextContent();
      if (!panel.open) return;
      const readable = panel.querySelector('details')!;
      readable.querySelector('pre')!.textContent = text.items.flatMap(item => 'str' in item ? [item.str + (item.hasEOL ? '\n' : ' ')] : []).join('');
      readable.hidden = false;
      status.textContent = '';
      status.hidden = true;
    } catch {
      if (panel.open) status.textContent = 'The preview could not open. You can still download the PDF.';
    }
  });
}
