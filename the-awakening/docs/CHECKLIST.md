# Development checklist

Last updated 23 December 2026. A tick means built **and** tested in this repository.

## Foundation
- [x] Audit of the existing repository; nothing in `al-lisan` or the Python files was changed
- [x] Vision, architecture, journey map, design system
- [x] Arabic and English, right-to-left and left-to-right
- [x] Works on phone and desktop sizes, by keyboard, with reduced motion, without 3D
- [x] Automated WCAG A/AA checks on every screen (automated checks do not find everything)
- [ ] Tested with real screen readers and on real phones
- [ ] Arabic read by an independent native editor

## World 1
- [x] Opening scene, 3D city, three hidden discoveries
- [x] Four experiments, belief archive, dilemmas, evidence riddles, seven-day field experiment, finale
- [x] Moments of realization, private journal, discoveries
- [ ] Watched real people play it
- [ ] Recorded voice and composed music
- [ ] Filmed or generated cinematics (the slots and captions support exist; there are no videos)

## Evidence
- [x] 15 claims and 20 sources, each with category, limits and how it was checked
- [x] Searchable library, review workflow, retiring claims
- [ ] **Full text of each source read by an expert.** Sources were checked through search results only: records, abstracts or secondary accounts, as each one states

## Accounts and administration
- [x] Accounts, sync, opt-in backup, export, erase
- [x] Admin: counts, worlds, text and translation, research review, media register, people and roles
- [x] Tested on a local copy of the real auth and data servers
- [ ] Connected to a live Supabase project
- [ ] Password reset and email confirmation tested with real email
- [ ] Deleting the account itself (erasing deletes the journey, not the login)
- [ ] Uploading media files (today: links to hosted files)
- [ ] Editing dilemmas, experiments and quizzes as structures (their text can be edited)
- [ ] Performance tracking in the dashboard

## Business
- [x] Plans, groups, seats and access rules in the database
- [ ] Payments
- [ ] Screens for family and institution groups

## Worlds 2 to 12
- [x] Core idea of each, and the bar for opening one
- [ ] Built: none
