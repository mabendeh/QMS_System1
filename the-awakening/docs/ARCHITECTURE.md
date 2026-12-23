# Vision and architecture

## Vision

The game never tells a player that they are awake. It gives them an experience, asks what happened, and only then shows the evidence and its limits. Four rules follow, and each one shapes the code:

1. **Live it before it is explained.** In each of the six experiment places the evidence page comes last.
2. **Never overclaim.** A claim needs a source, a category from A to D, and stated limits. Tests fail without them.
3. **The player's words belong to the player.** They leave the browser only if the player signs in and switches backup on.
4. **Reward curiosity, not agreement or disclosure.** Discoveries come from looking, reading limits and returning. None comes from writing more or from giving the "right" opinion.

## Shape

```
src/content   words, claims, sources, worlds      data only, always {en, ar}
src/engine    experiments, progress, access       pure functions, unit tested
src/game      3D city, sound, stages, pages       React, no framework or server
src/app       routes, sign-in, admin              Next.js
src/admin     admin actions and forms             server-checked
supabase      schema, rules, tests                PostgreSQL row level security
```

`src/game` receives its links and data through a small `Platform` object, so the same game runs in Next.js and as a single HTML file.

## Decisions

| Decision | Why | Cost |
| --- | --- | --- |
| A separate app beside `al-lisan` | That app is live, and nothing in it had to change | Some setup is repeated |
| Playable without a database | No failure of ours can take a player's journey away | Built-in text and database edits must be merged |
| One 3D city driven by one number, `dawn` | Progress is felt in the place itself, not in a score bar | New worlds need scenes of their own |
| Generated sound, no audio files | Loads at once and changes with the player | Less rich than a composed score |
| Edits are stored per line, over the text in code | Text can be fixed without a release, and the original is always there | Keys include list positions, so reordering a list in code means checking its edits |
| No service-role key | A leak of the app's settings exposes nothing private | The first administrator is made by SQL |

## Privacy and security

- `journeys` and `entries` have one rule each: the owner. No staff role has any access to them through the app. Someone with direct database access still could read a backup, as with any hosted database; end-to-end encryption is in the backlog.
- The admin overview is a function that returns counts only.
- Each admin action checks the role in the server action and again in the database.
- A new claim stays hidden until a reviewer approves it. Editing an approved claim reopens it.
- Publishing in the dashboard cannot open an unbuilt world. That comes from code.
- Turning backup off deletes the account's copy, and later syncs keep it deleted.

## Plans

Explorer (free), Traveller, Family, Institution and Research library exist in the database, with seats and group access. `src/engine/access.ts` is the only place that decides who may enter a world. World 1, the evidence, the method page, the journal, exporting and erasing are always free. No payment provider is connected. An administrator can give one person a year of access by hand.
