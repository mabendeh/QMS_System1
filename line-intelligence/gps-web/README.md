# GPS Scorecard – company website

One small Node.js server (no add-on packages) that serves the GPS Scorecard app to the whole company,
with **one shared database** and **server-checked logins**. Same screens as the app.

| Who | Can change |
|---|---|
| Global CI Director | everything (continents, regions, plants, logins, settings) |
| Regional Manager | plants, action items, approvals, regions and logins **in their own region(s)** |
| CI Manager / Pillar Lead | action items of **their own plant**, their own profile and password |

The server checks every change against these rules; anything else is refused and logged.

## Run it (IT)

Needs **Node.js 18 or newer** (nodejs.org). Nothing to install with npm.

```bash
node server.js                       # real workspace  -> http://<server>:8080
GPS_DEMO=1 PORT=8081 node server.js  # demo company (48 plants, password demo123) -> :8081
```
Windows: double-click `start-windows.bat` (or `start-demo-windows.bat`).
Docker: `docker build -t gps-scorecard . && docker run -d -p 8080:8080 -v gps-data:/data gps-scorecard`

First visit to the real workspace: the CI lead fills in the **Welcome** form → that creates the
Global CI Director login. Every other login is created inside the app (Regions & plants / Users & logins).

### Settings (environment variables)
| Variable | Default | |
|---|---|---|
| `PORT` | 8080 | port to listen on |
| `HOST` | 0.0.0.0 | bind address (`127.0.0.1` when behind a reverse proxy on the same machine) |
| `DATA_DIR` | ./data | where the data file and daily backups are kept |
| `GPS_DEMO` | 0 | `1` = demo company, separate data file |
| `SECURE_COOKIE` | 0 | set `1` when users reach it over **HTTPS** (recommended) |
| `SESSION_HOURS` | 12 | sign-in lasts this long without activity |

### Production checklist
1. **HTTPS**: put it behind IIS (URL Rewrite + ARR), nginx, or Azure App Service / Front Door, and set `SECURE_COOKIE=1`.
2. **Keep it running**: Windows → NSSM or a Scheduled Task "at startup"; Linux → systemd; or Docker / Azure App Service.
3. **Backups**: `DATA_DIR/gps-data.json` is the whole database; the server also keeps a dated copy per day
   in `DATA_DIR/backups` (last 60). Include `DATA_DIR` in the normal server backup.
4. **Network**: internal only (intranet / VPN) unless the company decides otherwise.
5. Optional: the map weather and city search call open-meteo.com from the user's browser (coordinates only).
   Turn weather off in Settings if outbound calls are not allowed.

### API (for reference)
`GET /api/health` · `GET /api/state` · `POST /api/login` · `POST /api/logout` · `POST /api/setup` (first Director only) ·
`POST /api/init` (first start only) · `PUT /api/patch` (changed records only; permission-checked).

### Security notes
- Passwords: the browser sends the password once at sign-in over the connection; the server stores only an
  scrypt key of a salted hash. No password data is ever sent to browsers.
- Session cookie: random 256-bit token, HttpOnly, SameSite=Strict (Secure with `SECURE_COOKIE=1`).
- 8 wrong passwords for a username from one address → 15-minute lock-out.
- Every signed-in person can **read** the scorecard data (it is a company-wide scorecard); writes are limited as above.

## Update the pages
The pages in `public/` are built from the app (`../gps-app`):
```bash
python3 -I ../gps-app/build_app.py --server --live <GPS_Bronze_Level_Tracker.xlsx> <world_paths.json>   # public/index.html
python3 -I ../gps-app/build_app.py --server        <GPS_Bronze_Level_Tracker.xlsx> <world_paths.json>   # public/demo.html
```
Tests: `node test_web.js demo` and `node test_web.js live` (Playwright).
