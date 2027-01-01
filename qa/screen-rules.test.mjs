import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { audit, CHECKS } from './screen-rules.mjs';

// Two pages served by the test: one with every fault the checks exist for, and
// the same page with all of them fixed. The checks must find all of them on the
// first and none on the second.
const FAULTS = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: faults</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  header { padding: .5rem 0 1rem; }
  .card { border: 1px solid #ccc; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
  #empty { min-height: 90px; }
  .button { display: inline-block; padding: .5rem 1rem; border: 1px solid #333; border-radius: 6px; text-decoration: none; color: inherit; }
  .menu { position: absolute; background: #fff; border: 1px solid #999; padding: .5rem; }
  a.focusable { display: inline-block; padding: .25rem; text-decoration: underline; }
  button:focus, a:focus { outline: 2px solid red; }
</style>
</head>
<body>
<header>
  <span>Friends of Ashley</span>
  <p>Sunday 27 December 2026</p>
</header>
<main>
  <h1>Coming up</h1>
  <p>21 to 27 December</p>

  <div class="filters">
    <button type="button" aria-expanded="false" id="filter">All events</button>
  </div>

  <div class="row">
    <button type="button" id="close">Close</button>
    <button type="button" id="filters-label">Filters</button>
    <button type="button" id="wide" aria-haspopup="menu">Actions</button>
  </div>

  <p>Last checked 12:00</p>

  <h2>Week highlights</h2>
  <p>Christmas Holidays starts on Monday and runs all week for every class.</p>
  <h2>Week highlights</h2>
  <p>Christmas Holidays starts on Monday and runs all week for every class.</p>

  <div class="card" id="empty"></div>

  <div class="card project">
    <h2>Sam's site</h2>
    <div class="phone"><img src="data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3Crect%20x%3D%2740%27%20y%3D%27120%27%20width%3D%27310%27%20height%3D%2740%27%20fill%3D%27%23f6efdd%27%2F%3E%3Crect%20x%3D%2740%27%20y%3D%27200%27%20width%3D%27240%27%20height%3D%2720%27%20fill%3D%27%23f6efdd%27%2F%3E%3C%2Fsvg%3E" alt="Sam's site on a phone" width="120" height="120"></div>
  </div>

  <p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="WhatsApp" width="16" height="16"> WhatsApp</p>

  <div><a class="focusable" href="https://example.com/other">Other site</a></div>
  <p><a href="/about">About the group</a></p>
  <p><a class="button" href="/open">Open event</a></p>

  <p>This is demo data for the review.</p>

  <section class="quiz">
    <h2>Quiz</h2>
    <p>Question one: which city is the capital of France?</p>
    <button type="button" id="reveal">Reveal all five</button>
    <div style="height:900px"></div>
  </section>
</main>
<footer>
  <p>Last updated: time unavailable</p>
</footer>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    const answers = document.createElement('div');
    answers.innerHTML = '<p>Answer one: Paris.</p><p>Answer two: Lisbon.</p><p>Answer three: Rome.</p><p>Answer four: Cairo.</p><p>Answer five: Oslo.</p>';
    document.querySelector('main').appendChild(answers);
  });

  document.getElementById('filter').addEventListener('click', (event) => {
    const menu = document.createElement('div');
    menu.textContent = 'All events, Grotto, Christmas Fayre';
    menu.style.cssText = 'border:1px solid #999;padding:.5rem;margin:.5rem 0';
    document.querySelector('main').insertBefore(menu, document.querySelector('.filters'));
    event.currentTarget.setAttribute('aria-expanded', 'true');
  });
  document.getElementById('wide').addEventListener('click', (event) => {
    const panel = document.createElement('div');
    panel.setAttribute('role', 'menu');
    panel.textContent = 'Wide actions';
    panel.style.cssText = 'width:1200px;height:40px;background:#fff;border:1px solid #999';
    document.body.appendChild(panel);
    event.currentTarget.setAttribute('aria-expanded', 'true');
  });
</script>
</body>
</html>
`;

const CLEAN = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: clean</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  header { padding: .5rem 0 1rem; }
  .card { border: 1px solid #ccc; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
  .button { display: inline-block; padding: .5rem 1rem; border: 1px solid #333; border-radius: 6px; text-decoration: none; color: inherit; }
  .menu { position: absolute; background: #fff; border: 1px solid #999; padding: .5rem; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<header>
  <span>Friends of Ashley</span>
  <p>Sunday 27th December 2026</p>
</header>
<main>
  <h1>Coming up</h1>

  <div class="toolbar">
    <button type="button" aria-expanded="false" id="filter">All events</button>
    <button type="button" id="search">Search</button>
    <button type="button" id="apps">Apps</button>
  </div>

  <div class="card quiz">
    <h2>Quiz</h2>
    <p>Question one: which city is the capital of France?</p>
    <button type="button" id="reveal">Reveal all five</button>
    <div id="answers"></div>
  </div>

  <div class="card">
    <h2>Christmas Fayre</h2>
    <p>Saturday 10th January, 10am to 2pm in the school hall.</p>
    <p><a class="button" href="/open">Open</a></p>
  </div>

  <div class="card">
    <h2>Quiz Night</h2>
    <p>Friday 23rd January, 7pm at the Beaver's Lodge.</p>
    <p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="WhatsApp" width="16" height="16"></p>
    <p><a href="https://example.com/other" target="_blank" rel="noopener">Other site</a></p>
  </div>

  <div class="card project">
    <h2>Sam's site</h2>
    <div class="phone"><img src="data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3Crect%20x%3D%2740%27%20y%3D%27120%27%20width%3D%27310%27%20height%3D%2740%27%20fill%3D%27%23f6efdd%27%2F%3E%3Crect%20x%3D%2740%27%20y%3D%27200%27%20width%3D%27240%27%20height%3D%2720%27%20fill%3D%27%23f6efdd%27%2F%3E%3C%2Fsvg%3E" alt="Sam's site on a phone" width="120" height="260"></div>
  </div>

  <p><a href="/about">About the group</a></p>
</main>
<footer>
  <button type="button" aria-label="Close photo" id="close">×</button>
  <p>Last updated 27th December, 12:00</p>
</footer>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    document.getElementById('answers').innerHTML = '<p>Answer one: Paris.</p><p>Answer two: Lisbon.</p><p>Answer three: Rome.</p><p>Answer four: Cairo.</p><p>Answer five: Oslo.</p>';
  });

  document.getElementById('filter').addEventListener('click', (event) => {
    const menu = document.createElement('div');
    menu.className = 'menu';
    menu.textContent = 'All events, Grotto, Christmas Fayre';
    document.body.appendChild(menu);
    event.currentTarget.setAttribute('aria-expanded', 'true');
  });
</script>
</body>
</html>
`;

// Phone width uses a 25% minimum and desktop 15%, so each needs a fixture that
// sits exactly on its boundary and one just under it. The card is a fixed width
// and the image keeps its own aspect, so the share is exact.
const PHONE_THRESHOLDS = `<!doctype html>
<html lang='en-GB'>
<head>
<meta charset='utf-8'>
<meta name='viewport' content='width=device-width, initial-scale=1'>
<title>Screen rules fixture: phone inset thresholds</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  .card { box-sizing: border-box; width: 200px; border: 1px solid #ccc; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
</style>
</head>
<body>
<main>
  <h1>Thresholds</h1>
  <div class='card project'>
    <h2>At the minimum</h2>
    <div class='phone'><img id='phone-at' src='data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E' alt='At the minimum' style='width:50px;height:auto' width='50'></div>
  </div>
  <div class='card project'>
    <h2>Under the minimum</h2>
    <div class='phone'><img id='phone-under' src='data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E' alt='Under the minimum' style='width:49px;height:auto' width='49'></div>
  </div>
</main>
</body>
</html>
`;
const DESKTOP_THRESHOLDS = `<!doctype html>
<html lang='en-GB'>
<head>
<meta charset='utf-8'>
<meta name='viewport' content='width=device-width, initial-scale=1'>
<title>Screen rules fixture: phone inset thresholds</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  .card { box-sizing: border-box; width: 800px; border: 1px solid #ccc; border-radius: 8px; padding: 1rem; margin: 1rem 0; }
</style>
</head>
<body>
<main>
  <h1>Thresholds</h1>
  <div class='card project'>
    <h2>At the minimum</h2>
    <div class='phone'><img id='desk-at' src='data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E' alt='At the minimum' style='width:120px;height:auto' width='120'></div>
  </div>
  <div class='card project'>
    <h2>Under the minimum</h2>
    <div class='phone'><img id='desk-under' src='data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E' alt='Under the minimum' style='width:119px;height:auto' width='119'></div>
  </div>
</main>
</body>
</html>
`;

const PHONE_FRAMED = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: a framed phone</title>
<style>
  body { margin: 0; font-family: system-ui, sans-serif; }
  main { width: 320px; }
  .card { width: 320px; }
  .card .phone img { display: block; border: 2px solid #22312a; border-radius: 8px; }
  #framed-true { height: 200px; width: auto; }
  #framed-stretched { width: 80px; height: 200px; }
</style></head>
<body><main>
  <section class="card"><div class="phone"><img id="framed-true" src="data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E" alt="A framed phone in its own proportions" width="390" height="844"></div></section>
  <section class="card"><div class="phone"><img id="framed-stretched" src="data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%20width%3D%27390%27%20height%3D%27844%27%3E%3Crect%20width%3D%27390%27%20height%3D%27844%27%20fill%3D%27%230b3920%27%2F%3E%3C%2Fsvg%3E" alt="A framed phone squashed inside its frame" width="390" height="844"></div></section>
</main></body></html>`;

const TEST_WORDING = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: the word test</title>
<style>body { margin: 0; font-family: system-ui, sans-serif; } main { width: 640px; }</style></head>
<body><main>
  <h1>Donations</h1>
  <p id="verb">We collect furniture and electricals that the town no longer needs, test them and refurbish them where needed, then pass them on.</p>
  <p id="label">Test mode is on for this page.</p>
  <p id="bare">This is a test.</p>
</main></body></html>`;

// A visible control with a fixed overlay over it: it can never be clicked, so
// its open state can never be captured or reviewed.
const BLOCKED_OPENER = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: blocked opener</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  #cover { position: fixed; inset: 0; z-index: 99; background: rgba(0, 0, 0, .02); }
</style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <button type="button" aria-expanded="false" id="blocked">All events</button>
</main>
<div id="cover"></div>
</body>
</html>
`;


// A shift that lands late: the click only schedules it, so a fixed sample after
// the click would read the old position and pass a page that does move.
const DELAYED_SHIFT = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: delayed shift</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  #extra { display: none; }
</style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <button type="button" aria-expanded="false" id="filter">All events</button>
  <p id="first">21 to 27 December</p>
  <p>The rest of the list.</p>
</main>
<script>
  document.getElementById('filter').addEventListener('click', (event) => {
    const button = event.currentTarget;
    button.setAttribute('aria-expanded', 'true');
    setTimeout(() => {
      const extra = document.createElement('p');
      extra.id = 'extra';
      extra.textContent = 'Filter options';
      extra.style.display = 'block';
      extra.style.height = '120px';
      document.querySelector('main').insertBefore(extra, document.getElementById('first'));
    }, 400);
  });
</script>
</body>
</html>
`;

// A native disclosure: no aria-expanded, so it is only reachable as a summary.
const NATIVE_DETAILS = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: native details</title>
<style>body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }</style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <details>
    <summary>More about this event</summary>
    <p>The details that only appear once the row is open.</p>
  </details>
</main>
</body>
</html>
`;

// A menu that ignores Escape: it stays open, so the page is measured through it.
const STUCK_MENU = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: stuck menu</title>
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  #menu { position: absolute; background: #fff; border: 1px solid #999; padding: .5rem; }
  #menu[hidden] { display: none; }
</style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <button type="button" aria-haspopup="menu" aria-expanded="false" id="open">Actions</button>
  <div id="menu" role="menu" hidden><button type="button">Edit</button></div>
</main>
<script>
  const menu = document.getElementById('menu');
  document.getElementById('open').addEventListener('click', (event) => {
    menu.hidden = false;
    event.currentTarget.setAttribute('aria-expanded', 'true');
  });
</script>
</body>
</html>
`;

// A link to the site's own canonical origin, which --same-site declares internal.
const SAME_SITE_LINK = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: same site link</title>
<style>body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }</style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <p><a href="https://example.org/events/">All events</a></p>
</main>
</body>
</html>
`;


// Two clubs sharing a term and a name: the values repeat across records, which
// is data, not a fact stated twice.
const RECORD_LIST = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: record list</title>
<style>body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }</style>
</head>
<body>
<main>
  <h1>Clubs</h1>
  <ul>
    <li class="club-card"><h3>Tag Rugby</h3><dl><div><dt>Dates</dt><dd>11th January to 15th March</dd></div></dl></li>
    <li class="club-card"><h3>Tag Rugby</h3><dl><div><dt>Dates</dt><dd>11th January to 15th March</dd></div></dl></li>
  </ul>
</main>
</body>
</html>
`;

// One record that states the same term twice: that is a repeated fact.
const RECORD_DUPLICATE = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: record duplicate</title>
<style>body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }</style>
</head>
<body>
<main>
  <h1>Clubs</h1>
  <ul>
    <li class="club-card"><h3>Tag Rugby</h3><p>11th January to 15th March</p><dl><div><dt>Dates</dt><dd>11th January to 15th March</dd></div></dl></li>
  </ul>
</main>
</body>
</html>
`;


// A day toggle that starts expanded: its open state is the page as served, so
// clicking it collapses the list and there is nothing new to capture.
const EXPANDED_ON_LOAD = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: expanded on load</title>
<style>body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }</style>
</head>
<body>
<main>
  <h1>Clubs</h1>
  <button type="button" aria-expanded="true" aria-controls="monday" id="toggle">Monday 2 clubs</button>
  <ul id="monday"><li>Tag Rugby</li><li>Netball</li></ul>
</main>
<script>
  const toggle = document.getElementById('toggle');
  const list = document.getElementById('monday');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', open ? 'false' : 'true');
    list.hidden = open;
  });
</script>
</body>
</html>
`;


// An open dialog that Escape does not close, present on load rather than opened
// by a click.
const AS_LOADED_STUCK_DIALOG = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: as-loaded stuck dialog</title>
<style>body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
dialog { width: 300px; height: 200px; padding: 1rem; }</style>
</head>
<body>
<main>
  <h1>Clubs</h1>
  <button type="button" aria-expanded="true" aria-controls="panel">Monday 2 clubs</button>
  <dialog open id="panel"><p>Monday clubs</p></dialog>
</main>
</body>
</html>
`;

// An open dialog on load that runs past the bottom of the viewport.
const AS_LOADED_CLIPPED_DIALOG = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: as-loaded clipped dialog</title>
<style>body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
dialog { position: fixed; top: 0; left: 0; width: 320px; height: 200vh; padding: 1rem; margin: 0; }</style>
</head>
<body>
<main>
  <h1>Clubs</h1>
  <button type="button" aria-expanded="true" aria-controls="panel">Monday 2 clubs</button>
  <dialog open id="panel"><p>Monday clubs</p></dialog>
</main>
</body>
</html>
`;

const VANISHING = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><title>Screen rules fixture: vanishing</title>
<style> body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; } </style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <button type="button" aria-expanded="false" id="filter">All events</button>
  <section id="list"><p>First event</p><p>Second event</p></section>
  <script>
    document.getElementById('filter').addEventListener('click', (event) => {
      event.currentTarget.setAttribute('aria-expanded', 'true');
      document.getElementById('list').remove();
    });
  </script>
</main>
</body>
</html>
`;

const RESTLESS = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><title>Screen rules fixture: restless</title>
<style> body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; } </style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <button type="button" aria-expanded="false" id="filter">All events</button>
  <div id="grow" style="height: 10px"></div>
  <p>First event</p>
  <script>
    let height = 10;
    setInterval(() => {
      height += 1;
      document.getElementById('grow').style.height = height + 'px';
    }, 40);
  </script>
</main>
</body>
</html>
`;

const DRIFTING = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><title>Screen rules fixture: drifting</title>
<style> body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; } </style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <button type="button" aria-expanded="false" id="filter">All events</button>
  <div id="move" style="margin-top: 0">First event</div>
  <script>
    document.getElementById('filter').addEventListener('click', (event) => {
      event.currentTarget.setAttribute('aria-expanded', 'true');
      let margin = 0;
      const id = setInterval(() => {
        margin += 3;
        document.getElementById('move').style.marginTop = margin + 'px';
        if (margin > 90) clearInterval(id);
      }, 80);
    });
  </script>
</main>
</body>
</html>
`;

const FAQ_SHIFT = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><title>FAQ disclosure fixture</title></head>
<body>
<main>
  <h1>Questions</h1>
  <button class="faq-q" type="button" aria-expanded="false" id="faq-1">How much will it cost?</button>
  <div class="faq-a" id="faq-a-1" hidden><p>The answer is shown below.</p></div>
  <p id="following-content">Next section</p>
  <script>
    const button = document.getElementById('faq-1');
    button.addEventListener('click', () => {
      button.setAttribute('aria-expanded', 'true');
      document.getElementById('faq-a-1').hidden = false;
    });
  </script>
</main>
</body>
</html>
`;


// A menu opener that says nothing about itself: aria-expanded and aria-controls
// pointing at a role=menu, but no aria-haspopup and no filter wording.
const CONTROLS_MENU_SHIFT = `<!doctype html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: controls menu shift</title>
<style>body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
#menu { margin-top: 0; }</style>
</head>
<body>
<main>
  <h1>Coming up</h1>
  <button type="button" aria-expanded="false" aria-controls="menu" id="more">More actions</button>
  <div id="menu" role="menu" hidden><button type="button">Edit</button></div>
  <p id="following">First event</p>
  <script>
    const more = document.getElementById('more');
    more.addEventListener('click', () => {
      more.setAttribute('aria-expanded', 'true');
      const menu = document.getElementById('menu');
      menu.hidden = false;
      menu.style.marginTop = '21px';
    });
  </script>
</main>
</body>
</html>
`;

const REVEAL_PAIR = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: two reveal controls</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <h1>Two rounds</h1>

  <section>
    <h2>Round one</h2>
    <p>Question one: which city is the capital of France?</p>
    <button type="button" id="first">Reveal all five</button>
    <div id="first-answers"></div>
  </section>

  <section>
    <h2>Round two</h2>
    <p>Question two: which city is the capital of Portugal?</p>
    <button type="button" id="second">Reveal all five</button>
    <div style="height:900px"></div>
  </section>

  <p>Last updated 27th December, 12:00</p>
</main>
<script>
  document.getElementById('first').addEventListener('click', () => {
    document.getElementById('first-answers').innerHTML = '<p>Answer one: Paris.</p><p>Answer two: Lisbon.</p><p>Answer three: Rome.</p><p>Answer four: Cairo.</p><p>Answer five: Oslo.</p>';
  });
  document.getElementById('second').addEventListener('click', () => {
    const answers = document.createElement('div');
    answers.innerHTML = '<p>Answer one: Lisbon.</p><p>Answer two: Porto.</p><p>Answer three: Braga.</p>';
    document.querySelector('main').appendChild(answers);
  });
</script>
</body>
</html>
`;

const REVEAL_BLOCKED = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: a reveal control that cannot be clicked</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  #cover { position: fixed; inset: 0; background: rgba(0,0,0,.01); z-index: 9; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<div id="cover"></div>
<main>
  <h1>Blocked reveal</h1>
  <p>Question one: which city is the capital of France?</p>
  <button type="button" id="reveal">Reveal all five</button>
  <div id="answers"></div>
  <p>Last updated 27th December, 12:00</p>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    document.getElementById('answers').innerHTML = '<p>Answer one: Paris.</p>';
  });
</script>
</body>
</html>
`;

const REVEAL_ANCHORED = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: a reveal where the control stays put</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 0; }
  a { text-decoration: none; }
  h1 { padding: 0 1rem; }
  .bar { position: sticky; top: 0; background: #fff; padding: .5rem 1rem; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <div class="bar"><button type="button" id="reveal">Reveal all five</button></div>
  <h1>Anchored reveal</h1>
  <section id="answers"></section>
  <div style="height:2000px"></div>
  <p>Last updated 27th December, 12:00</p>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    // The page moves, the control does not: it is sticky, so the reader keeps
    // the control exactly where it was. The documented exception.
    window.scrollBy(0, 400);
    document.getElementById('answers').innerHTML = '<p>Answer one: Paris.</p><p>Answer two: Lisbon.</p>';
  });
</script>
</body>
</html>
`;

const REVEAL_ANCHORED_BELOW = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: an excused scroll that still hides the answers</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 0; }
  a { text-decoration: none; }
  h1 { padding: 0 1rem; }
  .bar { position: sticky; top: 0; background: #fff; padding: .5rem 1rem; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <div class="bar"><button type="button" id="reveal">Reveal all five</button></div>
  <h1>Anchored reveal, hidden answers</h1>
  <div style="height:2000px"></div>
  <section id="answers"></section>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    // The control does not move, so the scroll is excused; the answers still land
    // far below the fold, and that is a finding of its own.
    window.scrollBy(0, 400);
    document.getElementById('answers').innerHTML = '<p>Answer one: Paris.</p><p>Answer two: Lisbon.</p>';
  });
</script>
</body>
</html>
`;

const REVEAL_HIDDEN = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: answers that stay hidden</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <h1>Hidden answers</h1>
  <p>Question one: which city is the capital of France?</p>
  <button type="button" id="reveal">Reveal all five</button>
  <div id="answers"></div>
  <p>Last updated 27th December, 12:00</p>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    // The answers exist and have a box, but the reader cannot see them.
    document.getElementById('answers').innerHTML = '<p style="visibility:hidden">Answer one: Paris.</p><p style="opacity:0">Answer two: Lisbon.</p>';
  });
</script>
</body>
</html>
`;

const REVEAL_EXPAND = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: expand everything</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <h1>Expand everything</h1>
  <p>Question one: which city is the capital of France?</p>
  <button type="button" id="reveal">Expand everything</button>
  <div style="height:900px"></div>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    const answers = document.createElement('div');
    answers.innerHTML = '<p>Answer one: Paris.</p><p>Answer two: Lisbon.</p>';
    document.querySelector('main').appendChild(answers);
  });
</script>
</body>
</html>
`;

const REVEAL_EXPANDED = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: a global reveal that expands each section</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <h1>Two rounds</h1>
  <button type="button" id="all">Reveal all five</button>
  <section id="a">
    <p>Question one: which city is the capital of France?</p>
    <button type="button" class="round" aria-expanded="false">Reveal all five</button>
    <div id="a-answers"></div>
  </section>
  <section id="b">
    <p>Question two: which city is the capital of Portugal?</p>
    <button type="button" class="round" aria-expanded="false">Reveal all five</button>
    <div id="b-answers"></div>
  </section>
  <p>Last updated 27th December, 12:00</p>
</main>
<script>
  document.getElementById('all').addEventListener('click', () => {
    for (const id of ['a', 'b']) {
      document.getElementById(id + '-answers').innerHTML = '<p>Answer one: Paris.</p>';
      document.querySelector('#' + id + ' .round').setAttribute('aria-expanded', 'true');
    }
  });
  for (const btn of document.querySelectorAll('.round')) {
    btn.addEventListener('click', () => {
      // Once the global reveal has filled this section, its own control flips the
      // arrow and shows nothing new, which is exactly the false finding to avoid.
      const open = btn.getAttribute('aria-expanded') === 'true';
      btn.setAttribute('aria-expanded', String(!open));
      const box = document.getElementById(btn.closest('section').id + '-answers');
      if (!open) box.innerHTML = '<p>Answer one: Paris.</p>';
    });
  }
</script>
</body>
</html>
`;

const REVEAL_DETAILS = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: answers inside a closed details element</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <h1>Closed answers</h1>
  <p>Question one: which city is the capital of France?</p>
  <button type="button" id="reveal">Reveal all five</button>
  <details><summary>Answers</summary><div id="answers"></div></details>
  <p>Last updated 27th December, 12:00</p>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    // The answers are in the page with a box and visible styles, but they sit in a
    // closed details element, so the reader sees nothing.
    document.getElementById('answers').innerHTML = '<p>Answer one: Paris.</p><p>Answer two: Lisbon.</p>';
  });
</script>
</body>
</html>
`;

const REVEAL_DIV_SPAN = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: answers in a div and a span</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <h1>Div and span answers</h1>
  <div class="q">Question one: which city is the capital of France?</div>
  <button type="button" id="reveal">Reveal all five</button>
  <div id="answers"></div>
  <div>Last updated 27th December, 12:00</div>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    document.getElementById('answers').innerHTML = '<div>Answer one: Paris.</div><span>Answer two: Lisbon.</span>';
  });
</script>
</body>
</html>
`;

const REVEAL_DIV_SPAN_BELOW = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: div answers below the fold</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <h1>Div answers, below the fold</h1>
  <div>Question one: which city is the capital of France?</div>
  <button type="button" id="reveal">Reveal all five</button>
  <div style="height:900px"></div>
  <div id="answers"></div>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    document.getElementById('answers').innerHTML = '<div>Answer one: Paris.</div><span>Answer two: Lisbon.</span>';
  });
</script>
</body>
</html>
`;

const REVEAL_MIXED = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Screen rules fixture: visible answer text with a hidden child</title>
<link rel="icon" href="data:image/gif;base64,R0lGODlhAQABAAAAACw=">
<style>
  body { font: 16px/1.5 system-ui, sans-serif; margin: 0; padding: 1rem; }
  a { text-decoration: none; }
  button:focus-visible, a:focus-visible { outline: 2px solid blue; }
</style>
</head>
<body>
<main>
  <h1>Mixed answers</h1>
  <div>Question one: which city is the capital of France?</div>
  <button type="button" id="reveal">Reveal all five</button>
  <div id="answers"></div>
  <div>Last updated 27th December, 12:00</div>
</main>
<script>
  document.getElementById('reveal').addEventListener('click', () => {
    // The answer is visible text in the div itself; the span beside it is hidden
    // and must not suppress the text the reader can see.
    document.getElementById('answers').innerHTML = '<div>Answer one: Paris.<span hidden>hint</span></div>';
  });
</script>
</body>
</html>
`;

const pages = { '/controls-menu-shift': CONTROLS_MENU_SHIFT, '/vanishing': VANISHING, '/restless': RESTLESS, '/drifting': DRIFTING, '/faq-shift': FAQ_SHIFT, '/as-loaded-stuck-dialog': AS_LOADED_STUCK_DIALOG, '/as-loaded-clipped-dialog': AS_LOADED_CLIPPED_DIALOG, '/expanded-on-load': EXPANDED_ON_LOAD, '/record-list': RECORD_LIST, '/record-duplicate': RECORD_DUPLICATE, '/blocked-opener': BLOCKED_OPENER, '/delayed-shift': DELAYED_SHIFT, '/native-details': NATIVE_DETAILS, '/stuck-menu': STUCK_MENU, '/same-site-link': SAME_SITE_LINK, '/test-wording': TEST_WORDING, '/phone-framed': PHONE_FRAMED, '/faults': FAULTS, '/clean': CLEAN, '/reveal-pair': REVEAL_PAIR, '/reveal-blocked': REVEAL_BLOCKED, '/reveal-anchored': REVEAL_ANCHORED, '/reveal-anchored-below': REVEAL_ANCHORED_BELOW, '/reveal-hidden': REVEAL_HIDDEN, '/reveal-expand': REVEAL_EXPAND, '/reveal-expanded': REVEAL_EXPANDED, '/reveal-details': REVEAL_DETAILS, '/reveal-div-span': REVEAL_DIV_SPAN, '/reveal-div-span-below': REVEAL_DIV_SPAN_BELOW, '/reveal-mixed': REVEAL_MIXED, '/phone-thresholds': PHONE_THRESHOLDS, '/desktop-thresholds': DESKTOP_THRESHOLDS };
let server;
let base;

test.before(async () => {
  server = http.createServer((req, res) => {
    const body = pages[req.url];
    if (!body) { res.statusCode = 404; res.end('not found'); return; }
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(body);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const options = (route) => ({
  base,
  routes: [route],
  widths: [390],
  browser: process.env.SCREEN_RULES_BROWSER || 'chromium',
  executable: process.env.SCREEN_RULES_BROWSER_PATH || undefined,
});

test('the faulty page trips every check', async () => {
  const { findings } = await audit(options('/faults'));
  const hit = new Set(findings.map((f) => f.check));
  const missing = Object.keys(CHECKS).filter((name) => !hit.has(name));
  assert.deepEqual(missing, [], `checks that did not fire: ${missing.join(', ')}`);
});

test('revealing everything below the fold is a finding, with the distance', async () => {
  const { findings } = await audit(options('/faults'));
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 1, `expected one reveal-all finding, got ${hit.length}`);
  assert.match(hit[0].message, /below the fold|scrolled the page/);
  assert.equal(hit[0].rule, 23);
});

test('every reveal control on a route is checked, not just the first', async () => {
  const { findings } = await audit(options('/reveal-pair'));
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 1, `expected the second control to be the finding, got ${hit.length}`);
  assert.match(hit[0].message, /below the fold/);
  assert.match(String(hit[0].elements?.[0] || ''), /second|section/i);
});

test('a reveal control that cannot be clicked is a finding, not a silent skip', async () => {
  const { findings } = await audit({ ...options('/reveal-blocked'), checks: ['reveal-all-in-view'] });
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 1, `expected a click finding, got ${hit.length}`);
  assert.match(hit[0].message, /could not click the reveal control/);
});

test('a reveal that scrolls the page is a finding even when the control stays put', async () => {
  const { findings } = await audit({ ...options('/reveal-anchored'), checks: ['reveal-all-in-view'] });
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 1, `expected the scroll finding, got ${hit.length}`);
  assert.match(hit[0].message, /scrolled the page \d+px/);
});

test('a reveal is judged on the scroll and on where its content landed', async () => {
  const { findings } = await audit({ ...options('/reveal-anchored-below'), checks: ['reveal-all-in-view'] });
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 2, `expected both findings, got ${hit.length}`);
  assert.match(hit.map((f) => f.message).join(' | '), /scrolled the page \d+px/);
  assert.match(hit.map((f) => f.message).join(' | '), /below the fold/);
});

test('a reveal that leaves every answer hidden is a finding, not a pass', async () => {
  const { findings } = await audit({ ...options('/reveal-hidden'), checks: ['reveal-all-in-view'] });
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 1, `expected the nothing-visible finding, got ${hit.length}`);
  assert.match(hit[0].message, /showed nothing visible/);
});

test('expand everything and open all are reveal controls too', async () => {
  const { findings } = await audit({ ...options('/reveal-expand'), checks: ['reveal-all-in-view'] });
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 1, `expected the expand-all control to be measured, got ${hit.length}`);
  assert.match(hit[0].message, /below the fold/);
});

test('a per-section control already expanded by a global reveal is not clicked again', async () => {
  const { findings } = await audit({ ...options('/reveal-expanded'), checks: ['reveal-all-in-view'] });
  assert.deepEqual(findings.map((f) => `${f.check}: ${f.message}`), []);
});

test('answers inside a closed details element have not been revealed', async () => {
  const { findings } = await audit({ ...options('/reveal-details'), checks: ['reveal-all-in-view'] });
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 1, `expected the nothing-visible finding, got ${hit.length}`);
  assert.match(hit[0].message, /showed nothing visible/);
});

test('a reveal that shows its answers in a div and a span counts as revealed', async () => {
  const { findings } = await audit({ ...options('/reveal-div-span'), checks: ['reveal-all-in-view'] });
  assert.deepEqual(findings.map((f) => `${f.check}: ${f.message}`), []);
});

test('div and span answers are located for the below-fold judgement too', async () => {
  const { findings } = await audit({ ...options('/reveal-div-span-below'), checks: ['reveal-all-in-view'] });
  const hit = findings.filter((f) => f.check === 'reveal-all-in-view');
  assert.equal(hit.length, 1, `expected the below-fold finding, got ${hit.length}`);
  assert.match(hit[0].message, /below the fold/);
});

test('visible answer text is not suppressed by a hidden child beside it', async () => {
  const { findings } = await audit({ ...options('/reveal-mixed'), checks: ['reveal-all-in-view'] });
  assert.deepEqual(findings.map((f) => `${f.check}: ${f.message}`), []);
});

test('the clean page has no findings', async () => {
  const { findings } = await audit(options('/clean'));
  assert.deepEqual(findings.map((f) => `${f.check}: ${f.message}`), []);
});

test('every open state is captured for review at each width', async () => {
  const shots = '/tmp/screen-rules-test-shots';
  const { findings, captures } = await audit({ ...options('/clean'), shots });
  assert.deepEqual(findings.map((f) => `${f.check}: ${f.message}`), []);
  assert.ok(captures.length >= 1, 'no open-state capture was made');
  for (const capture of captures) {
    assert.ok(existsSync(capture.path), `capture missing: ${capture.path}`);
    assert.match(capture.path, /-\d+\.png$/);
  }
});

test('the verb "test" is prose, while placeholder test wording is still a finding', async () => {
  const { findings } = await audit({ ...options('/test-wording'), widths: [390], checks: ['demo-wording'] });
  const flagged = findings.map((f) => f.elements.join(' '));
  assert.ok(!flagged.some((f) => /verb/.test(f)), 'an ordinary verb must not be flagged');
  assert.ok(flagged.some((f) => /label/.test(f)), '"test mode" must be flagged');
  assert.ok(flagged.some((f) => /bare/.test(f)), 'a bare "test" must be flagged');
});

test('a phone framed by a border is judged on the screen inside it', async () => {
  const { findings } = await audit({ ...options('/phone-framed'), widths: [390], checks: ['phone-inset'] });
  const flagged = findings.map((f) => f.elements.join(' '));
  assert.ok(flagged.some((f) => /framed-stretched/.test(f)), 'a screen squashed inside its frame must be flagged');
  assert.ok(!flagged.some((f) => /framed-true/.test(f)), 'a frame border must not be read as distortion');
});

test('the phone minimum is 25% of the card, inclusive', async () => {
  const { findings } = await audit({ ...options('/phone-thresholds'), widths: [390], checks: ['phone-inset'] });
  const flagged = findings.map((f) => f.elements.join(' '));
  assert.equal(findings.length, 1, `expected one finding, got: ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(flagged[0], /phone-under/, 'the phone just under 25% must be the one flagged');
  assert.doesNotMatch(flagged[0], /phone-at/, 'a phone exactly at 25% must pass');
});

test('the desktop minimum is 15% of the card, inclusive', async () => {
  const { findings } = await audit({ ...options('/desktop-thresholds'), widths: [1440], checks: ['phone-inset'] });
  const flagged = findings.map((f) => f.elements.join(' '));
  assert.equal(findings.length, 1, `expected one finding, got: ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(flagged[0], /desk-under/, 'the phone just under 15% must be the one flagged');
  assert.doesNotMatch(flagged[0], /desk-at/, 'a phone exactly at 15% must pass');
});

// A visible control that cannot be clicked leaves its open state unreviewed.
// The rule must fail on it: skipping it would let a release pass unopened.
test('an opener that cannot be clicked is a finding, not a silent skip', async () => {
  const { findings } = await audit({ ...options('/blocked-opener'), checks: ['interactive-state'] });
  assert.equal(findings.length, 1, `expected one finding, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(findings[0].message, /could not click "All events"/);
  assert.equal(findings[0].check, 'interactive-state');
  assert.equal(findings[0].severity, 'error');
});

// The first control on the page cannot be clicked, so its pointer focus state is
// never measured. The rule must fail on it rather than pass it unmeasured.
test('a control that cannot be clicked is a finding in the focus check too', async () => {
  const { findings } = await audit({ ...options('/blocked-opener'), checks: ['focus-pointer'] });
  assert.equal(findings.length, 1, `expected one finding, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(findings[0].message, /could not click "All events"/);
  assert.equal(findings[0].check, 'focus-pointer');
  assert.equal(findings[0].severity, 'error');
});

test('a shift that lands after the click is still a shift', async () => {
  const { findings } = await audit({ ...options('/delayed-shift'), checks: ['filter-shift'] });
  const moved = findings.filter((f) => f.check === 'filter-shift');
  assert.equal(moved.length, 1, `expected one filter-shift finding, got ${JSON.stringify(moved)}`);
  assert.match(moved[0].message, /moved the content/);
});

test('a native details/summary is opened and captured like any other opener', async () => {
  const { findings, captures } = await audit({ ...options('/native-details'), checks: ['interactive-state'] });
  const captured = captures.filter((c) => /More about this event/.test(c.opener || ''));
  assert.equal(captured.length, 1, `expected the summary to be captured, got ${JSON.stringify(captures)}`);
  const unreviewed = findings.filter((f) => /produced nothing visible/.test(f.message));
  assert.deepEqual(unreviewed.map((f) => f.message), []);
});

test('a menu that Escape does not close is reported', async () => {
  const { findings } = await audit({ ...options('/stuck-menu'), checks: ['interactive-state'] });
  const stuck = findings.filter((f) => /did not close with Escape/.test(f.message));
  assert.equal(stuck.length, 1, `expected one Escape finding, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(stuck[0].message, /role=menu/);
});

test('--same-site keeps a link to the canonical origin out of the external check', async () => {
  const external = await audit({ ...options('/same-site-link'), checks: ['external-new-tab'] });
  assert.equal(external.findings.filter((f) => f.check === 'external-new-tab').length, 1, 'the link should be external without --same-site');
  const internal = await audit({ ...options('/same-site-link'), checks: ['external-new-tab'], sameSite: ['https://example.org'] });
  assert.deepEqual(internal.findings.filter((f) => f.check === 'external-new-tab').map((f) => f.message), [], 'a declared same site should not be external');
});

test('a value shared by two list records is data, not a repeated fact', async () => {
  const { findings } = await audit(options('/record-list'));
  const dup = findings.filter((f) => f.check === 'duplicate-fact');
  assert.deepEqual(dup.map((f) => f.message), [], 'two records sharing a term must not be a finding');
});

test('a fact stated twice inside one record is still a finding', async () => {
  const { findings } = await audit(options('/record-duplicate'));
  const dup = findings.filter((f) => f.check === 'duplicate-fact');
  assert.ok(dup.length > 0, 'a term stated twice in one record must still be flagged');
});

test('an opener already expanded on load is captured open, not collapsed and skipped', async () => {
  const { findings, captures } = await audit(options('/expanded-on-load'));
  const nothing = findings.filter((f) => /produced nothing visible/.test(f.message));
  assert.deepEqual(nothing.map((f) => f.message), [], 'an opener that starts expanded must not be reported as producing nothing');
  const shot = captures.find((c) => /Monday 2 clubs/.test(c.opener || ''));
  assert.ok(shot, 'the already-expanded opener must be captured for review');
  assert.notEqual(shot.state, 'none', 'the capture must show the open state, not the collapsed page');
});

test('an as-loaded open state is still checked for Escape dismissal', async () => {
  const { findings } = await audit(options('/as-loaded-stuck-dialog'));
  const stuck = findings.filter((f) => /did not close with Escape/.test(f.message));
  assert.ok(stuck.length > 0, 'an as-loaded dialog that Escape does not close must be reported');
});

test('an as-loaded dialog is checked for vertical clipping', async () => {
  const { findings } = await audit(options('/as-loaded-clipped-dialog'));
  const clipped = findings.filter((f) => /clipped by the viewport/.test(f.message));
  assert.ok(clipped.length > 0, 'an as-loaded dialog running past the viewport must be reported');
});

test('FAQ disclosures are not treated as filter or menu controls', async () => {
  const { findings } = await audit({ ...options('/faq-shift'), checks: ['filter-shift'] });
  assert.deepEqual(findings, []);
});

test('a click that removes the marked content is a failed measurement, not a pass', async () => {
  const { findings } = await audit({ ...options('/vanishing'), checks: ['filter-shift'] });
  assert.equal(findings.length, 1, `expected one finding, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(findings[0].message, /could not be measured/);
  assert.equal(findings[0].severity, 'error');
});

test('a page that never settles is a failed measurement, not a pass', async () => {
  const { findings } = await audit({ ...options('/restless'), checks: ['filter-shift'] });
  assert.equal(findings.length, 1, `expected one finding, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(findings[0].message, /still settling/);
  assert.equal(findings[0].severity, 'error');
});

test('content that keeps moving after the click is a finding', async () => {
  const { findings } = await audit({ ...options('/drifting'), checks: ['filter-shift'] });
  assert.equal(findings.length, 1, `expected one finding, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(findings[0].message, /still moving/);
  assert.equal(findings[0].severity, 'error');
});

test('a menu opener with aria-controls and no aria-haspopup is still measured', async () => {
  const { findings } = await audit({ ...options('/controls-menu-shift'), checks: ['filter-shift'] });
  assert.equal(findings.length, 1, `expected the 21px shift to be reported, got ${JSON.stringify(findings.map((f) => f.message))}`);
  assert.match(findings[0].message, /moved the content \d+px/);
});
