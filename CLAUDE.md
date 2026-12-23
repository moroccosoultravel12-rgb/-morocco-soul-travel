# Morocco Soul Travel website

Static website in 4 languages (es, en, de, fr), built by `build.mjs` without dependencies and made to run on Cloudflare Workers. The owner writes in Moroccan Darija: answer in Darija, in simple words.

## Rules from the owner
- Never change an existing page address (`slug`, `path`). `content/known-urls.txt` lists them and `npm run check` fails if one disappears.
- Never push to `main`. The real domain is LIVE from `claude/website-source`: every push there changes what visitors see, so get the owner's approval first.
- Never invent facts about tours, prices, times or reviews. Ask the owner.
- Every text change goes into all 4 languages.
- No passwords or API keys in the repository: it is public.

## Where things are
- `content/tours/<id>.json`: one tour, all languages. The card, tour page, form, sitemap, structured data and llms files are generated from it.
- `content/site.json`: phone, email, number of Google reviews, tour order, featured tours.
- `content/i18n/<lang>.json`: buttons and labels. `content/pages/<lang>/`: home, day trips, privacy, 404.
- `content/old-urls.txt`: redirects from the older website. When a page address goes away, add it here.
- `src/templates/`: page layouts. `src/assets/`: CSS and JS. `src/worker.js`: contact form and Google rating.
- The lists under the top menu arrows are built by `navMenu` in `build.mjs` from the home page text; change the home page, not the menu.
- `public/`: copied as is (images, fonts, robots.txt, `_headers`).

## Common tasks
- New tour: add `content/tours/<id>.json`, its id in `tours` in `content/site.json`, its addresses in `content/known-urls.txt`, and the images `public/img/tours/<id>.webp` (960x600), `<id>-480.webp` and `<id>-og.jpg` (1200x630).
- Show a price: add `"price": "..."` to each language of the tour. Without it the page says "personalised quote".
- Tour questions: `"faq": [{ "q": "...", "a": "..." }]` per language. Use only facts already on the page.
- When a page's text changes, update its `lastmod`.

## Commands
- `npm run build` writes `dist/`. `npm run check` builds and runs all checks. Run it before every commit.
