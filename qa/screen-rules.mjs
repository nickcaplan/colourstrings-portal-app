#!/usr/bin/env node
/**
 * screen-rules.mjs - shared screen checks for Nick's sites.
 *
 * Reads the rendered page in a real browser and reports findings against the
 * rules in design-rules.md. Nothing here changes the page except the two
 * interaction checks (filter-shift, focus-pointer), which click and tab and
 * then restore the page.
 *
 *   node qa/screen-rules.mjs --base http://127.0.0.1:8000 --routes /,/coming-up/
 *   node qa/screen-rules.mjs --base https://www.example.org --routes / --width 390 --width 1440 --json
 *
 * Options
 *   --base       origin to test (required)
 *   --routes     comma-separated paths, default "/"
 *   --width      repeatable, default 390 and 1440
 *   --check      repeatable; run only these checks
 *   --browser    chromium (default), webkit or firefox
 *   --executable path to a browser binary, when the bundled one is not installed
 *   --allow      repeatable text that may legitimately repeat on a screen
 *   --shots      directory for open-state captures, default /tmp/screen-rules-shots
 *   --fail-on    error (default), advisory or never
 *   --json       machine-readable output
 *
 * Exit code: 0 when nothing at or above the fail-on level was found, 1 when
 * something was, 2 when the run could not happen (no browser, bad URL).
 *
 * The script needs Playwright, from the repository that runs it. It resolves
 * "playwright" or "@playwright/test" next to this file, so copy it into a repo
 * that already has one of them, or set NODE_PATH.
 */
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const DATE_MONTHS = 'jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?';
const DAY_MONTH = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${DATE_MONTHS})\\b`, 'gi');
const MONTH_DAY = new RegExp(`\\b(${DATE_MONTHS})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'gi');
const ORDINAL_DAY_MONTH = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)\\s+(${DATE_MONTHS})\\b`, 'gi');
const FRESHNESS = /(last\s+(?:checked|updated|reviewed|synced|refreshed|verified)|checked\s+(?:at|on))\b/i;
const FRESHNESS_PLACEHOLDER = /\b(unavailable|unknown|not available|n\/a|none)\b/i;

export const CHECKS = {
  'duplicate-fact': { severity: 'error', rule: 1, summary: 'A fact appears more than once on one screen' },
  'last-updated': { severity: 'error', rule: 2, summary: 'Freshness wording is not one "Last updated" at the end' },
  'empty-panel': { severity: 'advisory', rule: 3, summary: 'A panel or control with nothing to show still renders' },
  'ordinal-dates': { severity: 'error', rule: 4, summary: 'A UI date has no ordinal' },
  'single-control-row': { severity: 'advisory', rule: 5, summary: 'A control sits alone on its row' },
  'filter-shift': { severity: 'error', rule: 5, summary: 'Opening a filter or menu moves the content' },
  'focus-pointer': { severity: 'error', rule: 10, summary: 'Focus ring shows after a pointer click, or is missing from the keyboard' },
  'external-new-tab': { severity: 'error', rule: 11, summary: 'An external link does not open a new tab' },
  favicon: { severity: 'error', rule: 12, summary: 'No favicon is declared' },
  'cta-word-count': { severity: 'advisory', rule: 13, summary: 'A call to action is longer than one word' },
  'underlined-links': { severity: 'advisory', rule: 14, summary: 'A UI link is underlined text' },
  'close-label': { severity: 'error', rule: 15, summary: 'A dismiss control is labelled "Close" rather than an X' },
  'filter-label': { severity: 'error', rule: 16, summary: 'A filter control is labelled "Filter"' },
  'demo-wording': { severity: 'error', rule: 17, summary: 'UI copy says "test" or "demo"' },
  'phone-inset': { severity: 'error', rule: 20, summary: 'A phone view on a card is cropped, stretched, in the wrong theme or too small' },
  'reveal-all-in-view': { severity: 'error', rule: 23, summary: 'Revealing everything leaves the new content below the fold or scrolls the page' },
  'interactive-state': { severity: 'error', rule: 22, summary: 'An opened menu, dialog or expanded row overflows the viewport, cannot be dismissed, or was not captured for review' },
};
const DEFAULT_CHECKS = Object.keys(CHECKS);
const INTERACTION_CHECKS = new Set(['filter-shift', 'focus-pointer', 'interactive-state', 'reveal-all-in-view']);

function normalise(text) {
  return String(text)
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .replace(/[\s.,;:!?·|–—-]+$/g, '')
    .trim();
}

function dateKeys(text) {
  const keys = [];
  let m;
  DAY_MONTH.lastIndex = 0;
  while ((m = DAY_MONTH.exec(text))) keys.push(`${Number(m[1])} ${m[2].slice(0, 3).toLowerCase()}`);
  MONTH_DAY.lastIndex = 0;
  while ((m = MONTH_DAY.exec(text))) keys.push(`${Number(m[2])} ${m[1].slice(0, 3).toLowerCase()}`);
  return [...new Set(keys)];
}

function hasOrdinalDate(text) {
  ORDINAL_DAY_MONTH.lastIndex = 0;
  return ORDINAL_DAY_MONTH.test(text);
}

function plainDateTokens(text) {
  const tokens = [];
  let m;
  DAY_MONTH.lastIndex = 0;
  while ((m = DAY_MONTH.exec(text))) {
    const day = m[0].trim().split(/\s+/)[0];
    if (!/(?:st|nd|rd|th)$/i.test(day)) tokens.push(m[0]);
  }
  MONTH_DAY.lastIndex = 0;
  while ((m = MONTH_DAY.exec(text))) tokens.push(m[0]);
  return tokens;
}

/** Everything the checks need, gathered in one page pass. */
function collect() {
  const visible = (el) => {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    if (s.visibility === 'hidden' || s.display === 'none' || Number(s.opacity) === 0) return false;
    if (el.closest('[aria-hidden="true"]')) return false;
    if (el.closest('.visually-hidden,.sr-only,.screen-reader-text,.skip-link')) return false;
    return true;
  };
  const pathOf = (el) => {
    const parts = [];
    let n = el;
    while (n && n.nodeType === 1 && n !== document.documentElement) {
      let p = n.tagName.toLowerCase();
      if (n.id) { parts.unshift(`${p}#${n.id}`); break; }
      const cls = typeof n.className === 'string' ? n.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
      if (cls) p += `.${cls}`;
      const parent = n.parentElement;
      if (parent) {
        const same = [...parent.children].filter((c) => c.tagName === n.tagName);
        if (same.length > 1) p += `:nth-of-type(${same.indexOf(n) + 1})`;
      }
      parts.unshift(p);
      n = n.parentElement;
    }
    return parts.join(' > ');
  };
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height) };
  };

  const root = document.querySelector('main') || document.body;
  const blocks = [];
  const seen = new Set();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (text.length < 2) continue;
    const el = node.parentElement;
    if (!el || seen.has(el)) continue;
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'OPTION'].includes(el.tagName)) continue;
    if (!visible(el)) continue;
    seen.add(el);
    blocks.push({
      text,
      path: pathOf(el),
      record: el.closest('li, article, tr, figure') ? pathOf(el.closest('li, article, tr, figure')) : '',
      tag: el.tagName.toLowerCase(),
      heading: /^h[1-4]$/.test(el.tagName.toLowerCase()),
      inHeader: !!el.closest('header'),
      inFooter: !!el.closest('footer'),
      inNav: !!el.closest('nav'),
      ...box(el),
    });
  }

  const controlSel = 'a[href], button, [role="button"], select, input:not([type="hidden"]), summary';
  const controls = [...document.querySelectorAll(controlSel)].filter(visible).map((el) => {
    const label = (el.getAttribute('aria-label') || el.textContent || el.value || '').replace(/\s+/g, ' ').trim();
    return {
      tag: el.tagName.toLowerCase(),
      path: pathOf(el),
      text: (el.textContent || '').replace(/\s+/g, ' ').trim(),
      label,
      classes: typeof el.className === 'string' ? el.className : '',
      decoration: getComputedStyle(el).textDecorationLine,
      ariaExpanded: el.getAttribute('aria-expanded'),
      ariaHasPopup: el.getAttribute('aria-haspopup') || '',
      // What aria-controls points at. A disclosure whose region is a menu,
      // listbox or dialog is a menu opener even without aria-haspopup; one whose
      // region is plain content (an FAQ answer) is not.
      controlsRole: (() => {
        const id = el.getAttribute('aria-controls');
        if (!id) return '';
        const target = document.getElementById(id);
        if (!target) return '';
        return (target.getAttribute('role') || target.tagName.toLowerCase());
      })(),
      href: el.getAttribute('href') || '',
      target: el.getAttribute('target') || '',
      type: el.getAttribute('type') || '',
      inHeader: !!el.closest('header'),
      hasImage: !!el.querySelector('img,svg'),
      ...box(el),
    };
  });

  const images = [...document.querySelectorAll('img[alt], svg[aria-label], [role="img"][aria-label]')].filter(visible).map((el) => ({
    name: (el.getAttribute('alt') || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(),
    path: pathOf(el),
    parentText: (el.parentElement?.textContent || '').replace(/\s+/g, ' ').trim(),
  })).filter((i) => i.name.length > 1);

  const panels = [...document.querySelectorAll('section, article, li, [class*="card"], [class*="panel"], [role="region"]')]
    .filter(visible)
    .map((el) => {
      const b = box(el);
      const style = getComputedStyle(el);
      const bordered = style.borderTopWidth !== '0px' || style.borderBottomWidth !== '0px' || style.backgroundColor !== 'rgba(0, 0, 0, 0)';
      const hasContent = !!el.querySelector('img,svg,video,canvas,input,select,textarea,button,a[href]') || (el.textContent || '').trim().length > 0;
      return { path: pathOf(el), ...b, bordered, hasContent, empty: el.hasAttribute('data-empty') };
    })
    .filter((p) => p.height > 40 && p.width > 40 && p.bordered);

  const phones = [...document.querySelectorAll('img')]
    .filter((el) => {
      if (!visible(el)) return false;
      const nw = el.naturalWidth;
      const nh = el.naturalHeight;
      if (!nw || !nh || nh <= nw * 1.5) return false;
      let node = el;
      for (let i = 0; i < 4 && node; i += 1, node = node.parentElement) {
        if (/phone|device|mock-?up|mobile/i.test(`${typeof node.className === 'string' ? node.className : ''} ${node.id || ''}`)) return true;
      }
      return false;
    })
    .map((el) => {
      const b = box(el);
      const rect = el.getBoundingClientRect();
      const frame = getComputedStyle(el);
      // The device frame is a border around the screen, not part of it, so the
      // screen's own proportions are measured inside the border. Measuring the
      // border box would report every framed phone as distorted.
      const frameX = (parseFloat(frame.borderLeftWidth) || 0) + (parseFloat(frame.borderRightWidth) || 0);
      const frameY = (parseFloat(frame.borderTopWidth) || 0) + (parseFloat(frame.borderBottomWidth) || 0);
      const card = el.closest('[class*="project"], [class*="card"], article, section, li') || el.parentElement;
      return {
        path: pathOf(el),
        width: Math.round(b.width),
        height: Math.round(b.height),
        screenWidth: Math.max(rect.width - frameX, 0),
        screenHeight: Math.max(rect.height - frameY, 0),
        naturalWidth: el.naturalWidth,
        naturalHeight: el.naturalHeight,
        containerWidth: card ? Math.round(card.getBoundingClientRect().width) : 0,
      };
    });

  const favicon = [...document.querySelectorAll('link[rel]')].some((l) => /(^|\s)icon(\s|$)/i.test(l.getAttribute('rel') || '') && l.getAttribute('href'));

  return { blocks, controls, images, panels, phones, favicon, origin: location.origin, title: document.title };
}

// Blocks that sit in different records of a list are separate entries, so a
// value they share is data rather than a repeated fact: two clubs running the
// same term, or two events on the same date, must not fail. A repeat inside one
// record, or in the page's own copy, is still a finding.
function repeatWithinRecord(list) {
  const byRecord = new Map();
  for (const b of list) {
    const key = b.record || '~page';
    if (!byRecord.has(key)) byRecord.set(key, []);
    byRecord.get(key).push(b);
  }
  for (const group of byRecord.values()) if (group.length > 1) return group;
  return [];
}

function findingsFor(page, name) {
  const out = [];
  const add = (message, item) => out.push({ check: name, rule: CHECKS[name].rule, severity: CHECKS[name].severity, route: page.route, width: page.width, message, ...item });
  const blocks = page.data.blocks;
  const contentBlocks = blocks.filter((b) => !b.inNav);

  if (name === 'duplicate-fact') {
    const groups = new Map();
    for (const b of contentBlocks) {
      if (b.text.length < 8) continue;
      const key = normalise(b.text);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }
    for (const [key, list] of groups) {
      if (list.length < 2) continue;
      if (page.allow.some((a) => key.includes(normalise(a)))) continue;
      const isHeading = list.every((b) => b.heading);
      const longEnough = key.length >= 25;
      if (!isHeading && !longEnough) continue;
      const repeated = repeatWithinRecord(list);
      if (!repeated.length) continue;
      add(`"${list[0].text.slice(0, 80)}" appears ${repeated.length} times`, { elements: repeated.map((b) => b.path) });
    }
    const dates = new Map();
    for (const b of contentBlocks) {
      if (b.inFooter) continue;
      if (/^last updated\b/i.test(b.text.trim())) continue;
      for (const key of dateKeys(b.text)) {
        if (!dates.has(key)) dates.set(key, []);
        dates.get(key).push(b);
      }
    }
    for (const [key, list] of dates) {
      if (list.length < 2) continue;
      if (page.allow.some((a) => normalise(a) === key)) continue;
      const repeated = repeatWithinRecord(list);
      if (!repeated.length) continue;
      add(`the date ${key.replace(' ', ' ')} appears in ${repeated.length} places`, { elements: [...new Set(repeated.map((b) => b.path))] });
    }
    for (const image of page.data.images) {
      const text = normalise(image.parentText);
      if (!text) continue;
      const nameKey = normalise(image.name);
      if (nameKey.length > 2 && text.replace(nameKey, '').trim().length === 0 && page.data.blocks.some((b) => normalise(b.text) === nameKey)) {
        add(`"${image.name}" is repeated as text beside its own logo`, { elements: [image.path] });
      }
    }
  }

  if (name === 'last-updated') {
    // A freshness line is a short status line, or a block that starts with the
    // phrase. "Last updated" inside a paragraph of prose is not a status line.
    const candidates = contentBlocks.filter((b) => FRESHNESS.test(b.text) && (b.text.trim().length <= 60 || FRESHNESS.test(b.text.trim().slice(0, 12))));
    if (candidates.length > 1) add(`${candidates.length} freshness lines on one screen`, { elements: candidates.map((b) => b.path) });
    for (const b of candidates) {
      if (!/^last updated\b/i.test(b.text.trim())) add(`freshness line reads "${b.text.slice(0, 60)}", not "Last updated"`, { elements: [b.path] });
      if (FRESHNESS_PLACEHOLDER.test(b.text)) add(`freshness line shows a placeholder: "${b.text.slice(0, 60)}"`, { elements: [b.path] });
      const others = contentBlocks.filter((o) => o !== b && !/©|copyright|charity|company no|registered/i.test(o.text));
      const lowest = Math.max(...others.map((o) => o.bottom), 0);
      if (b.bottom < lowest - 2) add('freshness line is not the last content on the page', { elements: [b.path] });
      if (b.inHeader) add('freshness line sits in the header', { elements: [b.path] });
    }
  }

  if (name === 'empty-panel') {
    for (const p of page.data.panels) {
      if (p.empty || p.hasContent) continue;
      add(`empty panel renders ${p.height}px tall`, { elements: [p.path] });
    }
  }

  if (name === 'ordinal-dates') {
    for (const b of contentBlocks) {
      for (const token of plainDateTokens(b.text)) {
        add(`date "${token}" has no ordinal (use "27th Dec")`, { elements: [b.path] });
      }
    }
  }

  if (name === 'single-control-row') {
    // A logo link alone in the header, and a credit alone in the footer, are
    // deliberate. The rule is about page controls floating on their own row.
    const controls = page.data.controls.filter((c) => !c.inFooter && !(c.inHeader && (c.href === '/' || c.href === '#')));
    const rows = new Map();
    for (const c of controls) {
      const key = Math.round(c.top / 8);
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(c);
    }
    const multi = [...rows.values()].filter((r) => r.length > 1);
    if (!multi.length) return out;
    for (const row of rows.values()) {
      if (row.length !== 1) continue;
      const c = row[0];
      if (c.width > 320) continue;
      const near = multi.find((r) => Math.abs(r[0].top - c.top) < 40);
      if (!near) continue;
      add(`"${c.label.slice(0, 40)}" sits alone on its row`, { elements: [c.path] });
    }
  }

  if (name === 'external-new-tab') {
    const origin = page.data.origin;
    for (const c of page.data.controls) {
      if (c.tag !== 'a' || !/^https?:/i.test(c.href)) continue;
      let url;
      try { url = new URL(c.href, origin); } catch { continue; }
      if (url.origin === origin) continue;
      if (page.sameSite.includes(url.origin)) continue;
      if (c.target === '_blank') continue;
      add(`external link "${(c.text || c.label).slice(0, 40)}" opens in the same tab`, { elements: [c.path] });
    }
  }

  if (name === 'phone-inset') {
    const minShare = page.width <= 500 ? 0.25 : 0.15;
    for (const ph of page.data.phones) {
      const natural = ph.naturalWidth / ph.naturalHeight;
      // Proportions of the screen inside the frame; the share below is the
      // visible phone, frame included.
      const shown = ph.screenHeight > 0 ? ph.screenWidth / ph.screenHeight : ph.width / ph.height;
      if (Math.abs(shown - natural) / natural > 0.02) {
        add(`phone view shows ${shown.toFixed(3)} against its own ${natural.toFixed(3)}: cropped or stretched`, { elements: [ph.path] });
      }
      if (ph.containerWidth && ph.width / ph.containerWidth < minShare) {
        add(`phone view is ${Math.round((100 * ph.width) / ph.containerWidth)}% of its card, under the ${Math.round(minShare * 100)}% minimum`, { elements: [ph.path] });
      }
    }
  }

  if (name === 'favicon') {
    if (!page.data.favicon) add('no favicon link in the document head', { elements: ['head'] });
  }

  if (name === 'cta-word-count') {
    for (const c of page.data.controls) {
      if (!/\bbutton\b|\bcta\b/i.test(c.classes)) continue;
      const words = c.text.replace(/\s+/g, ' ').trim().split(' ').filter((w) => /[a-z0-9]/i.test(w));
      if (words.length > 1) add(`call to action "${c.text.slice(0, 40)}" is ${words.length} words`, { elements: [c.path] });
    }
  }

  if (name === 'underlined-links') {
    for (const c of page.data.controls) {
      if (c.tag !== 'a' || !c.text) continue;
      const decoration = c.decoration || '';
      if (!/underline/.test(decoration)) continue;
      if (page.data.blocks.some((b) => b.tag === 'p' && b.text.includes(c.text.slice(0, 20)))) continue;
      add(`link "${c.text.slice(0, 40)}" is underlined text`, { elements: [c.path] });
    }
  }

  if (name === 'close-label') {
    for (const c of page.data.controls) {
      const label = normalise(c.label);
      if (label === 'close' || label === 'close photo' || label === 'close dialog' || label === 'dismiss') {
        if (c.hasImage || /^(×|x)$/i.test(c.text.trim())) continue;
        add(`dismiss control is labelled "${c.label}"`, { elements: [c.path] });
      }
    }
  }

  if (name === 'filter-label') {
    for (const c of page.data.controls) {
      const label = normalise(c.label);
      if (/^filters?$/.test(label) || /^filter by\b/.test(label)) {
        add(`filter control is labelled "${c.label}"`, { elements: [c.path] });
      }
    }
  }

  if (name === 'demo-wording') {
    for (const b of contentBlocks) {
      if (!/\b(demo|dummy)\b/i.test(b.text)) continue;
      if (page.allow.some((a) => normalise(b.text).includes(normalise(a)))) continue;
      add(`copy says "${b.text.slice(0, 60)}"`, { elements: [b.path] });
    }
    // "test" used as an ordinary verb - "we test them and refurbish them" - is
    // prose, not placeholder wording. A bare "test", or a label like "test mode",
    // "test data" or "test page", is still a finding.
    const testAsVerb = /\b(?:to\s+)?test\s+(?:them|it|these|those|your|the|each|all|our|any)\b/i;
    for (const b of contentBlocks) {
      if (!/\btest\b/i.test(b.text)) continue;
      if (/test account|latest|contest/i.test(b.text)) continue;
      if (testAsVerb.test(b.text)) continue;
      if (page.allow.some((a) => normalise(b.text).includes(normalise(a)))) continue;
      add(`copy says "${b.text.slice(0, 60)}"`, { elements: [b.path] });
    }
  }

  return out;
}

async function interactionFindings(page, name, browserPage) {
  const out = [];
  const add = (message, item) => out.push({ check: name, rule: CHECKS[name].rule, severity: CHECKS[name].severity, route: page.route, width: page.width, message, ...item });

  if (name === 'filter-shift') {
    const triggers = page.data.controls.filter((c) => {
      if (c.ariaExpanded !== 'false' || !['button', 'summary'].includes(c.tag) || c.href) return false;
      const identity = `${c.path} ${c.label} ${c.classes}`;
      const namedFilterOrMenu = /\b(?:filters?|menus?|dropdowns?)\b/i.test(identity);
      const hasPopup = c.ariaHasPopup && c.ariaHasPopup !== 'false';
      const controlsMenu = /^(menu|menubar|listbox|dialog|alertdialog|grid|tree)$/.test(c.controlsRole || '');
      return namedFilterOrMenu || hasPopup || controlsMenu;
    }).slice(0, 3);
    // Wait for the page to stop moving before marking anything. A heading that
    // is still settling would otherwise be marked mid-reflow and its own
    // reflow reported as a shift caused by the click.
    let settled = false;
    for (let i = 0, previous = null; i < 15; i += 1) {
      const measurement = await browserPage.evaluate(() => {
        const root = document.querySelector('main') || document.body;
        const animating = document.getAnimations().some((animation) => {
          const iterations = animation.effect?.getTiming().iterations;
          return ['running', 'pending'].includes(animation.playState) && iterations !== Infinity;
        });
        return { height: Math.round(root.getBoundingClientRect().height), animating };
      }).catch(() => null);
      const height = measurement?.height ?? null;
      if (height !== null && height === previous && !measurement.animating) { settled = true; break; }
      previous = height;
      await browserPage.waitForTimeout(100);
    }
    if (!settled) {
      // Never measure a page that is still moving: the movement would be
      // blamed on the click.
      add('the page was still settling after 1.5s, so opening a filter could not be measured');
      return out;
    }
    for (const trigger of triggers) {
      const before = await browserPage.evaluate((sel) => {
        const trigger = document.querySelector(sel);
        if (!trigger) return null;
        const t = trigger.getBoundingClientRect();
        const root = document.querySelector('main') || document.body;
        const nodes = [...root.querySelectorAll('h1,h2,h3,p,li,div')].filter((el) => el.getBoundingClientRect().height > 8);
        const first = nodes.find((el) => el.getBoundingClientRect().top >= t.bottom - 1);
        if (!first) return null;
        first.setAttribute('data-screen-rules-mark', '');
        return Math.round(first.getBoundingClientRect().top + scrollY);
      }, trigger.path);
      try {
        await browserPage.click(trigger.path, { timeout: 2000 });
      } catch { continue; }
      // Read the marked element until it stops moving, so a transition still in
      // flight is not reported as a shift. Two identical reads 100ms apart, or
      // 1.2s at most.
      let after = null;
      let previous;
      let stableAfter = false;
      let steady = 0;
      for (let i = 0; i < 18; i += 1) {
        await browserPage.waitForTimeout(100);
        const measurement = await browserPage.evaluate(() => {
          const marked = document.querySelector('[data-screen-rules-mark]');
          const animating = document.getAnimations().some((animation) => {
            const iterations = animation.effect?.getTiming().iterations;
            return ['running', 'pending'].includes(animation.playState) && iterations !== Infinity;
          });
          return {
            top: marked ? Math.round(marked.getBoundingClientRect().top + scrollY) : null,
            animating,
          };
        });
        const current = measurement.top;
        after = current;
        if (current === previous && !measurement.animating) {
          steady += 1;
          if (steady >= 2 && i >= 8) { stableAfter = true; break; }
        } else { steady = 0; }
        previous = current;
      }
      if (!stableAfter) {
        add(`the content was still moving 1.2s after opening "${trigger.label.slice(0, 40)}"`, { elements: [trigger.path] });
        await browserPage.evaluate(() => document.querySelectorAll('[data-screen-rules-mark]').forEach((el) => el.removeAttribute('data-screen-rules-mark'))).catch(() => {});
        await browserPage.keyboard.press('Escape').catch(() => {});
        continue;
      }
      if (after === null || before === null) {
        // The marked node went away (or was never marked): that is a failed
        // measurement, never a clean result.
        add(`the marked content could not be measured after opening "${trigger.label.slice(0, 40)}"`, { elements: [trigger.path] });
        await browserPage.evaluate(() => document.querySelectorAll('[data-screen-rules-mark]').forEach((el) => el.removeAttribute('data-screen-rules-mark'))).catch(() => {});
        await browserPage.keyboard.press('Escape').catch(() => {});
        continue;
      }
      if (before !== null && after !== null && Math.abs(after - before) > 1) {
        add(`opening "${trigger.label.slice(0, 40)}" moved the content ${after - before}px`, { elements: [trigger.path] });
      }
      await browserPage.evaluate(() => document.querySelectorAll('[data-screen-rules-mark]').forEach((el) => el.removeAttribute('data-screen-rules-mark'))).catch(() => {});
      await browserPage.keyboard.press('Escape').catch(() => {});
    }
  }

  if (name === 'reveal-all-in-view') {
    // 31 Dec 2026 (Nick): "Reveal all 5 shouldn't involve scrolling down". A
    // control that reveals everything at once has to leave what it revealed on
    // screen, without moving the reader or making them scroll, and a control
    // that shows nothing at all is broken.
    // A control that is already expanded would collapse on a click, so it is not
    // a reveal to measure; a page that expands everything first must not make its
    // own per-section reveals look broken.
    const triggers = page.data.controls.filter((c) => c.tag === 'button' && !c.href && c.ariaExpanded !== 'true'
      && /(reveal|show|expand|open)\s+(all|everything|every|the\s+rest)|all\s+(answers|responses)/i.test(c.label));

    // Condition waits, not fixed sleeps: settle until the scroll position and the
    // visible-block count have both stopped changing.
    const settle = async () => {
      const started = Date.now();
      let last = null;
      while (Date.now() - started < 3000) {
        const now = await browserPage.evaluate(() => {
          const root = document.querySelector('main') || document.body;
          const running = document.getAnimations().filter((a) => a.playState === 'running').length;
          const count = [...root.querySelectorAll('*')].filter((n) => n.getBoundingClientRect().height > 8 && (n.textContent || '').trim()).length;
          return `${Math.round(scrollY)}:${running}:${count}`;
        }).catch(() => null);
        if (now === last) return;
        last = now;
        await browserPage.waitForTimeout(60);
      }
    };

    for (const trigger of triggers) {
      // A fresh load per control: a reveal that expands the page must not change
      // what the next control's click is measured against.
      await browserPage.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
      // Re-read the control's state at click time: a page whose "reveal all" has
      // already expanded its sections would otherwise have each per-section
      // control collapse on the click and look like a reveal that shows nothing.
      const expandedNow = await browserPage.evaluate((sel) => document.querySelector(sel)?.getAttribute('aria-expanded'), trigger.path).catch(() => null);
      if (expandedNow === 'true') continue;
      await browserPage.evaluate((sel) => document.querySelector(sel)?.scrollIntoView({ block: 'center' }), trigger.path).catch(() => {});
      await settle();
      const before = await browserPage.evaluate((sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const root = document.querySelector('main') || document.body;
        const shown = (node) => {
          const r = node.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return false;
          if (node.closest('[hidden],[aria-hidden="true"],details:not([open])')) return false;
          let walk = node;
          while (walk && walk !== root) {
            const style = getComputedStyle(walk);
            if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return false;
            walk = walk.parentElement;
          }
          return true;
        };
        const contentNodes = (root) => {
          // Any element the reader can see that carries its own text or media, not
          // a fixed list of tags: a reveal may show a div, a span, a definition
          // list or an image, and all of them count.
          const media = /^(IMG|PICTURE|VIDEO|SVG|CANVAS)$/;
          // An element counts when it holds text of its own or is media. Text in a
          // child belongs to that child, and a hidden child never suppresses the
          // visible text around it.
          return [...root.querySelectorAll('*')].filter((node) => {
            if (media.test(node.tagName)) return true;
            return [...node.childNodes].some((child) => child.nodeType === 3 && (child.textContent || '').trim());
          });
        };
        contentNodes(root).forEach((node) => {
          node.setAttribute('data-sr-known', '');
          if (shown(node)) node.setAttribute('data-sr-was', '');
        });
        const ownText = (node) => [...node.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent || '').join(' ');
        const text = contentNodes(root).filter(shown).map(ownText).join(' ').replace(/\s+/g, ' ').trim();
        return { scrollY: Math.round(scrollY), text };
      }, trigger.path);
      if (!before) continue;
      const clean = () => browserPage.evaluate(() => document.querySelectorAll('[data-sr-known]').forEach((el) => { el.removeAttribute('data-sr-known'); el.removeAttribute('data-sr-was'); })).catch(() => {});
      try {
        // A real click, so a control that something covers or that cannot be
        // clicked is reported rather than measured as a pass.
        await browserPage.click(trigger.path, { timeout: 2000 });
      } catch {
        await clean();
        add(`could not click the reveal control "${trigger.label.slice(0, 40)}", so its reveal was never measured`, { elements: [trigger.path] });
        continue;
      }
      await settle();
      const after = await browserPage.evaluate((beforeText) => {
        const root = document.querySelector('main') || document.body;
        const shown = (node) => {
          const r = node.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return false;
          if (node.closest('[hidden],[aria-hidden="true"],details:not([open])')) return false;
          let walk = node;
          while (walk && walk !== root) {
            const style = getComputedStyle(walk);
            if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return false;
            walk = walk.parentElement;
          }
          return true;
        };
        // Newly added nodes have no marker; unhidden ones have the marker but no
        // record of having been visible. An answer still hidden or transparent
        // counts as neither.
        const contentNodes = (root) => {
          // Any element the reader can see that carries its own text or media, not
          // a fixed list of tags: a reveal may show a div, a span, a definition
          // list or an image, and all of them count.
          const media = /^(IMG|PICTURE|VIDEO|SVG|CANVAS)$/;
          // An element counts when it holds text of its own or is media. Text in a
          // child belongs to that child, and a hidden child never suppresses the
          // visible text around it.
          return [...root.querySelectorAll('*')].filter((node) => {
            if (media.test(node.tagName)) return true;
            return [...node.childNodes].some((child) => child.nodeType === 3 && (child.textContent || '').trim());
          });
        };
        const fresh = contentNodes(root)
          .filter((node) => !node.hasAttribute('data-sr-was') && shown(node))
          .map((node) => node.getBoundingClientRect())
          .sort((a, b) => a.top - b.top);
        const ownText = (node) => [...node.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent || '').join(' ');
        const text = contentNodes(root).filter(shown).map(ownText).join(' ').replace(/\s+/g, ' ').trim();
        return { scrollY: Math.round(scrollY), changed: text !== beforeText, revealed: fresh.length, firstTop: fresh.length ? Math.round(fresh[0].top) : null, viewport: Math.round(innerHeight) };
      }, before.text);
      await clean();
      if (after.scrollY !== before.scrollY) {
        add(`revealing everything scrolled the page ${after.scrollY - before.scrollY}px`, { elements: [trigger.path] });
      }
      if (!after.changed && after.revealed === 0) {
        add('revealing everything showed nothing visible, so the control revealed no content', { elements: [trigger.path] });
      } else if (after.revealed > 0 && after.firstTop !== null && after.firstTop > after.viewport - 1) {
        add(`revealing everything put the first new item ${after.firstTop - after.viewport}px below the fold`, { elements: [trigger.path] });
      }
    }
  }

  if (name === 'focus-pointer') {
    const target = page.data.controls.find((c) => c.tag === 'button' || (c.tag === 'a' && c.href && !c.href.startsWith('#')));
    if (!target) return out;
    await browserPage.evaluate(() => {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      window.__screenRulesBlock = (event) => { event.preventDefault(); event.stopPropagation(); };
      document.addEventListener('click', window.__screenRulesBlock, true);
    });
    try {
      await browserPage.click(target.path, { timeout: 2000 });
      const pointer = await browserPage.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const s = getComputedStyle(el);
        return { outline: s.outlineStyle, width: s.outlineWidth, shadow: s.boxShadow };
      });
      if (pointer && pointer.outline !== 'none' && pointer.width !== '0px') {
        add(`focus ring visible after a pointer click on "${target.label.slice(0, 40)}"`, { elements: [target.path] });
      }
    } catch (error) {
      // The control could not be clicked, so its pointer focus state was never
      // measured: report that rather than passing the rule unmeasured.
      add(`could not click "${target.label.slice(0, 40)}" to check its pointer focus state: ${String(error?.message ?? error).split('\n')[0].trim()}`, { elements: [target.path] });
    }
    finally {
      await browserPage.evaluate(() => {
        document.removeEventListener('click', window.__screenRulesBlock, true);
        delete window.__screenRulesBlock;
      }).catch(() => {});
    }
    await browserPage.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); });
    let keyboard = null;
    for (let i = 0; i < 8; i += 1) {
      await browserPage.keyboard.press('Tab');
      keyboard = await browserPage.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const s = getComputedStyle(el);
        return { outline: s.outlineStyle, width: s.outlineWidth, shadow: s.boxShadow, tag: el.tagName.toLowerCase(), control: el.matches('a[href],button,input,select,summary,[role="button"]') };
      });
      if (keyboard?.control) break;
    }
    if (keyboard?.control && keyboard.outline === 'none' && keyboard.shadow === 'none') {
      add('no focus ring on a keyboard Tab stop', { elements: [keyboard.tag] });
    }
  }

  if (name === 'interactive-state') {
    // Every menu, dialog and expanded row gets opened, measured and captured at
    // this width. A passing rule cannot stand in for looking at the open state.
    const dir = page.shots || '/tmp/screen-rules-shots';
    try { mkdirSync(dir, { recursive: true }); } catch { /* reported by the capture failing */ }
    const slug = (page.route.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root').slice(0, 40);
    const openers = await browserPage.evaluate(() => {
      const out = [];
      const order = ['[data-item-actions-open]', '[aria-haspopup="dialog"]', '[aria-haspopup="menu"]', '[aria-haspopup]', 'button[aria-expanded]', 'details > summary'];
      const seen = new Set();
      const candidates = [];
      for (const sel of order) {
        for (const el of document.querySelectorAll(sel)) {
          if (seen.has(el)) continue;
          seen.add(el);
          candidates.push(el);
        }
      }
      for (const el of candidates) {
        const r = el.getBoundingClientRect();
        if (r.width < 8 || r.height < 8) continue;
        if (out.some((o) => document.querySelector(o.sel)?.contains(el))) continue;
        const id = `sr-open-${out.length}`;
        el.setAttribute('data-screen-rules-open', id);
        out.push({
          sel: `[data-screen-rules-open="${id}"]`,
          label: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
          // A disclosure that is already open on load shows its open state on the
          // page as served, so clicking it has nothing new to reveal.
          openOnLoad: el.getAttribute('aria-expanded') === 'true' || (el.tagName === 'SUMMARY' && !!el.closest('details')?.open),
        });
        if (out.length >= 6) break;
      }
      return out;
    });
    const nothingVisible = [];
    const measureOpenState = (sel) => browserPage.evaluate((selector) => {
      const trigger = document.querySelector(selector);
      const size = (el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? r : null;
      };
      let el = null;
      for (const named of ['dialog[open]', 'details[open]', '[role="menu"]', '[role="dialog"]', '[role="listbox"]', '[data-item-actions-panel]', '[popover]:popover-open']) {
        const found = [...document.querySelectorAll(named)].find((n) => size(n));
        if (found) { el = found; break; }
      }
      if (!el && trigger?.getAttribute('aria-controls')) {
        const region = document.getElementById(trigger.getAttribute('aria-controls'));
        if (region && size(region)) el = region;
      }
      if (!el && trigger?.getAttribute('aria-expanded') === 'true') el = trigger;
      const r = el ? size(el) : null;
      if (!el || !r) return { open: false };
      return {
        open: true,
        tag: el.tagName.toLowerCase(),
        modal: el.tagName.toLowerCase() === 'dialog',
        rect: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) },
        viewport: { width: innerWidth, height: innerHeight },
        docScrollWidth: document.documentElement.scrollWidth,
      };
    }, sel);
    const stillOpenAfterEscape = async () => {
      await browserPage.keyboard.press('Escape').catch(() => {});
      await browserPage.waitForTimeout(120);
      return browserPage.evaluate(() => {
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
        const names = ['dialog[open]', '[role="menu"]', '[role="dialog"]', '[role="listbox"]', '[data-item-actions-panel]', '[popover]:popover-open'];
        const open = [];
        for (const sel of names) {
          for (const el of document.querySelectorAll(sel)) if (visible(el)) open.push(`${el.tagName.toLowerCase()}${el.getAttribute('role') ? `[role=${el.getAttribute('role')}]` : ''}`);
        }
        return [...new Set(open)];
      });
    };
    const forceClose = () => browserPage.evaluate(() => {
      document.querySelectorAll('dialog[open]').forEach((d) => d.close?.());
      for (const el of document.querySelectorAll('[role="menu"],[role="dialog"],[role="listbox"],[data-item-actions-panel]')) el.setAttribute('hidden', '');
    }).catch(() => {});
    for (const [index, opener] of openers.entries()) {
      // An opener that is already expanded shows its open state on the page as
      // served. Capture that state before touching it: clicking would collapse
      // it and the review would see the closed page instead of the open one.
      if (opener.openOnLoad) {
        const state = await measureOpenState(opener.sel);
        let capture = null;
        try {
          capture = join(dir, `${slug}-${page.width}-${index + 1}.png`);
          await browserPage.screenshot({ path: capture });
          if (page.captures) page.captures.push({ route: page.route, width: page.width, opener: opener.label, state: state.open ? state.tag : 'none', asLoaded: true, path: capture });
        } catch { capture = null; }
        if (!state.open) {
          nothingVisible.push(opener.label);
        } else {
          const { rect, viewport } = state;
          if (rect.left < -1 || rect.right > viewport.width + 1) {
            add(`open state of "${opener.label}" extends past the ${viewport.width}px viewport (${rect.left} to ${rect.right})`, { elements: [opener.sel], capture });
          }
          if (state.docScrollWidth > viewport.width + 1) {
            add(`"${opener.label}" is expanded on load and the page is ${state.docScrollWidth}px wide at ${viewport.width}px`, { elements: [opener.sel], capture });
          }
          if (state.modal && (rect.top < -1 || rect.bottom > viewport.height + 1)) {
            add(`the dialog for "${opener.label}" is clipped by the viewport (${rect.top} to ${rect.bottom} of ${viewport.height}px)`, { elements: [opener.sel], capture });
          }
          if (!capture) add(`could not capture the open state of "${opener.label}" for review`, { elements: [opener.sel] });
        }
        // The dismissal check applies to an as-loaded state too: Escape must close
        // what is open, whatever opened it.
        const stillOpenAsLoaded = await stillOpenAfterEscape();
        if (stillOpenAsLoaded.length) {
          add(`open state of "${opener.label}" did not close with Escape (still open: ${stillOpenAsLoaded.join(', ')})`, { severity: 'advisory', elements: [opener.sel] });
          await forceClose();
        }
        continue;
      }
      await browserPage.keyboard.press('Escape').catch(() => {});
      await browserPage.evaluate(() => {
        window.__screenRulesSeen = new WeakSet();
        window.__screenRulesVisible = new WeakSet();
        document.querySelectorAll('*').forEach((el) => {
          window.__screenRulesSeen.add(el);
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.height > 0) window.__screenRulesVisible.add(el);
        });
      });
      try {
        await browserPage.click(opener.sel, { timeout: 2000 });
      } catch (error) {
        // A control that will not click leaves its open state unreviewed, so the
        // rule cannot pass on it: report the failed click instead of skipping it.
        add(`could not click "${opener.label}" to open it: ${String(error?.message ?? error).split('\n')[0].trim()}`, { elements: [opener.sel] });
        continue;
      }
      await browserPage.waitForTimeout(250);
      const state = await browserPage.evaluate((sel) => {
        const trigger = document.querySelector(sel);
        const size = (el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 ? r : null;
        };
        let el = null;
        for (const named of ['dialog[open]', 'details[open]', '[role="menu"]', '[role="dialog"]', '[role="listbox"]', '[data-item-actions-panel]', '[popover]:popover-open']) {
          const found = [...document.querySelectorAll(named)].find((n) => size(n));
          if (found) { el = found; break; }
        }
        if (!el) {
          const fresh = [...document.querySelectorAll('body *')].filter((n) => !window.__screenRulesSeen?.has(n) && size(n) && !trigger?.contains(n));
          if (fresh.length) el = fresh.sort((a, b) => size(b).width * size(b).height - size(a).width * size(a).height)[0];
        }
        if (!el) {
          const shown = [...document.querySelectorAll('body *')].filter((n) => size(n) && !window.__screenRulesVisible?.has(n) && !trigger?.contains(n));
          if (shown.length) el = shown.sort((a, b) => size(b).width * size(b).height - size(a).width * size(a).height)[0];
        }
        if (!el && trigger?.getAttribute('aria-controls')) {
          const region = document.getElementById(trigger.getAttribute('aria-controls'));
          if (region && size(region)) el = region;
        }
        if (!el && trigger?.getAttribute('aria-expanded') === 'true') el = trigger;
        const r = el ? size(el) : null;
        const expanded = trigger?.getAttribute('aria-expanded') === 'true';
        if (!el || !r) return { open: false, expanded };
        return {
          open: true,
          tag: el.tagName.toLowerCase(),
          modal: el.tagName.toLowerCase() === 'dialog',
          rect: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) },
          viewport: { width: innerWidth, height: innerHeight },
          docScrollWidth: document.documentElement.scrollWidth,
        };
      }, opener.sel);
      let capture = null;
      try {
        capture = join(dir, `${slug}-${page.width}-${index + 1}.png`);
        await browserPage.screenshot({ path: capture });
        if (page.captures) page.captures.push({ route: page.route, width: page.width, opener: opener.label, state: state.open ? state.tag : 'none', path: capture });
      } catch { capture = null; }
      if (!state.open) {
        if (!state.expanded && !opener.openOnLoad) nothingVisible.push(opener.label);
      } else {
        const { rect, viewport } = state;
        if (rect.left < -1 || rect.right > viewport.width + 1) {
          add(`open state of "${opener.label}" extends past the ${viewport.width}px viewport (${rect.left} to ${rect.right})`, { elements: [opener.sel], capture });
        }
        if (state.docScrollWidth > viewport.width + 1) {
          add(`opening "${opener.label}" added horizontal scroll: the page is ${state.docScrollWidth}px wide at ${viewport.width}px`, { elements: [opener.sel], capture });
        }
        if (state.modal && (rect.top < -1 || rect.bottom > viewport.height + 1)) {
          add(`the dialog for "${opener.label}" is clipped by the viewport (${rect.top} to ${rect.bottom} of ${viewport.height}px)`, { elements: [opener.sel], capture });
        }
        if (!capture) add(`could not capture the open state of "${opener.label}" for review`, { elements: [opener.sel] });
      }
      // Escape must dismiss whatever opened, not only a dialog: a menu or
      // listbox left open covers the page and the next opener is measured through it.
      const stillOpen = await stillOpenAfterEscape();
      if (stillOpen.length) {
        add(`open state of "${opener.label}" did not close with Escape (still open: ${stillOpen.join(', ')})`, { severity: 'advisory', elements: [opener.sel] });
        await forceClose();
      }
    }
    await browserPage.evaluate(() => document.querySelectorAll('[data-screen-rules-open]').forEach((el) => el.removeAttribute('data-screen-rules-open'))).catch(() => {});
    if (nothingVisible.length) {
      add(`opening ${nothingVisible.length} control(s) produced nothing visible to review: ${[...new Set(nothingVisible)].join(', ')} - capture the open state with the fixture harness that forces the dialog and name that capture in the release evidence`, { severity: 'advisory', elements: [] });
    }
  }

  return out;
}

async function loadPlaywright() {
  for (const name of ['playwright', '@playwright/test']) {
    try {
      return await import(name);
    } catch { /* try the next one */ }
  }
  throw new Error('Playwright is not installed here. Run this from a repository that has playwright or @playwright/test, or set NODE_PATH.');
}

export async function audit(options) {
  const {
    base,
    routes = ['/'],
    widths = [390, 1440],
    checks = DEFAULT_CHECKS,
    browser: browserName = 'chromium',
    executable,
    allow = [],
    sameSite = [],
    shots = '/tmp/screen-rules-shots',
    log = () => {},
  } = options;
  const playwright = await loadPlaywright();
  const browser = await playwright[browserName].launch(executable ? { executablePath: executable } : {});
  const findings = [];
  const pages = [];
  const captures = [];
  try {
    for (const width of widths) {
      for (const route of routes) {
        const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
        const page = await context.newPage();
        const url = new URL(route, base).href;
        try {
          const response = await page.goto(url, { waitUntil: 'load', timeout: 30000 });
          const status = response ? response.status() : 0;
          if (status >= 400 || status === 0) {
            findings.push({ check: 'http-status', rule: 0, severity: 'error', route, width, message: `route returned ${status || 'no response'}`, elements: [url] });
            pages.push({ route, width, title: null });
            continue;
          }
          await page.evaluate(() => document.fonts.ready).catch(() => {});
          const data = await page.evaluate(collect);
          const record = { route, width, url, data, allow, sameSite, shots, captures };
          pages.push({ route, width, title: data.title });
          for (const check of checks) {
            if (INTERACTION_CHECKS.has(check)) continue;
            findings.push(...findingsFor(record, check));
          }
          for (const check of checks) {
            if (!INTERACTION_CHECKS.has(check)) continue;
            findings.push(...await interactionFindings(record, check, page));
          }
          log(`${route} @${width}: ${findings.filter((f) => f.route === route && f.width === width).length} finding(s)`);
        } finally {
          await context.close();
        }
      }
    }
  } finally {
    await browser.close();
  }
  return { findings, pages, captures };
}

function printHuman(result, checks) {
  const { findings, pages, captures = [] } = result;
  console.log(`screen-rules: ${pages.length} page load(s), ${findings.length} finding(s), ${captures.length} open-state capture(s)`);
  for (const f of findings) {
    const mark = f.severity === 'error' ? 'FAIL' : 'note';
    console.log(`  [${mark}] rule ${f.rule} ${f.check} ${f.route} @${f.width}: ${f.message}`);
    for (const el of f.elements || []) console.log(`         ${el}`);
  }
  const failed = new Set(findings.filter((f) => f.severity === 'error').map((f) => f.check));
  const passed = checks.filter((c) => !failed.has(c));
  if (passed.length) console.log(`  passed: ${passed.join(', ')}`);
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({
      options: {
        base: { type: 'string' },
        routes: { type: 'string' },
        width: { type: 'string', multiple: true },
        check: { type: 'string', multiple: true },
        browser: { type: 'string', default: 'chromium' },
        executable: { type: 'string' },
        allow: { type: 'string', multiple: true },
        'same-site': { type: 'string', multiple: true },
        shots: { type: 'string' },
        'fail-on': { type: 'string', default: 'error' },
        json: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
      allowPositionals: false,
    }).values;
  } catch (error) {
    console.error(`screen-rules: ${error.message}`);
    process.exit(2);
  }
  if (parsed.help || !parsed.base) {
    console.log('usage: node qa/screen-rules.mjs --base <origin> [--routes /,/page/] [--width 390] [--json]');
    console.log('checks: ' + DEFAULT_CHECKS.join(', '));
    process.exit(parsed.help ? 0 : 2);
  }
  const checks = parsed.check?.length ? parsed.check : DEFAULT_CHECKS;
  const unknown = checks.filter((c) => !CHECKS[c]);
  if (unknown.length) {
    console.error(`screen-rules: unknown check(s): ${unknown.join(', ')}`);
    process.exit(2);
  }
  let result;
  try {
    result = await audit({
      base: parsed.base,
      routes: parsed.routes ? parsed.routes.split(',').map((r) => r.trim()).filter(Boolean) : ['/'],
      widths: parsed.width?.length ? parsed.width.map(Number) : [390, 1440],
      checks,
      browser: parsed.browser,
      executable: parsed.executable,
      allow: parsed.allow || [],
      sameSite: parsed['same-site'] || [],
      shots: parsed.shots || '/tmp/screen-rules-shots',
      log: parsed.json ? () => {} : (line) => console.log(line),
    });
  } catch (error) {
    console.error(`screen-rules: ${error.message}`);
    process.exit(2);
  }
  if (parsed.json) console.log(JSON.stringify(result, null, 2));
  else printHuman(result, checks);
  const level = parsed['fail-on'];
  const failed = result.findings.some((f) => (level === 'never' ? false : level === 'advisory' ? true : f.severity === 'error'));
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
