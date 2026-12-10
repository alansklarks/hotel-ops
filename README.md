# Hotel Management System

A standalone desktop Hotel Management System: **Java 21 + Spring Boot** backend
(business logic, REST API, SQLite), **React + TypeScript** frontend rendered in a
**JavaFX WebView**, a native **system-tray** interface and a native **settings
window** — no separately installed web server, Java runtime or browser required.

Implements `PLAN.md` / `CHECKLIST.md` (phases 1–12). See `docs/` for architecture,
database, API and deployment details.

## Quick start

### Desktop application (recommended)

```bash
bash scripts/package-app.sh app-image   # Linux; use deb/dmg/exe/msi on the target OS
./dist-app/HotelManagement/bin/HotelManagement          # Windows: dist-app\HotelManagement\HotelManagement.exe
```

On first run the app creates the OS data directory (see below), seeds a demo
hotel ("Grand Hotel", rooms 101/102/103/201) and two local accounts:

| Username | Password | Role |
|---|---|---|
| `admin` | `admin123` | Administrator |
| `receptionist` | `reception123` | Receptionist |

Change these passwords after first login (Settings → Users & Employees).

### Developer / server mode

```bash
bash scripts/build-frontend.sh        # npm build -> backend static assets
bash scripts/build-backend.sh         # Maven wrapper, no system Maven needed
HOTEL_SERVER_PORT=18081 HOTEL_DATA_DIR=/tmp/hotel-dev \
  java -jar backend/target/hotel-management.jar --server-only
# API + UI at http://127.0.0.1:18081 (desktop mode defaults to port 18080,
# configurable in the native tray Settings window)
```

Frontend-only development with hot reload:

```bash
# terminal 1: backend in server mode on port 18081 with a scratch data dir
HOTEL_SERVER_PORT=18081 HOTEL_DATA_DIR=/tmp/hotel-dev \
  java -jar backend/target/hotel-management.jar --server-only
# terminal 2:
cd frontend && npm install && npm run dev   # http://127.0.0.1:5173 (proxies /api)
```

Requirements: JDK 21+ (Maven wrapper included), Node.js 18+.

## Daily workflow

Room setup → Guest registration → Reservation → Calendar assignment →
Guest check-in → Active stay → Payment / check-out (invoice generated) →
Housekeeping task created automatically → Cleaning → Inspection → Room available.

Key rules enforced **by the backend**:

- A room cannot have overlapping active reservations (check-out day is
  exclusive, so back-to-back stays are allowed); cancelled/no-show/checked-out
  bookings never block a room.
- Rates are price snapshots (`BigDecimal`, hotel tax rate applied server-side);
  later room-price changes don't rewrite history.
- Check-in requires an assigned room that is inspected/ready and not blocked
  by maintenance/out-of-service.
- Check-out generates an invoice, records final payments/extras, marks any
  outstanding balance and automatically creates a housekeeping task.
- Maintenance tasks with room blocking make the room unbookable until completed.

## Desktop behaviour

- Closing the main window minimizes to the **system tray** (configurable);
  **Exit Application** from the tray quits the backend cleanly.
- Tray menu: Open Dashboard, Quick Check-in/out, Today's Arrivals,
  Housekeeping, Settings, server status, Start at System Startup, Exit.
- The native **Settings** window (JavaFX, independent of React) configures
  server port (restart required), theme, minimize-to-tray, notifications,
  autostart; shows database location/status/size and version; and can create
  manual backups and open the logs/backups folders.
- Window size/position are remembered. If the tray is unavailable (headless),
  the app still runs normally.

## Data locations

Data is stored **outside** the installation directory, so updates never
overwrite the hotel database:

| OS | Directory |
|---|---|
| Linux | `~/.local/share/hotel-management/` (`database/…` via `hotel.db`, `backups/`, `logs/`) |
| Windows | `%APPDATA%/HotelManagement/` |
| macOS | `~/Library/Application Support/HotelManagement/` |

`HOTEL_DATA_DIR` / `HOTEL_BACKUP_DIR` override these locations (server mode).

## Backup & restore

- **Manual backup:** tray Settings → *Manual backup now*, or Settings →
  System & Backup (Admin), or `POST /api/v1/system/backup`. Backups use
  SQLite `VACUUM INTO` (consistent snapshot) into the backups directory.
- **Restore:** choose a backup in Settings → System & Backup → *Stage restore*.
  The file is staged as `hotel.db.restore-pending` and applied at the next
  startup before the database opens; nothing is overwritten while running.

## Reports & exports

Dashboard (occupancy, arrivals/departures, cleaning/maintenance load,
outstanding payments), Reports page (daily/monthly revenue, ADR, RevPAR,
room utilization, cancellation rate, outstanding balances, maintenance
expenses) with **CSV and PDF export**, and per-invoice **PDF download**.

## Security

- Server binds to `127.0.0.1` by default; CORS restricted to local origins.
- Stateless HMAC bearer tokens; passwords hashed with BCrypt (cost 12).
- Roles: `ADMIN`, `MANAGER`, `RECEPTIONIST`, `HOUSEKEEPING`, `MAINTENANCE`,
  `ACCOUNTANT` enforced on the backend (e.g. users/backup = Admin only,
  room creation = Admin/Manager, receptionists run the front desk).
- Important actions are written to the audit log (Settings → Audit Log).
- Set a strong `HOTEL_AUTH_SECRET` for any non-default deployment.

## Testing

```bash
cd backend && ./mvnw test        # 12 tests: auth/RBAC, conflicts, concurrency,
                                 # stay lifecycle, payments/refunds, maintenance
                                 # blocks, backup/restore, calendar move, desktop prefs
cd frontend && npm test          # Vitest unit tests
```

## Project layout

```
backend/    Spring Boot + JavaFX desktop shell (fat jar, Flyway/SQLite)
frontend/   React + TypeScript + Vite + Tailwind (shadcn-style components)
scripts/    build-frontend.sh · build-backend.sh · package-app.sh (jpackage)
docs/       architecture.md · database.md · api.md · deployment.md
assets/     application icon
```

See `PLAN.md` for the full specification and `CHECKLIST.md` for the
implementation checklist (remaining unchecked items are the Windows/macOS
installer builds, which must run on those OSes via `scripts/package-app.sh`,
and GUI tray/window tests that need a display).
