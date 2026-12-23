# Morocco Soul Travel

الموقع الرسمي ديال Morocco Soul Travel: رحلات خاصة وتجارب أصيلة فالمغرب، ب 4 لغات (ES, EN, DE, FR).

Official website of Morocco Soul Travel – Private tours and authentic travel experiences in Morocco.

## كيفاش كيخدم

- كل رحلة عندها ملف واحد: `content/tours/`
- التيليفون، الإيميل وترتيب الرحلات: `content/site.json`
- التصاور: `public/img/`
- الشرح التقني كامل: `CLAUDE.md`

```bash
npm run check
```

## قبل ما يتربط الدومين بـ Cloudflare

- [ ] نشر نسخة تجريبية على `workers.dev` وتجريبها
- [ ] زيادة المفاتيح فـ Cloudflare (ماشي هنا): `RESEND_API_KEY`, `GOOGLE_PLACES_API_KEY`, `GOOGLE_PLACE_ID`
- [ ] تجريب الفورم ديال الإيميل
- [ ] نقل كاع سجلات الـ DNS ديال Resend و Google
- [ ] تفعيل Cloudflare Email Routing لـ `info@moroccosoultravel.com`، حيت التحويل ديال Namecheap كيحبس ملي كيتبدلو الـ nameservers
- [ ] السماح لروبوتات الذكاء الاصطناعي فـ Cloudflare (AI Crawl Control)، وما نخليوش Cloudflare يبدل `robots.txt`
- [ ] تحويل `www` لـ `moroccosoultravel.com`
