// Guide menu toggle and search filter.
(function () {
  var toggle = document.getElementById('nav-toggle');
  var sidebar = document.getElementById('sidebar');
  var search = document.getElementById('nav-search');

  var header = document.querySelector('.topbar');
  function syncHeader() {
    if (header) document.documentElement.style.setProperty('--guide-header-height', Math.ceil(header.getBoundingClientRect().height) + 'px');
  }
  syncHeader();
  if (header && window.ResizeObserver) new ResizeObserver(syncHeader).observe(header, { box: "border-box" });
  window.addEventListener('resize', syncHeader);

  if (toggle && sidebar) {
    function setMenu(open) {
      if (open) syncHeader();
      sidebar.classList.toggle('open', open);
      if (open) sidebar.scrollTop = 0;
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close the guide menu' : 'Open the guide menu');
      document.body.classList.toggle('nav-open', open);
    }
    toggle.addEventListener('click', function () {
      setMenu(!sidebar.classList.contains('open'));
    });
    sidebar.addEventListener('click', function (e) {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.defaultPrevented && sidebar.classList.contains('open')) {
        setMenu(false);
        toggle.focus();
      }
    });
    var mobile = window.matchMedia('(max-width: 860px)');
    if (mobile.addEventListener) mobile.addEventListener('change', function () {
      if (!mobile.matches) setMenu(false);
    });
  }

  // Screenshot view toggles: each figure can show its phone or desktop capture.
  var shotMq = window.matchMedia('(max-width: 860px)');
  document.querySelectorAll('.guide-shot').forEach(function (fig) {
    var setView = function (view) {
      fig.setAttribute('data-view', view);
      fig.querySelectorAll('[data-shot-view]').forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-shot-view') === view ? 'true' : 'false');
      });
    };
    setView(shotMq.matches ? 'mobile' : 'desktop');
    fig.querySelectorAll('[data-shot-view]').forEach(function (b) {
      b.addEventListener('click', function () { setView(b.getAttribute('data-shot-view')); });
    });
  });

  var themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    var applyTheme = function (t) {
      document.documentElement.setAttribute('data-theme', t);
      themeBtn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    };
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('guide-theme', next); } catch (e) {}
      applyTheme(next);
    });
  }

  var sugBox = document.getElementById('search-suggestions');
  if (search && sugBox && window.GUIDE_INDEX) {
    var active = -1, current = [];
    var closeSug = function () {
      sugBox.hidden = true;
      sugBox.innerHTML = '';
      active = -1; current = [];
      search.setAttribute('aria-expanded', 'false');
      search.removeAttribute('aria-activedescendant');
    };
    var renderSug = function () {
      var q = search.value.trim().toLowerCase();
      if (q.length < 2) { closeSug(); return; }
      var scored = [];
      window.GUIDE_INDEX.forEach(function (p) {
        var t = p.title.toLowerCase(), k = (p.keywords || '').toLowerCase(), g = p.section.toLowerCase();
        var score = -1;
        if (t.indexOf(q) === 0) score = 3;
        else if (t.indexOf(q) !== -1) score = 2;
        else if (k.indexOf(q) !== -1 || g.indexOf(q) !== -1) score = 1;
        if (score > 0) scored.push({ p: p, score: score });
      });
      scored.sort(function (a, b) { return b.score - a.score || a.p.title.localeCompare(b.p.title); });
      current = scored.slice(0, 6).map(function (x) { return x.p; });
      if (!current.length) { closeSug(); return; }
      sugBox.innerHTML = '';
      current.forEach(function (p, i) {
        var opt = document.createElement('div');
        opt.className = 'suggestion';
        opt.id = 'sug-' + i;
        opt.setAttribute('role', 'option');
        opt.innerHTML = '<span class="sug-title"></span><span class="sug-section"></span>';
        opt.querySelector('.sug-title').textContent = p.title;
        opt.querySelector('.sug-section').textContent = p.section;
        opt.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          location.href = p.url;
        });
        sugBox.appendChild(opt);
      });
      active = -1;
      sugBox.hidden = false;
      search.setAttribute('aria-expanded', 'true');
    };
    var highlight = function () {
      var opts = sugBox.querySelectorAll('.suggestion');
      opts.forEach(function (o, i) { o.classList.toggle('active', i === active); });
      if (active >= 0 && opts[active]) search.setAttribute('aria-activedescendant', opts[active].id);
      else search.removeAttribute('aria-activedescendant');
    };
    search.addEventListener('input', renderSug);
    search.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || (e.key === 'Enter' && current.length && active === -1)) {
        if (sugBox.hidden) renderSug();
        if (!current.length) return;
        e.preventDefault();
        if (e.key === 'Enter') { location.href = current[0].url; return; }
        active = Math.min(active + 1, current.length - 1);
        highlight();
      } else if (e.key === 'ArrowUp' && !sugBox.hidden) {
        e.preventDefault();
        active = Math.max(active - 1, -1);
        highlight();
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        location.href = current[active].url;
      } else if (e.key === 'Escape') {
        closeSug();
      }
    });
    search.addEventListener('blur', function () { setTimeout(closeSug, 150); });
    document.addEventListener('click', function (e) {
      if (e.target !== search && !sugBox.contains(e.target)) closeSug();
    });
  }

  if (search && sidebar) {
    search.addEventListener('input', function () {
      var q = search.value.trim().toLowerCase();
      var groups = sidebar.querySelectorAll('.nav-group');
      sidebar.querySelectorAll('li a').forEach(function (a) {
        var hit = !q || a.textContent.toLowerCase().indexOf(q) !== -1;
        a.classList.toggle('hidden-by-search', !hit);
      });
      groups.forEach(function (g) {
        var list = g.nextElementSibling;
        var anyVisible = list && Array.prototype.some.call(
          list.querySelectorAll('a'),
          function (a) { return !a.classList.contains('hidden-by-search'); }
        );
        g.classList.toggle('group-hidden', !anyVisible);
      });
    });
  }
})();
