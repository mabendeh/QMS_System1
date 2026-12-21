-- Seed data that is configuration, not Quran text. Quran text/morphology is loaded by
--   npm run db:seed-quran   (scripts/seed-quran-db.ts)
-- Prices below are the initial suggestions and are editable in the admin dashboard.

insert into public.plans (id, name_ar, name_en, price_monthly_usd, price_yearly_usd, entitlements, sort_order) values
  ('explorer', 'المستكشف', 'Explorer', 0, 0,
   '{"rootOccurrences":10,"relatedVerses":false,"passageContext":true,"tafsirLibrary":false,"thinkerComparison":false,"conceptMaps":false,"pdfReports":false,"aiMessagesPerDay":5,"notesLimit":25}', 1),
  ('researcher', 'الباحث', 'Researcher', 9.99, 89,
   '{"rootOccurrences":null,"relatedVerses":true,"passageContext":true,"tafsirLibrary":true,"thinkerComparison":true,"conceptMaps":true,"pdfReports":false,"aiMessagesPerDay":50,"notesLimit":1000}', 2),
  ('scholar', 'العالِم', 'Scholar', 19.99, 179,
   '{"rootOccurrences":null,"relatedVerses":true,"passageContext":true,"tafsirLibrary":true,"thinkerComparison":true,"conceptMaps":true,"pdfReports":true,"aiMessagesPerDay":200,"notesLimit":null}', 3)
on conflict (id) do nothing;

insert into public.sources (id, kind, title_ar, title_en, author_ar, author_en, url, language, license, retrieved_on, verification) values
  ('qac-morphology-0.4', 'morphology', 'المدونة اللغوية للقرآن الكريم — الصرف 0.4', 'Quranic Arabic Corpus — Morphology v0.4',
   'كايس دوكس، جامعة ليدز', 'Kais Dukes, University of Leeds', 'https://corpus.quran.com', 'ar', 'GNU GPL', '2026-12-21', 'integrated'),
  ('surah-metadata', 'metadata', 'بيانات السور', 'Surah metadata', null, 'quran-json 3.1.2', 'https://github.com/risan/quran-json', 'ar/en', 'CC BY-SA 4.0', '2026-12-21', 'integrated'),
  ('tanzil-uthmani', 'quran-text', 'نص التنزيل — الرسم العثماني', 'Tanzil Quran Text — Uthmani', 'مشروع التنزيل', 'Tanzil Project', 'https://tanzil.net/download/', 'ar', 'CC BY 3.0 (verbatim)', '2026-12-21', 'integrated'),
  ('ibn-faris-maqayis', 'lexicon', 'معجم مقاييس اللغة', 'Maqayis al-Lugha', 'ابن فارس', 'Ibn Faris', null, 'ar', 'Classical work', null, 'referenced'),
  ('zamakhshari-kashshaf', 'tafsir', 'الكشاف', 'Al-Kashshaf', 'الزمخشري', 'Al-Zamakhshari', null, 'ar', 'Classical work', null, 'referenced'),
  ('tabari-jami', 'tafsir', 'جامع البيان', 'Jami al-Bayan', 'الطبري', 'Al-Tabari', null, 'ar', 'Classical work', null, 'referenced'),
  ('ibn-ashur-tahrir', 'tafsir', 'التحرير والتنوير', 'Al-Tahrir wa al-Tanwir', 'ابن عاشور', 'Ibn Ashur', null, 'ar', 'Copyright to be confirmed', null, 'referenced'),
  ('ibn-anbari-insaf', 'grammar', 'الإنصاف في مسائل الخلاف', 'Al-Insaf fi Masa''il al-Khilaf', 'ابن الأنباري', 'Ibn al-Anbari', null, 'ar', 'Classical work', null, 'referenced'),
  ('bukhari-bad-al-wahy', 'hadith', 'صحيح البخاري — بدء الوحي', 'Sahih al-Bukhari — Beginning of Revelation', 'البخاري', 'Al-Bukhari', null, 'ar', 'Classical work', null, 'referenced')
on conflict (id) do nothing;
