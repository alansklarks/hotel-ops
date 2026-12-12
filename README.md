# Hotel Management System

A standalone desktop Hotel Management System: **Java 21 + Spring Boot** backend
(business logic, REST API, SQLite), **React + TypeScript** frontend rendered in a
**JavaFX WebView**, a native **system-tray** interface and a native **settings
window** — no separately installed web server, Java runtime or browser required.

See `docs/` for architecture, database, API and deployment details.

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

## Screenshots

Every page and dialog in both themes, generated from the seeded demo hotel with
`npm run screenshots` (see [scripts/screenshots.mjs](scripts/screenshots.mjs)).
Click an image to open the full-size PNG.

Regenerate after UI changes:

```bash
npm install
npx playwright install chromium
npm run screenshots          # temporary backend + Vite, writes docs/screenshots/
# or capture an already running instance:
npm run screenshots -- --base-url http://127.0.0.1:5173
```

The jar at `backend/target/hotel-management.jar` must exist before the
self-contained run (`bash scripts/build-backend.sh --skip-tests`); it is started
with a temporary data directory and seeded demo data, so the real database is
never touched.

<details>
<summary><strong>Pages (20, light &amp; dark)</strong></summary>

| Light mode | Dark mode |
|---|---|
| <img src="docs/screenshots/light/login.png" width="460" alt="Login (light)"> | <img src="docs/screenshots/dark/login.png" width="460" alt="Login (dark)"> |
| <img src="docs/screenshots/light/dashboard.png" width="460" alt="Dashboard (light)"> | <img src="docs/screenshots/dark/dashboard.png" width="460" alt="Dashboard (dark)"> |
| <img src="docs/screenshots/light/reservations.png" width="460" alt="Reservations (light)"> | <img src="docs/screenshots/dark/reservations.png" width="460" alt="Reservations (dark)"> |
| <img src="docs/screenshots/light/calendar.png" width="460" alt="Calendar (light)"> | <img src="docs/screenshots/dark/calendar.png" width="460" alt="Calendar (dark)"> |
| <img src="docs/screenshots/light/rooms.png" width="460" alt="Rooms (light)"> | <img src="docs/screenshots/dark/rooms.png" width="460" alt="Rooms (dark)"> |
| <img src="docs/screenshots/light/room-detail.png" width="460" alt="Room detail (light)"> | <img src="docs/screenshots/dark/room-detail.png" width="460" alt="Room detail (dark)"> |
| <img src="docs/screenshots/light/guests.png" width="460" alt="Guests (light)"> | <img src="docs/screenshots/dark/guests.png" width="460" alt="Guests (dark)"> |
| <img src="docs/screenshots/light/guest-detail.png" width="460" alt="Guest detail (light)"> | <img src="docs/screenshots/dark/guest-detail.png" width="460" alt="Guest detail (dark)"> |
| <img src="docs/screenshots/light/front-desk-check-in.png" width="460" alt="Front desk — check-in (light)"> | <img src="docs/screenshots/dark/front-desk-check-in.png" width="460" alt="Front desk — check-in (dark)"> |
| <img src="docs/screenshots/light/front-desk-check-out.png" width="460" alt="Front desk — check-out (light)"> | <img src="docs/screenshots/dark/front-desk-check-out.png" width="460" alt="Front desk — check-out (dark)"> |
| <img src="docs/screenshots/light/housekeeping.png" width="460" alt="Housekeeping (light)"> | <img src="docs/screenshots/dark/housekeeping.png" width="460" alt="Housekeeping (dark)"> |
| <img src="docs/screenshots/light/maintenance.png" width="460" alt="Maintenance (light)"> | <img src="docs/screenshots/dark/maintenance.png" width="460" alt="Maintenance (dark)"> |
| <img src="docs/screenshots/light/payments.png" width="460" alt="Payments (light)"> | <img src="docs/screenshots/dark/payments.png" width="460" alt="Payments (dark)"> |
| <img src="docs/screenshots/light/invoices.png" width="460" alt="Invoices (light)"> | <img src="docs/screenshots/dark/invoices.png" width="460" alt="Invoices (dark)"> |
| <img src="docs/screenshots/light/reports.png" width="460" alt="Reports (light)"> | <img src="docs/screenshots/dark/reports.png" width="460" alt="Reports (dark)"> |
| <img src="docs/screenshots/light/settings-hotel.png" width="460" alt="Settings — Hotel (light)"> | <img src="docs/screenshots/dark/settings-hotel.png" width="460" alt="Settings — Hotel (dark)"> |
| <img src="docs/screenshots/light/settings-inventory.png" width="460" alt="Settings — Inventory (light)"> | <img src="docs/screenshots/dark/settings-inventory.png" width="460" alt="Settings — Inventory (dark)"> |
| <img src="docs/screenshots/light/settings-users.png" width="460" alt="Settings — Users & Employees (light)"> | <img src="docs/screenshots/dark/settings-users.png" width="460" alt="Settings — Users & Employees (dark)"> |
| <img src="docs/screenshots/light/settings-system.png" width="460" alt="Settings — System & Backup (light)"> | <img src="docs/screenshots/dark/settings-system.png" width="460" alt="Settings — System & Backup (dark)"> |
| <img src="docs/screenshots/light/settings-audit.png" width="460" alt="Settings — Audit Log (light)"> | <img src="docs/screenshots/dark/settings-audit.png" width="460" alt="Settings — Audit Log (dark)"> |

</details>

<details>
<summary><strong>Dialogs (17, light &amp; dark)</strong></summary>

| Light mode | Dark mode |
|---|---|
| <img src="docs/screenshots/light/dialog-help-shortcuts.png" width="460" alt="Help & keyboard shortcuts (light)"> | <img src="docs/screenshots/dark/dialog-help-shortcuts.png" width="460" alt="Help & keyboard shortcuts (dark)"> |
| <img src="docs/screenshots/light/dialog-create-room.png" width="460" alt="Create room (light)"> | <img src="docs/screenshots/dark/dialog-create-room.png" width="460" alt="Create room (dark)"> |
| <img src="docs/screenshots/light/dialog-archive-room.png" width="460" alt="Archive room (confirm) (light)"> | <img src="docs/screenshots/dark/dialog-archive-room.png" width="460" alt="Archive room (confirm) (dark)"> |
| <img src="docs/screenshots/light/dialog-register-guest.png" width="460" alt="Register guest (light)"> | <img src="docs/screenshots/dark/dialog-register-guest.png" width="460" alt="Register guest (dark)"> |
| <img src="docs/screenshots/light/dialog-new-reservation.png" width="460" alt="New reservation (light)"> | <img src="docs/screenshots/dark/dialog-new-reservation.png" width="460" alt="New reservation (dark)"> |
| <img src="docs/screenshots/light/dialog-reservation-detail.png" width="460" alt="Reservation detail (light)"> | <img src="docs/screenshots/dark/dialog-reservation-detail.png" width="460" alt="Reservation detail (dark)"> |
| <img src="docs/screenshots/light/dialog-edit-reservation.png" width="460" alt="Edit reservation (light)"> | <img src="docs/screenshots/dark/dialog-edit-reservation.png" width="460" alt="Edit reservation (dark)"> |
| <img src="docs/screenshots/light/dialog-cancel-reservation.png" width="460" alt="Cancel reservation (confirm) (light)"> | <img src="docs/screenshots/dark/dialog-cancel-reservation.png" width="460" alt="Cancel reservation (confirm) (dark)"> |
| <img src="docs/screenshots/light/dialog-check-out.png" width="460" alt="Check out (light)"> | <img src="docs/screenshots/dark/dialog-check-out.png" width="460" alt="Check out (dark)"> |
| <img src="docs/screenshots/light/dialog-walk-in.png" width="460" alt="Walk-in guest (light)"> | <img src="docs/screenshots/dark/dialog-walk-in.png" width="460" alt="Walk-in guest (dark)"> |
| <img src="docs/screenshots/light/dialog-new-housekeeping-task.png" width="460" alt="New housekeeping task (light)"> | <img src="docs/screenshots/dark/dialog-new-housekeeping-task.png" width="460" alt="New housekeeping task (dark)"> |
| <img src="docs/screenshots/light/dialog-new-maintenance-request.png" width="460" alt="New maintenance request (light)"> | <img src="docs/screenshots/dark/dialog-new-maintenance-request.png" width="460" alt="New maintenance request (dark)"> |
| <img src="docs/screenshots/light/dialog-record-payment.png" width="460" alt="Record payment (light)"> | <img src="docs/screenshots/dark/dialog-record-payment.png" width="460" alt="Record payment (dark)"> |
| <img src="docs/screenshots/light/dialog-invoice.png" width="460" alt="Invoice detail (light)"> | <img src="docs/screenshots/dark/dialog-invoice.png" width="460" alt="Invoice detail (dark)"> |
| <img src="docs/screenshots/light/dialog-delete-floor.png" width="460" alt="Delete floor (confirm) (light)"> | <img src="docs/screenshots/dark/dialog-delete-floor.png" width="460" alt="Delete floor (confirm) (dark)"> |
| <img src="docs/screenshots/light/dialog-delete-user.png" width="460" alt="Delete user (confirm) (light)"> | <img src="docs/screenshots/dark/dialog-delete-user.png" width="460" alt="Delete user (confirm) (dark)"> |
| <img src="docs/screenshots/light/dialog-restore-database.png" width="460" alt="Restore database (confirm) (light)"> | <img src="docs/screenshots/dark/dialog-restore-database.png" width="460" alt="Restore database (confirm) (dark)"> |

</details>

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
scripts/    build-frontend.sh · build-backend.sh · package-app.sh (jpackage) · screenshots.mjs
docs/       architecture.md · database.md · api.md · deployment.md · screenshots/
assets/     application icon
```

Remaining work: the Windows/macOS installer builds, which must run on those
OSes via `scripts/package-app.sh`, and GUI tray/window tests that need a
display.
