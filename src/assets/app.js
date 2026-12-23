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

  // Close language menu on outside click / Escape
  var lang = document.querySelector('details.lang');
  if (lang) {
    document.addEventListener('click', function (e) { if (!lang.contains(e.target)) lang.open = false; });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') lang.open = false; });
  }

  // Tour filter
  var filters = document.querySelectorAll('.filter');
  var cards = document.querySelectorAll('.card[data-group]');
  function applyFilter(f) {
    filters.forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.filter === f ? 'true' : 'false'); });
    cards.forEach(function (c) { c.hidden = f !== 'all' && c.dataset.group !== f; });
  }
  filters.forEach(function (b) { b.addEventListener('click', function () { applyFilter(b.dataset.filter); }); });
  document.querySelectorAll('[data-filter-link]').forEach(function (a) {
    a.addEventListener('click', function () { applyFilter(a.dataset.filterLink); });
  });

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
