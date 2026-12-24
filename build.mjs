// Builds the static website into dist/. No dependencies: run `npm run build`.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = import.meta.dirname;
const DIST = path.join(ROOT, 'dist');
const LANGS = ['es', 'en', 'de', 'fr'];
const LANG_NAMES = { es: 'Español', en: 'English', de: 'Deutsch', fr: 'Français' };
const LOCALES = { es: 'es_ES', en: 'en_GB', de: 'de_DE', fr: 'fr_FR' };

const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const json = (f) => JSON.parse(read(f));
const write = (f, s) => {
  const p = path.join(DIST, f);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, s);
};

// A photo's address ends with ?v= and a hash of the file, so a replaced photo shows up at once
const versions = {};
const version = (f) => versions[f] ??= createHash('sha256').update(fs.readFileSync(path.join(ROOT, 'public', f))).digest('hex').slice(0, 8);
const versionImages = (html) => html.replace(/\/img\/[\w/-]+\.(?:webp|jpg|png)/g, (f) => `${f}?v=${version(f)}`);

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const unesc = (s) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const urlenc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

// {{name}} is HTML-escaped, {{{name}}} is inserted as is. An unknown name stops the build.
const render = (tpl, data, raw = false) => tpl.replace(/\{\{(\{?)([\w.]+)\}\}\}?/g, (_, html, key) => {
  const v = key.split('.').reduce((o, k) => o?.[k], data);
  if (v === undefined || v === null) throw new Error(`Unknown template value: ${key}`);
  return html || raw ? v : esc(v);
});

// ---------- content
const site = json('content/site.json');
const icon = json('src/icons.json');
icon.stars = icon.star.repeat(5);
const i18n = Object.fromEntries(LANGS.map((l) => [l, json(`content/i18n/${l}.json`)]));
const pages = Object.fromEntries(LANGS.map((l) => [l, json(`content/pages/${l}/pages.json`)]));
const tpl = Object.fromEntries(['layout', 'tour', 'card', 'form'].map((n) => [n, read(`src/templates/${n}.html`)]));
const homeOf = (l) => (l === 'es' ? '/' : `/${l}/`);

const tours = site.tours.map((id) => json(`content/tours/${id}.json`));
const byId = Object.fromEntries(tours.map((t) => [t.id, t]));
const listed = new Set(site.tours);
for (const f of fs.readdirSync(path.join(ROOT, 'content/tours'))) {
  if (!listed.has(f.replace('.json', ''))) throw new Error(`content/tours/${f} is missing from "tours" in content/site.json`);
}
for (const t of tours) {
  if (!site.groups.includes(t.group)) throw new Error(`${t.id}: unknown group ${t.group}`);
  t.path = {};
  for (const l of LANGS) {
    if (!t.langs[l]) throw new Error(`${t.id}: missing language ${l}`);
    t.path[l] = `${homeOf(l)}tours/${t.langs[l].slug}/`;
  }
  for (const r of t.related) if (!byId[r]) throw new Error(`${t.id}: unknown related tour ${r}`);
}
const inGroup = (g) => tours.filter((t) => t.group === g);
const homeOrder = [...site.featured.map((id) => byId[id]), ...tours.filter((t) => !site.featured.includes(t.id))];
const hubOf = (x) => (x.from === 'fez' ? 'excursionsFez' : 'excursions'); // the page that lists a day trip
const count = { all: tours.length, ...Object.fromEntries(site.groups.map((g) => [g, inGroup(g).length])) };

// ---------- assets (the file name carries a hash of its content, so browsers can cache it forever)
fs.rmSync(DIST, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), DIST, { recursive: true });
const asset = (name, ext) => {
  const body = read(`src/assets/${name}.${ext}`);
  const file = `/assets/${name}.${createHash('sha256').update(body).digest('hex').slice(0, 8)}.${ext}`;
  write(file, body);
  return file;
};
const assets = { css: asset('style', 'css'), js: asset('app', 'js') };

// ---------- shared pieces
const li = (items) => items.map((x) => `<li>${esc(x)}</li>`).join('');
const link = (href, text) => `<li><a href="${href}">${esc(text)}</a></li>`;
const abs = (p) => site.url + p;
const ref = (id) => ({ '@id': id });

const organisation = (l) => ({
  '@type': 'TravelAgency', '@id': abs('/#org'), name: site.name, url: abs(homeOf(l)),
  logo: { '@type': 'ImageObject', url: abs('/img/logo.png'), width: 231, height: 216 },
  image: abs('/img/og.jpg'), description: i18n[l].orgDescription, telephone: site.tel, email: site.email,
  address: { '@type': 'PostalAddress', addressLocality: 'Marrakech', addressCountry: 'MA' },
  areaServed: { '@type': 'Country', name: 'Morocco' },
  contactPoint: { '@type': 'ContactPoint', contactType: 'customer service', telephone: site.tel, email: site.email, availableLanguage: ['Spanish', 'English', 'French', 'German'] },
  openingHoursSpecification: { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], opens: '00:00', closes: '23:59' },
  founder: { '@type': 'Person', name: 'Ibrahim Alaoui', alternateName: 'Ibra', jobTitle: i18n[l].founderTitle, image: abs('/img/ibrahim.webp') },
  sameAs: site.social,
});
const breadcrumb = (url, items) => ({
  '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`,
  itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })),
});
const tourList = (list, l) => list.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.langs[l].name, url: abs(t.path[l]) }));
const parseFaq = (html) => [...html.matchAll(/<details><summary>(.*?)<\/summary><p>(.*?)<\/p><\/details>/g)].map((m) => [m[1], m[2]].map((s) => unesc(s.replace(/<[^>]+>/g, ''))));
const faqPage = (faq, l, id) => ({
  '@type': 'FAQPage', ...(id && { '@id': id }), inLanguage: l,
  mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
});

const card = (t, l, home) => {
  const c = t.langs[l];
  return render(tpl.card, {
    icon, t: i18n[l], id: t.id, group: t.group, url: t.path[l], alt: c.imageAlt, duration: c.duration,
    recommended: site.featured.includes(t.id) ? `<span class="chip top">${esc(i18n[l].recommended)}</span>` : '',
    groupName: i18n[l].groups[t.group], cardTitle: c.cardTitle ?? c.name,
    open: home ? '<div class="ph">' : '<h3>', close: home ? '</div>' : '</h3>',
    stops: li(c.route.slice(0, 4)), summary: home ? `<p class="sum">${esc(c.summary)}</p>` : '',
  });
};

const form = (l, tour) => {
  const t = i18n[l];
  const select = () => {
    const groups = site.groups.map((g) => `<optgroup label="${esc(t.groups[g])}">${inGroup(g).map((x) => `<option value="${x.id}">${esc(x.langs[l].name)}</option>`).join('')}</optgroup>`).join('');
    return `<div class="field"><label for="f-home-tour">${esc(t.form.tour)}</label><select id="f-home-tour" name="tour">${groups}<option value="custom">${esc(t.form.custom)}</option></select></div>`;
  };
  return render(tpl.form, {
    icon, site, t, lang: l, formId: tour ? 'f-tour' : 'f-home', formTitle: tour ? t.formTitleTour : t.formTitleHome,
    tourAttr: tour ? ` data-tour="${esc(tour.langs[l].name)}"` : '', tourSelect: tour ? '' : select(),
    categories: t.form.categories.map((c) => `<option>${esc(c)}</option>`).join(''),
  });
};

const footerTours = (l) => {
  const t = i18n[l];
  const block = (g) => `<p class="fh">${esc(t.groups[g])}</p><ul>${inGroup(g).map((x) => link(x.path[l], x.langs[l].name)).join('')}</ul>`;
  const [first, ...rest] = site.groups.filter((g) => g !== 'excursiones');
  return `      <div>${block(first)}</div>\n      <div>${rest.map(block).join('')}</div>\n`
    + `      <div>${block('excursiones').replace(esc(t.groups.excursiones), `<a href="${pages[l].excursions.path}">${esc(t.groups.excursiones)}</a>`).replace(/<\/ul>$/, `${link(pages[l].excursionsFez.path, t.excursionsFezName)}${link(pages[l].group.path, t.groupName)}${link(pages[l].solo.path, t.soloName)}</ul>`)}`;
};

// ---------- top menu: the lists under each arrow are read from the home page itself, so they always match it
const homeParts = (l) => {
  const html = read(`content/pages/${l}/home.html`);
  const section = (id) => html.slice(html.indexOf(`id="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));
  const all = (id, re) => [...section(id).matchAll(re)].map((m) => unesc(m[1]));
  return {
    eyebrow: (id) => all(id, /<p class="eyebrow">(.*?)<\/p>/g)[0],
    porque: all('porque', /<div class="ph">(.*?)<\/div>/g), como: all('como', /<div class="ph">(.*?)<\/div>/g), faq: all('faq', /<summary>(.*?)<\/summary>/g),
  };
};
const parts = Object.fromEntries(LANGS.map((l) => [l, homeParts(l)]));
// Gives each reason, step and question on the home page its own anchor, so the menu can point to it
const addAnchors = (html) => {
  const n = { porque: 0, como: 0, faq: 0 };
  return html.replace(/<div class="feat /g, () => `<div id="porque-${++n.porque}" class="feat `)
    .replace(/<li class="step /g, () => `<li id="como-${++n.como}" class="step `)
    .replace(/<details><summary>/g, () => `<details id="faq-${++n.faq}"><summary>`)
    .replace('<div class="person">', '<div class="person" id="fundador">');
};
const navMenu = (l, anchor) => {
  const t = i18n[l], p = parts[l];
  const item = (hash, text, attr = '') => `<li><a href="${anchor}#${hash}"${attr}>${esc(text)}</a></li>`;
  const drop = (label, items) => `<li><details class="sub" name="menu"><summary>${esc(label)}${icon.chevron}</summary><ul>${items}</ul></details></li>`;
  return `<ul>${[
    drop(t.nav.destinations, site.groups.filter((g) => g !== 'excursiones').map((g) => item('tours', t.groups[g], ` data-filter-link="${g}"`)).join('')
      + item('tours', t.allTours, ' data-filter-link="all"')),
    drop(t.nav.style, site.menuTours.map((id) => link(byId[id].path[l], byId[id].langs[l].name)).join('')
      + link(pages[l].excursions.path, t.excursionsName) + link(pages[l].excursionsFez.path, t.excursionsFezName) + link(pages[l].group.path, t.groupName) + link(pages[l].solo.path, t.soloName)),
    drop(t.nav.about, item('sobre', p.eyebrow('sobre')) + item('fundador', `Ibrahim Alaoui · ${t.founderTitle}`) + item('porque', t.nav.why) + item('como', t.nav.how)
      + item('opiniones', p.eyebrow('opiniones')) + item('faq', t.nav.faq)),
    item('contacto', t.nav.contact),
  ].join('')}</ul>`;
};

// ---------- page layout
const sitemap = [];
// The moving reviews above the footer: Google ones in content/google-reviews/, Tripadvisor ones in content/tripadvisor-reviews.json
const tripadvisor = json('content/tripadvisor-reviews.json');
const wlink = (l, href, name) => `<a class="wlink" href="${esc(href)}" target="_blank" rel="noopener" aria-label="${esc(`${i18n[l].wall.read} · ${name}`)}"></a></figure>`;
const wall = Object.fromEntries(LANGS.map((l) => {
  const w = i18n[l].wall;
  const google = render(read(`content/google-reviews/${l}.html`), { icon }).trim().split('\n').map((f) => f
    .replace('<figcaption>', `<figcaption><span class="pic">${icon.gmaps}</span>`).replace('</figure>', wlink(l, site.googleReviews, 'Google Maps')));
  const ta = tripadvisor.map((r) => `<figure class="wcard${r.photos.length ? ' has-photos' : ''}"><span class="dots" aria-hidden="true">${'<i></i>'.repeat(5)}</span><blockquote lang="en"><p class="wt">${esc(r.title)}</p><p>“${esc(r.text)}”</p></blockquote>${r.photos.length ? `<div class="wphotos">${r.photos.map((p) => `<img src="/img/reviews/${p}.webp" alt="${esc(`${w.photo} ${r.name}`)}" width="360" height="280" loading="lazy" decoding="async">`).join('')}</div>` : ''}<figcaption><span class="pic">${icon.tripadvisor}</span><span><span class="rn">${esc(r.name)}</span><small>Tripadvisor · ${esc(w.translated)}</small></span></figcaption>${wlink(l, site.social.find((u) => u.includes('tripadvisor')), 'Tripadvisor')}`);
  return [l, google.map((g, n) => (ta[n] ?? '') + g).join('') + ta.slice(google.length).join('')];
}));

const page = ({ l, paths, title, description, main, ogType = 'website', ogImage = '/img/og.jpg', ogImageAlt = title, preload, graph, quote, isHome, lastmod, priority, file }) => {
  const t = i18n[l];
  const url = paths ? paths[l] : '/';
  const alternates = paths && [...LANGS.map((x) => [x, abs(paths[x])]), ['x-default', abs(paths.es)]];
  const html = render(tpl.layout, {
    icon, site, t, assets, lang: l, langCode: l.toUpperCase(), title, description, main: isHome ? addAnchors(main) : main,
    navMenu: navMenu(l, isHome ? '' : homeOf(l)),
    robots: paths ? 'index,follow,max-image-preview:large,max-snippet:-1' : 'noindex,follow',
    alternates: paths ? `<link rel="canonical" href="${abs(url)}">\n${alternates.map(([h, u]) => `<link rel="alternate" hreflang="${h}" href="${u}">\n`).join('')}` : '',
    preload: preload ? `<link rel="preload" as="image" href="${preload}" fetchpriority="high">\n` : '',
    ogType, url: abs(url), ogImage: abs(ogImage), ogImageAlt,
    ogLocales: `<meta property="og:locale" content="${LOCALES[l]}">\n${LANGS.filter((x) => x !== l).map((x) => `<meta property="og:locale:alternate" content="${LOCALES[x]}">\n`).join('')}`,
    jsonld: graph ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>\n` : '',
    home: homeOf(l), quoteHref: quote ?? `${homeOf(l)}#contacto`,
    langMenu: `<ul>${LANGS.map((x) => `<li><a href="${paths ? paths[x] : homeOf(x)}" hreflang="${x}" lang="${x}"${x === l ? ' aria-current="page"' : ''}>${LANG_NAMES[x]}<span class="lc">${x.toUpperCase()}</span></a></li>`).join('')}</ul>`,
    footerTours: footerTours(l), wall: wall[l], waGeneral: urlenc(t.waGeneral), privacyUrl: pages[l].privacy.path,
    footerLangs: `<ul>${LANGS.map((x) => `<li><a href="${homeOf(x)}" hreflang="${x}" lang="${x}">${LANG_NAMES[x]}</a></li>`).join('')}</ul>`,
  });
  write(file ?? `${url}index.html`, versionImages(html));
  if (paths) sitemap.push(`<url><loc>${abs(url)}</loc><lastmod>${lastmod}</lastmod><priority>${priority}</priority>${alternates.map(([h, u]) => `<xhtml:link rel="alternate" hreflang="${h}" href="${u}"/>`).join('')}</url>`);
};
const pathsOf = (key) => Object.fromEntries(LANGS.map((l) => [l, pages[l][key].path]));
const body = (l, key, extra) => render(read(`content/pages/${l}/${key}.html`).trimEnd(), { icon, site, count, waGeneral: urlenc(i18n[l].waGeneral), ...extra });

// ---------- home
const homeFaq = {};
for (const l of LANGS) {
  const p = pages[l].home;
  const main = body(l, 'home', { cards: homeOrder.map((t) => card(t, l, true)).join(''), form: form(l) });
  homeFaq[l] = parseFaq(main);
  page({
    l, ...p, paths: pathsOf('home'), main, preload: '/img/hero-sunset.webp', quote: '#contacto', isHome: true, priority: '1.0',
    graph: [organisation(l),
      { '@type': 'WebSite', '@id': abs('/#website'), url: abs('/'), name: site.name, publisher: ref(abs('/#org')), inLanguage: LANGS },
      { '@type': 'WebPage', '@id': `${abs(p.path)}#webpage`, url: abs(p.path), name: p.title, description: p.description, inLanguage: l, isPartOf: ref(abs('/#website')), about: ref(abs('/#org')), primaryImageOfPage: { '@type': 'ImageObject', url: abs('/img/hero-sunset.webp') } },
      { '@type': 'ItemList', name: p.listName, itemListElement: tourList(homeOrder, l) },
      faqPage(homeFaq[l], l)],
  });
}

// ---------- tours
for (const x of tours) for (const l of LANGS) {
  const t = i18n[l], c = x.langs[l], url = abs(x.path[l]), image = `/img/tours/${x.id}.webp`;
  const title = c.seoTitle ?? `${c.name} | ${site.name}`;
  const [crumbHref, crumbName] = x.group === 'excursiones' ? [pages[l][hubOf(x)].path, t[`${hubOf(x)}Name`]] : [`${homeOf(l)}#tours`, t.nav.tours];
  const days = c.days.map((d, i) => `<details${i ? '' : ' open'}><summary><span class="day">${esc(t.day)}<span class="dn">${i + 1}</span></span><span class="dt">${esc(d.title)}</span></summary>${d.text.split('\n\n').map((p) => `<p>${esc(p)}</p>`).join('')}</details>`).join('');
  const main = render(tpl.tour, {
    icon, site, t, id: x.id, home: homeOf(l), crumbHref, crumbName, name: c.name, h1: c.h1 ?? c.name, lead: c.description,
    lead2: c.introHtml ?? '', alt: c.imageAlt, duration: c.duration, groupName: t.groups[x.group], guideText: x.group === 'excursiones' && x.id !== 'exc-merzouga-2' ? t.guideExtra : t.guideText, departure: x.group === 'excursiones' ? c.route[0] : t.groups[x.group],
    price: c.price ?? t.defaultPrice, route: c.route.join(' → '), pills: c.route.slice(0, 3).map((s) => `<span>${esc(s)}</span>`).join(''),
    points: c.points ? `<ul class="quote-points">${li(c.points)}</ul>` : '',
    waTour: urlenc(t.waTour.replace('{name}', c.name)), mailSubject: urlenc(c.name), days, routeLinks: c.routeLinksHtml ?? '',
    gallery: c.gallery ? `<div class="tour-gallery">${c.gallery.map((g, i) => `<figure><img src="/img/tours/${x.id}-${i + 1}.webp" alt="${esc(g.alt)}" width="720" height="960" loading="lazy" decoding="async"><figcaption>${esc(g.caption)}</figcaption></figure>`).join('')}</div>` : '',
    faq: c.faq ? `<section class="block faq-tour" style="padding:0"><h2>${esc(x.group === 'excursiones' ? t.faqTitleExcursion : t.faqTitleTour)}</h2><div class="faq-list">${c.faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div></section>` : '', includes: li(c.includes), excludes: li(c.excludes),
    note: c.note ? `<div class="callout"><span class="ct">${esc(t.note)}:</span> ${esc(c.note)}</div>` : '',
    form: form(l, x), soloUrl: pages[l].solo.path, related: x.related.map((r) => card(byId[r], l, false)).join(''),
  });
  page({
    l, paths: x.path, title, description: c.description, main, ogType: 'article', ogImage: `/img/tours/${x.id}-og.jpg`, ogImageAlt: c.imageAlt,
    preload: image, quote: '#pedir', lastmod: x.lastmod, priority: site.featured.includes(x.id) ? '0.9' : '0.6',
    graph: [organisation(l),
      breadcrumb(url, [[t.homeName, abs(homeOf(l))], [crumbName, abs(crumbHref)], [c.name, url]]),
      { '@type': 'TouristTrip', '@id': `${url}#trip`, name: c.name, description: c.summary, url, inLanguage: l, image: [image, ...(c.gallery ?? []).map((g, i) => `/img/tours/${x.id}-${i + 1}.webp`)].map(abs), provider: ref(abs('/#org')), itinerary: { '@type': 'ItemList', numberOfItems: c.days.length, itemListElement: c.days.map((d, i) => ({ '@type': 'ListItem', position: i + 1, name: `${t.day} ${i + 1}: ${d.title}`, description: d.text })) } },
      { '@type': 'WebPage', '@id': `${url}#webpage`, url, name: title, description: c.description, inLanguage: l, isPartOf: ref(abs('/#website')), mainEntity: ref(`${url}#trip`), breadcrumb: ref(`${url}#breadcrumb`), primaryImageOfPage: { '@type': 'ImageObject', url: abs(image) } },
      ...(c.faq ? [faqPage(c.faq.map((f) => [f.q, f.a]), l, `${url}#faq`)] : [])],
  });
}

// ---------- solo travellers: every tour, listed by departure city
for (const l of LANGS) {
  const p = pages[l].solo, url = abs(p.path), t = i18n[l], list = site.soloPage.map((id) => byId[id]);
  const lists = [...site.groups.filter((g) => g !== 'excursiones').map((g) => [esc(t.groups[g]), inGroup(g)]),
    ...['excursions', 'excursionsFez'].map((h) => [`<a href="${pages[l][h].path}">${esc(t[`${h}Name`])}</a>`, inGroup('excursiones').filter((x) => hubOf(x) === h)])];
  const cities = lists.map(([name, xs]) => `<div><h3>${name}</h3><ul>${xs.map((x) => `<li><a href="${x.path[l]}">${esc(x.langs[l].name)}</a><span>${esc(x.langs[l].summary)}</span></li>`).join('')}</ul></div>`).join('');
  const main = body(l, 'solo', { cards: list.map((x) => card(x, l, false)).join(''), cities, waSolo: urlenc(t.waSolo) });
  page({
    l, ...p, paths: pathsOf('solo'), main, preload: `/img/tours/${list[0].id}.webp`, ogImage: `/img/tours/${list[0].id}-og.jpg`, priority: '0.8',
    graph: [breadcrumb(url, [[t.homeName, abs(homeOf(l))], [t.soloName, url]]),
      { '@type': 'CollectionPage', '@id': `${url}#webpage`, url, name: p.title, description: p.description, inLanguage: l, isPartOf: ref(abs('/#website')), breadcrumb: ref(`${url}#breadcrumb`), mainEntity: { '@type': 'ItemList', itemListElement: tourList(tours, l) } },
      faqPage(parseFaq(main), l, `${url}#faq`)],
  });
}

// ---------- group tours: three fixed routes, written in content/pages/<language>/group.html
for (const l of LANGS) {
  const p = pages[l].group, url = abs(p.path), t = i18n[l];
  const main = body(l, 'group', { waGroup: urlenc(t.waGroup) });
  const routes = [...main.matchAll(/<article class="group-route">.*?<h3>(.*?)<\/h3>/gs)].map((m) => m[1]);
  page({
    l, ...p, paths: pathsOf('group'), main, preload: `/img/tours/${site.groupPage[0]}.webp`, ogImage: `/img/tours/${site.groupPage[0]}-og.jpg`, priority: '0.8',
    graph: [breadcrumb(url, [[t.homeName, abs(homeOf(l))], [t.groupName, url]]),
      { '@type': 'CollectionPage', '@id': `${url}#webpage`, url, name: p.title, description: p.description, inLanguage: l, isPartOf: ref(abs('/#website')), breadcrumb: ref(`${url}#breadcrumb`),
        mainEntity: { '@type': 'ItemList', itemListElement: routes.map((name, i) => ({ '@type': 'ListItem', position: i + 1, item: { '@type': 'TouristTrip', name: `${t.groupName}: ${name}`, provider: ref(abs('/#org')) } })) } },
      faqPage(parseFaq(main), l, `${url}#faq`)],
  });
}

// ---------- day trips, privacy, 404
for (const hub of ['excursions', 'excursionsFez']) for (const l of LANGS) {
  const p = pages[l][hub], url = abs(p.path), list = site[`${hub}Page`].map((id) => byId[id]);
  const main = body(l, hub, { cards: list.map((t) => card(t, l, false)).join('') });
  page({
    l, ...p, paths: pathsOf(hub), main, ogImage: `/img/tours/${list[0].id}-og.jpg`, priority: '0.7',
    graph: [breadcrumb(url, [[i18n[l].homeName, abs(homeOf(l))], [i18n[l][`${hub}Name`], url]]),
      { '@type': 'CollectionPage', '@id': `${url}#webpage`, url, name: p.title, description: p.description, inLanguage: l, isPartOf: ref(abs('/#website')), breadcrumb: ref(`${url}#breadcrumb`), mainEntity: { '@type': 'ItemList', itemListElement: tourList(list, l) } },
      faqPage(parseFaq(main), l, `${url}#faq`)],
  });
}
for (const l of LANGS) {
  const p = pages[l].privacy, url = abs(p.path);
  page({
    l, ...p, paths: pathsOf('privacy'), main: body(l, 'privacy'), priority: '0.2',
    graph: [breadcrumb(url, [[i18n[l].homeName, abs(homeOf(l))], [p.crumb, url]]),
      { '@type': 'WebPage', '@id': `${url}#webpage`, url, name: p.title, description: p.description, inLanguage: l, breadcrumb: ref(`${url}#breadcrumb`) }],
  });
  page({ l, ...pages[l]['404'], main: body(l, '404'), file: `${homeOf(l)}404.html` });
}

// ---------- sitemap and text files for AI assistants
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${sitemap.join('\n')}\n</urlset>\n`);
let index = render(read('content/llms/index.txt'), { site, count }, true);
for (const l of ['en', 'es', 'de', 'fr']) {
  const t = i18n[l], p = pages[l];
  index += `## ${LANG_NAMES[l]}\n\n- [Home](${abs(p.home.path)})${l === 'en' ? ': overview, FAQ and contact' : ''}\n- [${t.excursionsName}](${abs(p.excursions.path)}): ${p.excursions.description}\n- [${t.excursionsFezName}](${abs(p.excursionsFez.path)}): ${p.excursionsFez.description}\n- [${t.groupName}](${abs(p.group.path)}): ${p.group.description}\n- [${t.soloName}](${abs(p.solo.path)}): ${p.solo.description}\n`
    + homeOrder.map((x) => `- [${x.langs[l].name}](${abs(x.path[l])}): ${x.langs[l].description}\n`).join('')
    + `\nFull text${l === 'en' ? ' of all tours in English' : ''}: ${abs(`/llms-full.${l}.txt`)}\n${l === 'fr' ? '' : '\n'}`;
  const blocks = homeOrder.map((x) => {
    const c = x.langs[l];
    return [`### ${c.name}`, `URL: ${abs(x.path[l])}`, `- ${t.duration}: ${c.duration}\n- ${t.departure}: ${x.group === 'excursiones' ? c.route[0] : t.groups[x.group]}\n- ${t.route}: ${c.route.join(' → ')}`, c.summary,
      `#### ${t.itinerary}`, ...c.days.map((d, i) => `${t.day} ${i + 1}: ${d.title}\n${d.text}`),
      `#### ${t.includes}`, c.includes.map((s) => `- ${s}`).join('\n'), `#### ${t.excludes}`, c.excludes.map((s) => `- ${s}`).join('\n'), ...(c.note ? [`${t.note}: ${c.note}`] : []),
      ...(c.faq ?? []).map((f) => `#### ${f.q}\n\n${f.a}`)].join('\n\n');
  });
  write(`llms-full.${l}.txt`, [render(read(`content/llms/full.${l}.txt`), { site }, true).trimEnd(), `## ${t.llms.faq}`, ...homeFaq[l].map(([q, a]) => `### ${q}\n\n${a}`), `## ${t.llms.tours}`, ...blocks].join('\n\n') + '\n');
}
write('llms.txt', index);

// ---------- permanent redirects: addresses of the older website, and page addresses typed without the final slash
const pagePaths = [...tours.map((t) => t.path), ...['home', 'excursions', 'excursionsFez', 'solo', 'group', 'privacy'].map(pathsOf)].flatMap((p) => Object.values(p)).filter((p) => p !== '/');
// Rules with * go last: Cloudflare counts every rule after the first * towards a limit of 100 and then refuses to publish
const redirects = [...read('content/old-urls.txt').split('\n').filter((x) => x.startsWith('/')).map((x) => `${x} 301`),
  ...pagePaths.map((p) => `${p.slice(0, -1)} ${p} 301`)];
write('_redirects', [...redirects.filter((x) => !x.includes('*')), ...redirects.filter((x) => x.includes('*'))].join('\n') + '\n');
console.log(`Built ${sitemap.length} pages into dist/`);
