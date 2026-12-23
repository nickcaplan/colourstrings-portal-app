import {fitMobileMenu,openNavigationPanel, closeNavigationPanel, followNavigationLink, navigationLinkSelected, rememberNavigationFocus, restoreNavigationFocus} from './shared-navigation.js';

const header = document.querySelector('.topbar');
const shortcuts = document.querySelector('.guide-shortcuts');
const root = document.documentElement;
const menu = document.querySelector('#guide-menu');
const searchPanel = document.querySelector('#guide-search');
const menuButton = document.querySelector('#nav-toggle');
const searchButton = document.querySelector('#search-toggle');
const input = document.querySelector('#nav-search');
const list = document.querySelector('#search-suggestions');
const status = document.querySelector('#search-status');
const fontMeasure = document.createElement('span');
fontMeasure.className = 'guide-font-measure';
fontMeasure.setAttribute('aria-hidden','true');
header.append(fontMeasure);
const themeButton = document.querySelector('#theme-toggle');
let followAnchor = Boolean(location.hash), readingLayout, anchorFrame;
let active = -1, searchFrame = 0, lastVisibleHeight;
function keepResultVisible() {
  if (!searchPanel.open || active < 0) return;
  const row = list.querySelector('[aria-selected="true"]');
  const frame = searchPanel.getBoundingClientRect();
  const top = searchPanel.querySelector('.guide-panel-head').getBoundingClientRect().bottom;
  const place = row?.getBoundingClientRect();
  if (!place) return;
  if (place.top < top) searchPanel.scrollTop += place.top - top;
  else if (place.bottom > frame.bottom) searchPanel.scrollTop += place.bottom - frame.bottom;
}

function showAnchor() {
  if (!location.hash) return;
  try { document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({block:'start',behavior:'instant'}); }
  catch { /* An invalid fragment does not prevent reading. */ }
}
function scheduleAnchorAlignment() {
  if (!followAnchor || root.classList.contains('shared-panel-open')) return;
  cancelAnimationFrame(anchorFrame);
  anchorFrame = requestAnimationFrame(() => {
    if (followAnchor && !root.classList.contains('shared-panel-open')) showAnchor();
  });
}
function syncLayout() {
  const height = Math.ceil(header.getBoundingClientRect().height);
  root.style.setProperty('--guide-header-height', `${height}px`);
  const visibleHeight = Math.floor(window.visualViewport?.height ?? innerHeight);
  root.style.setProperty('--guide-visible-height', `${visibleHeight}px`);
  const style = getComputedStyle(header);
  const available = header.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const controls = [menuButton, header.querySelector('.brand'), searchButton];
  const occupied = controls.reduce((sum, el) => sum + el.getBoundingClientRect().width, 3 * parseFloat(style.columnGap));
  header.classList.toggle('guide-no-shortcuts', shortcuts.firstElementChild.getBoundingClientRect().width + occupied > available - 10);
  const layout = [header.clientWidth,height,window.devicePixelRatio,fontMeasure.getBoundingClientRect().width].join(':');
  if (layout !== readingLayout || visibleHeight !== lastVisibleHeight) {
    lastVisibleHeight = visibleHeight;
    if (layout !== readingLayout) { readingLayout = layout; scheduleAnchorAlignment(); }
    cancelAnimationFrame(searchFrame);
    searchFrame = requestAnimationFrame(keepResultVisible);
  }
}
syncLayout();
if (window.ResizeObserver) {
  const observer = new ResizeObserver(syncLayout);
  observer.observe(header);
  observer.observe(fontMeasure);
  observer.observe(shortcuts.firstElementChild);
}
window.addEventListener('resize',syncLayout);
window.visualViewport?.addEventListener('resize',syncLayout);
window.addEventListener('load',() => { syncLayout(); scheduleAnchorAlignment(); },{once:true});
window.addEventListener('hashchange',() => { followAnchor = Boolean(location.hash); if (followAnchor) scheduleAnchorAlignment(); });
const stopFollowing = event => { if (!event.target.closest?.('dialog')) followAnchor = false; };
window.addEventListener('wheel',stopFollowing,{passive:true});
window.addEventListener('touchmove',stopFollowing,{passive:true});
document.addEventListener('keydown',event => {
  if (!event.defaultPrevented && !event.target.closest?.('input,textarea,select,button,[contenteditable]') &&
      ['PageDown','PageUp','Home','End','ArrowDown','ArrowUp',' '].includes(event.key)) stopFollowing(event);
});

function setTheme(theme) {
  root.dataset.theme = theme;
  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
  themeButton.setAttribute('aria-label',label);
  themeButton.title = label;
}
setTheme(root.dataset.theme || 'light');
themeButton.addEventListener('click',() => {
  const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('guide-theme',theme); } catch { /* Theme can still change for this page. */ }
  setTheme(theme);
});

header.addEventListener('click',event => {
  const link = event.target.closest('a[href]');
  if (link && navigationLinkSelected(event) && link.href !== location.href) rememberNavigationFocus(new URL(link.href));
});
menuButton.addEventListener('click',() => {
  let unfit;
  const opened = openNavigationPanel(menu,menuButton,{initial:menu.querySelector('[data-nav-close]'),onClose:() => unfit?.()});
  if (opened) unfit = fitMobileMenu(menu,menu.querySelector('.guide-panel-links'));
});
searchButton.addEventListener('click',() => {
  input.value = '';
  renderResults();
  openNavigationPanel(searchPanel,searchButton,{initial:input});
});
for (const panel of [menu,searchPanel]) {
  panel.addEventListener('click',event => {
    if (event.target.closest('[data-nav-close]')) { void closeNavigationPanel(panel); return; }
    const link = event.target.closest('a[href]');
    if (link) void followNavigationLink(event,panel,link);
  });
}
const pages = window.GUIDE_INDEX;
const starters = ['getting-started.html','parent-home.html','teacher-register.html','office-dashboard.html'];
function resultsFor(query) {
  if (!query) return starters.map(url => pages.find(page => page.url === url)).filter(Boolean);
  return pages.map(page => {
    const name = page.title.toLowerCase();
    const score = name.startsWith(query) ? 3 : name.includes(query) ? 2
      : `${page.keywords} ${page.section}`.toLowerCase().includes(query) ? 1 : 0;
    return {page,score};
  }).filter(result => result.score).sort((a,b) => b.score-a.score || a.page.title.localeCompare(b.page.title)).slice(0,8).map(result => result.page);
}
function renderResults() {
  const query = input.value.trim().toLowerCase();
  const results = resultsFor(query);
  active = -1;
  input.removeAttribute('aria-activedescendant');
  input.setAttribute('aria-expanded',String(results.length > 0));
  list.hidden = !results.length;
  status.textContent = results.length ? (query ? `${results.length} ${results.length === 1 ? 'match' : 'matches'}` : 'Suggestions') : 'No matching guide pages.';
  list.replaceChildren(...results.map((page,index) => {
    const li = document.createElement('li');
    li.setAttribute('role','presentation');
    const link = document.createElement('a');
    link.href = page.url;
    link.id = `sug-${index}`;
    link.setAttribute('role','option');
    link.setAttribute('aria-selected','false');
    const title = document.createElement('span'); title.className = 'sug-title'; title.textContent = page.title;
    const section = document.createElement('small'); section.className = 'sug-section'; section.textContent = page.section;
    link.append(title,section);
    li.append(link);
    return li;
  }));
}
input.addEventListener('input',renderResults);
input.addEventListener('keydown',event => {
  const links = [...list.querySelectorAll('a')];
  if (!links.length) return;
  if (event.key === 'Enter') {
    event.preventDefault();
    (links[active] || links[0]).click();
  } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    active = active === -1 ? (event.key === 'ArrowDown' ? 0 : links.length-1)
      : (active + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length;
    links.forEach((link,index) => link.setAttribute('aria-selected',String(index === active)));
    input.setAttribute('aria-activedescendant',links[active].id);
    keepResultVisible();
  }
});

const shotMq = window.matchMedia('(max-width: 860px)');
document.querySelectorAll('.guide-shot').forEach(fig => {
  const setView = view => {
    fig.dataset.view = view;
    fig.querySelectorAll('[data-shot-view]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.shotView === view)));
  };
  setView(shotMq.matches ? 'mobile' : 'desktop');
  fig.querySelectorAll('[data-shot-view]').forEach(button => button.addEventListener('click',() => setView(button.dataset.shotView)));
});
restoreNavigationFocus();
