// Cloudflare Worker: serves the website and answers the two /api/ addresses.
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });

const CONFIRMATION = {
  es: { subject: 'Hemos recibido tu solicitud · Morocco Soul Travel', hello: 'Hola, {name}:', body: 'Gracias por escribirnos. Hemos recibido tu solicitud y te responderemos lo antes posible.', summary: 'Tu solicitud', bye: 'Un saludo,' },
  en: { subject: 'We have received your request · Morocco Soul Travel', hello: 'Hello {name},', body: 'Thank you for writing to us. We have received your request and will reply as soon as possible.', summary: 'Your request', bye: 'Best regards,' },
  de: { subject: 'Wir haben Ihre Anfrage erhalten · Morocco Soul Travel', hello: 'Guten Tag {name},', body: 'vielen Dank für Ihre Nachricht. Wir haben Ihre Anfrage erhalten und antworten so bald wie möglich.', summary: 'Ihre Anfrage', bye: 'Herzliche Grüße' },
  fr: { subject: 'Nous avons bien reçu votre demande · Morocco Soul Travel', hello: 'Bonjour {name},', body: 'Merci de nous avoir écrit. Nous avons bien reçu votre demande et vous répondrons dès que possible.', summary: 'Votre demande', bye: 'Cordialement,' },
};

const line = (v, max) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

async function sendMail(env, mail) {
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: env.CONTACT_FROM, ...mail }),
  });
  if (!r.ok) console.error('Resend error', r.status, await r.text());
  return r.ok;
}

async function contact(request, env) {
  if (request.method !== 'POST') return json({ ok: false }, 405, { Allow: 'POST' });
  if (request.headers.get('Origin') !== new URL(request.url).origin) return json({ ok: false }, 403);
  if (Number(request.headers.get('Content-Length')) > 20000) return json({ ok: false }, 413);

  let d;
  try { d = await request.json(); } catch { return json({ ok: false }, 400); }
  if (!d || typeof d !== 'object') return json({ ok: false }, 400);

  // Robots fill in the hidden field or send the form at once. Answer "ok" and send nothing.
  if (d.website || !(Number(d.elapsed) >= 2000)) return json({ ok: true });

  const name = line(d.name, 100), email = line(d.email, 200), phone = line(d.phone, 30);
  if (!name || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(email)) return json({ ok: false }, 400);

  if (env.CONTACT_LIMIT) {
    const { success } = await env.CONTACT_LIMIT.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'unknown' });
    if (!success) return json({ ok: false }, 429);
  }
  if (!env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY is not set');
    return json({ ok: false }, 503);
  }

  const lang = Object.hasOwn(CONFIRMATION, d.lang) ? d.lang : 'es';
  const tour = line(d.tour, 200);
  const message = String(d.message ?? '').trim().slice(0, 5000);
  const text = [
    `Name: ${name}`, `Email: ${email}`, `WhatsApp / phone: ${phone || '-'}`, `People: ${line(d.people, 5)}`, `Tour: ${tour}`,
    `Accommodation: ${line(d.category, 60)}`, `Dates: ${line(d.dates, 200) || '-'}`, `Language: ${lang}`, '', message || '-',
  ].join('\n');
  if (!await sendMail(env, { to: [env.CONTACT_TO], reply_to: email, subject: `${tour || 'Website'} · ${name}`, text })) return json({ ok: false }, 502);

  // The confirmation repeats only the tour, never the free text: otherwise strangers
  // could use the form to send their own message to someone else's address.
  const c = CONFIRMATION[lang];
  const safeName = name.replace(/https?:\S*|www\.\S*|\S+\.\S{2,}/gi, '').trim().slice(0, 40);
  await sendMail(env, {
    to: [email], reply_to: env.CONTACT_TO, subject: c.subject,
    text: `${c.hello.replace('{name}', () => safeName)}\n\n${c.body}\n\n${c.summary}: ${line(d.tour, 80).replace(/https?:\S*|www\.\S*/gi, '')}\n\n${c.bye}\nMorocco Soul Travel\n${env.CONTACT_TO}`,
  }).catch((e) => console.error('Confirmation failed', e));
  return json({ ok: true });
}

async function googleRating(request, env, ctx) {
  if (request.method !== 'GET') return json({ ok: false }, 405, { Allow: 'GET' });
  if (!env.GOOGLE_PLACES_API_KEY || !env.GOOGLE_PLACE_ID) return json({ ok: false });
  const key = new Request(new URL('/api/google-rating', request.url));
  const hit = await caches.default.match(key);
  if (hit) return hit;
  const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(env.GOOGLE_PLACE_ID)}`, {
    headers: { 'X-Goog-Api-Key': env.GOOGLE_PLACES_API_KEY, 'X-Goog-FieldMask': 'rating,userRatingCount' },
  });
  if (!r.ok) {
    console.error('Google Places error', r.status);
    return json({ ok: false });
  }
  const p = await r.json();
  const res = json({ ok: true, rating: p.rating, count: p.userRatingCount }, 200, { 'Cache-Control': 'public, max-age=43200' });
  ctx.waitUntil(caches.default.put(key, res.clone()));
  return res;
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/api/contact') return await contact(request, env);
      if (pathname === '/api/google-rating') return await googleRating(request, env, ctx);
    } catch (e) {
      console.error(e);
      return json({ ok: false }, 500);
    }
    if (pathname.startsWith('/api/')) return json({ ok: false }, 404);
    return env.ASSETS.fetch(request);
  },
};
