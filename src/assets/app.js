(function () {
  'use strict';

  // Mobile menu
  var btn = document.querySelector('.menu-btn');
  var nav = document.getElementById('menu-principal');
  if (btn && nav) {
    btn.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) { nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
    });
  }

  // Close the header lists (menu and languages) on outside click, on Escape and after choosing
  var drops = document.querySelectorAll('.site-header details');
  document.addEventListener('click', function (e) {
    drops.forEach(function (d) { if (!d.contains(e.target) || e.target.closest('a')) d.open = false; });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    drops.forEach(function (d) {
      if (!d.open) return;
      if (d.contains(document.activeElement)) d.querySelector('summary').focus();
      d.open = false;
    });
  });

  // A link to a question opens it
  function openTarget(hash) {
    var el = /^#faq-\d+$/.test(hash) && document.querySelector(hash);
    if (el) el.open = true;
  }
  openTarget(location.hash);
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href*="#faq-"]');
    if (a) openTarget(a.hash);
  });

  // Tour filter
  var filters = document.querySelectorAll('.filter');
  var cards = document.querySelectorAll('.card[data-group]');
  function applyFilter(f) {
    filters.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.filter === f ? 'true' : 'false'); });
    cards.forEach(function (c) { c.hidden = f !== 'all' && c.dataset.group !== f; });
  }
  filters.forEach(function (b) { b.addEventListener('click', function () { applyFilter(b.dataset.filter); }); });
  document.querySelectorAll('[data-filter-link]').forEach(function (a) {
    a.addEventListener('click', function () {
      if (filters.length) applyFilter(a.dataset.filterLink);
      else try { sessionStorage.setItem('tourFilter', a.dataset.filterLink); } catch (err) { /* shows all tours */ }
    });
  });
  // City chosen in the menu of another page
  if (filters.length) {
    try {
      var chosen = sessionStorage.getItem('tourFilter');
      sessionStorage.removeItem('tourFilter');
      if (chosen && location.hash === '#tours') applyFilter(chosen);
    } catch (err) { /* shows all tours */ }
  }

  // Reveal on scroll
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('in'); });
  }

  // Contact form: by email (Worker + Resend) or by WhatsApp
  var loadedAt = Date.now();
  document.querySelectorAll('form[data-wa]').forEach(function (form) {
    var status = form.querySelector('.form-status');
    function say(msg, ok) {
      if (!status) return;
      status.textContent = msg;
      status.className = 'form-status ' + (ok ? 'ok' : 'err');
      status.hidden = false;
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = form.dataset;
      var f = form.elements;
      var via = e.submitter && e.submitter.value === 'mail' ? 'mail' : 'wa';
      var tour = d.tour || (f.tour ? f.tour.options[f.tour.selectedIndex].text : '');

      if (via === 'wa') {
        var lines = [
          d.hello.replace('{name}', f.nombre.value.trim()),
          d.lTour + ': ' + tour,
          d.lPeople + ': ' + f.personas.value,
          d.lCategory + ': ' + f.categoria.value
        ];
        if (f.fecha.value.trim()) lines.push(d.lDates + ': ' + f.fecha.value.trim());
        if (f.mensaje.value.trim()) lines.push('', f.mensaje.value.trim());
        window.open("https://api.whatsapp.com/send?phone=" + d.wa + "&text=" + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
        return;
      }

      if (!f.email.value.trim() || !f.email.checkValidity()) {
        say(d.emailBad, false);
        f.email.focus();
        return;
      }
      var tel = f.telefono.value.trim();
      if (tel && !(/^\+?[\d\s().\-]{6,30}$/.test(tel) && (tel.match(/\d/g) || []).length >= 6)) {
        say(d.phoneBad, false);
        f.telefono.focus();
        return;
      }
      var btn = e.submitter;
      btn.disabled = true;
      say(d.sending, true);
      fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: f.nombre.value, email: f.email.value, phone: tel, people: f.personas.value,
          tour: tour, category: f.categoria.value, dates: f.fecha.value, message: f.mensaje.value,
          lang: d.lang, website: f.website.value, elapsed: Date.now() - loadedAt
        })
      }).then(function (r) {
        return r.json().then(function (b) { return r.ok && b && b.ok; }, function () { return false; });
      }).then(function (ok) {
        if (ok) { form.reset(); say(d.ok, true); } else { say(d.err, false); }
      }, function () {
        say(d.err, false);
      }).then(function () { btn.disabled = false; });
    });
  });

  // Moving reviews above the footer: slow, swipeable, and they stop on touch, hover, focus or the button
  var row = document.querySelector('.wall-row');
  if (row && window.IntersectionObserver) {
    var track = row.firstElementChild, btn = document.querySelector('.wall-btn');
    var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var stopped = calm, held = false, seen = false, last = 0, pos = 0, timer;
    Array.prototype.slice.call(track.children).forEach(function (c) {
      var copy = c.cloneNode(true);
      copy.setAttribute('aria-hidden', 'true');
      copy.querySelector('a').tabIndex = -1;
      track.appendChild(copy);
    });
    btn.hidden = false;
    btn.setAttribute('aria-pressed', String(stopped));
    var step = function (now) {
      if (!seen) return;
      var dt = Math.min(now - last, 50);
      last = now;
      if (!stopped && !held) {
        var loop = track.children[track.children.length / 2].offsetLeft - track.children[0].offsetLeft;
        if (Math.abs(row.scrollLeft - pos) > 2) pos = row.scrollLeft;
        pos += dt * 0.04;
        if (pos >= loop) pos -= loop;
        row.scrollLeft = pos;
      }
      requestAnimationFrame(step);
    };
    new IntersectionObserver(function (e) {
      var was = seen;
      seen = e[0].isIntersecting;
      if (seen && !was) { last = performance.now(); requestAnimationFrame(step); }
    }).observe(row);
    var hold = function () { clearTimeout(timer); held = true; };
    var release = function () { clearTimeout(timer); timer = setTimeout(function () { held = false; }, 1500); };
    row.addEventListener('pointerenter', hold);
    row.addEventListener('pointerleave', release);
    row.addEventListener('touchstart', hold, { passive: true });
    row.addEventListener('touchend', release);
    row.addEventListener('touchcancel', release);
    row.addEventListener('focusin', hold);
    row.addEventListener('focusout', release);
    btn.addEventListener('click', function () {
      stopped = !stopped;
      btn.setAttribute('aria-pressed', String(stopped));
    });
  }

  // Refresh the Google rating (Worker). The fixed values in the HTML stay as a fallback.
  var gCount = document.querySelectorAll('[data-g-count]');
  if (gCount.length && window.fetch) {
    fetch('/api/google-rating').then(function (r) {
      return r.ok ? r.json() : null;
    }).then(function (d) {
      if (!d || !d.ok || !(d.count > 0) || !(d.rating >= 1 && d.rating <= 5)) return;
      var score = new Intl.NumberFormat(document.documentElement.lang || 'es', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(d.rating);
      gCount.forEach(function (el) { el.textContent = d.count; });
      document.querySelectorAll('[data-g-score]').forEach(function (el) { el.textContent = score; });
    }).catch(function () { /* keep the fixed values */ });
  }

  var y = document.getElementById('anio');
  if (y) y.textContent = new Date().getFullYear();
})();
