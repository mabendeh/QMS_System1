# The Awakening / الصحوة

A bilingual (Arabic and English) 3D game about noticing how you see, choose and believe. World 1, *The Sleeping Human*, is complete and playable. Worlds 2 to 12 are designed but not built, and the game says so.

- What is done and what isn't: [docs/CHECKLIST.md](docs/CHECKLIST.md)
- What to do next: [docs/BACKLOG.md](docs/BACKLOG.md)
- Vision and architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- The twelve worlds and the bar each must clear: [docs/JOURNEY.md](docs/JOURNEY.md)
- Look, sound and language: [docs/DESIGN.md](docs/DESIGN.md)

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

Nothing else is needed. Without a database, the whole game runs and saves in the browser. `npm run build:preview` writes the game as one file, `dist-preview/index.html`, which opens without a server.

## Connect accounts and the admin dashboard

1. Use a Supabase project. Everything lives in its own schema, `awakening`, so it can share a project with another app.
2. Run `supabase/migrations/20261223000001_awakening.sql`.
3. In Project Settings > API > Exposed schemas, add `awakening`.
4. In Authentication > URL Configuration, allow `https://YOUR-SITE/api/auth/callback`.
5. Set `NEXT_PUBLIC_AWAKENING_SUPABASE_URL` and `NEXT_PUBLIC_AWAKENING_SUPABASE_KEY` (the publishable key), then rebuild. The app never needs the service-role key.
6. Create an account in the app, then make it the first administrator in the SQL editor:
   ```sql
   update awakening.profiles set role = 'admin'
   where id = (select id from auth.users where email = 'you@example.com');
   ```
   Every later role is given at `/en/admin?tab=people`.

To deploy on Vercel, set the project's root directory to `the-awakening`.

## Check it

| Command | What it proves |
| --- | --- |
| `npm run typecheck`, `npm run lint`, `npm test` | Types, style, game logic, and that every line exists in both languages and every claim has a source and limits |
| `DATABASE_URL=… npm run test:db` | The database's privacy and role rules, on a throwaway PostgreSQL |
| `BASE=… npm run test:e2e` | Four complete playthroughs (both languages, desktop and phone) plus the 3D city, with accessibility and layout checked at every step |
| `BASE=… DATABASE_URL=… npm run test:accounts` | Accounts, sync, backup consent, erasing, and every admin tab, on a disposable local Supabase |

The last two need the app running and Playwright installed.
