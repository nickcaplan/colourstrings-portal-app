import { esc } from './format';

export type PersonKind = 'pupil' | 'parent' | 'teacher';
export type PersonRef = { kind: PersonKind; id: string };
export type NamedPerson = { id: string; name: string };
const routeNames: Record<PersonKind, string> = {pupil:'pupils',parent:'carers',teacher:'teachers'};
export const personSegments = (person: PersonRef) => [routeNames[person.kind],encodeURIComponent(person.id)];
export function parsePersonSegments(segments: string[]): PersonRef | null {
  const [segment,id] = segments;
  const kind = (Object.keys(routeNames) as PersonKind[]).find(key => routeNames[key] === segment);
  if (!kind || !id || segments.length !== 2) return null;
  try { const decoded = decodeURIComponent(id); return /^[\w.+-]{1,180}$/.test(decoded) ? {kind,id:decoded} : null; }
  catch { return null; }
}
export function personLink(base: string, ref: PersonRef, name: string, {wrappedArrow = false} = {}): string {
  const path = `${base.replace(/\/$/,'')}/${personSegments(ref).join('/')}`;
  const words = wrappedArrow ? name.trimEnd().match(/^(.*?)(\S+)$/us) : null;
  const ending = words?.[2].match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];
  const last = ending.pop();
  const label = words && last ? `<span class="person-link-label">${esc(words[1])}<span class="person-link-tail">${esc(ending.join(''))}<span class="person-link-end">${esc(last)}<span class="person-link-arrow" aria-hidden="true"></span></span></span></span>` : esc(name);
  const attrs = words ? ` aria-label="${esc(name)}"` : '';
  return `<a class="plink person-link${words ? ' person-link-flow' : ''}" href="${esc(path)}" data-act="${ref.kind}open" data-id="${esc(ref.id)}"${attrs}>${label}</a>`;
}

// Keep source state in memory, not in the URL or persistent storage. History
// entries contain only a marker so a pasted profile URL cannot go Back out of the Portal.
export class PersonTrail<T> {
  private entries = new Map<number,{owner:string; view:T; scroll:[number,number]; action:string; id:string; index:number; resume?:(trigger:HTMLElement)=>void}>();
  private next = 0;
  private from: number | undefined;
  constructor(private readonly root: HTMLElement) {}
  private selectors(action: string,id: string) {
    return Array.from(this.root.querySelectorAll<HTMLElement>(`[data-act="${CSS.escape(action)}"]`)).filter(node=>(node.dataset.id ?? '') === id);
  }
  open(trigger: HTMLElement, owner: string, view: T, resume?: (trigger:HTMLElement)=>void) {
    const action = trigger.dataset.act ?? '', id = trigger.dataset.id ?? '';
    // Keep each departure separate so nested profiles can return to their own trigger.
    const entry = ++this.next;
    this.entries.set(entry,{owner,view,scroll:[scrollX,scrollY],action,id,index:this.selectors(action,id).indexOf(trigger),resume});
    if (this.entries.size > 64) this.entries.delete(this.entries.keys().next().value!);
    history.replaceState({...history.state,personOrigin:entry},'');
    this.from = entry;
  }
  routeState() {
    const personFrom = this.from;
    this.from = undefined;
    return personFrom ? {personFrom} : null;
  }
  returnToSource(owner: string) {
    const entry = this.entries.get(history.state?.personFrom);
    if (entry?.owner !== owner) return false;
    history.back();
    return true;
  }
  restore(owner: string) {
    const entry = this.entries.get(history.state?.personOrigin);
    if (!entry || entry.owner !== owner) return null;
    return {view:entry.view, focus:() => {
      const candidates = this.selectors(entry.action,entry.id);
      const target = candidates[entry.index] ?? candidates.find(node => node.getClientRects().length);
      window.scrollTo({left:entry.scroll[0],top:entry.scroll[1],behavior:'instant'});
      if (target && entry.resume) entry.resume(target);
      else target?.focus({preventScroll:true});
    }};
  }
  heading() {
    const heading = this.root.querySelector<HTMLElement>('[data-person-heading]');
    window.scrollTo({top:0,left:0,behavior:'instant'});
    heading?.focus({preventScroll:true});
  }
}

// The Teachers directory is a separate document. Store only the same-origin
// return address and scroll, not any profile facts or authenticated data.
const contactHandoff = 'portalPersonDirectoryHop';
export function fromTeacherDirectory(anchor: HTMLAnchorElement) {
  if (anchor.origin !== location.origin) return;
  try {
    const state = {source:location.href,target:anchor.href,x:scrollX,y:scrollY};
    sessionStorage.setItem(contactHandoff,JSON.stringify(state));
    history.replaceState({...history.state,personDirectoryReturn:true},'');
  } catch { /* The underlying link still works. */ }
}
function directoryHandoff(): {source:string;target:string;x:number;y:number} | null {
  try {
    const state = JSON.parse(sessionStorage.getItem(contactHandoff) ?? 'null');
    if (new URL(state.source).origin === location.origin && new URL(state.source).pathname === '/explore/staff/teacher-contacts/' && new URL(state.target).origin === location.origin && Number.isFinite(state.x) && Number.isFinite(state.y)) return state;
  } catch { /* Missing or stale handoff. */ }
  return null;
}
export function isFromTeacherDirectory(): boolean {
  const state = directoryHandoff();
  return !!state && state.target === location.href && state.source === document.referrer;
}
export function backToTeacherDirectory(): boolean {
  if (!isFromTeacherDirectory()) return false;
  history.back(); return true;
}
export function restoreTeacherDirectory(root:HTMLElement) {
  const state = directoryHandoff();
  if (!history.state?.personDirectoryReturn || state?.source !== location.href) return;
  sessionStorage.removeItem(contactHandoff);
  const {personDirectoryReturn:_,...rest} = history.state;
  history.replaceState(rest,'');
  window.scrollTo({left:state.x,top:state.y,behavior:'instant'});
  Array.from(root.querySelectorAll<HTMLAnchorElement>('[data-record-pupil]')).find(link => link.href === state.target)?.focus({preventScroll:true});
}
