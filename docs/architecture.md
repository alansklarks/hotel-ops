# Architecture

Modular monolith, three layers in one process (desktop) or server-only mode:

```
JavaFX DesktopApplication ──starts──> Spring Boot (embedded Tomcat, 127.0.0.1)
  │  WebView loads React SPA              │  REST /api/v1 (JSON, Bearer token)
  │  AWT SystemTray (TrayManager)         │  Modules: hotel, rooms, guests,
  │  Native SettingsWindow                │  reservations, stays, housekeeping,
  └───────────────────────────────────────┘  maintenance, payments, dashboard,
                                             calendar, reports, users, system
                                                     │
                                              SQLite via JPA/Flyway
```

## Rules that shape the code

- **Backend owns all business rules.** Availability/conflict checks, pricing
  (`BigDecimal`), check-in readiness, payment status and room-status derivation
  live in Java services; the React calendar never enforces conflicts and every
  drag/resize is re-validated through `PUT /reservations/{id}/move`.
- **JavaFX ⇄ React are loosely coupled.** The desktop shell only manages
  lifecycle (window, tray, settings, WebView host, startup/shutdown). React
  talks to Spring over HTTP. The backend has no JavaFX dependency in its
  business modules and runs standalone (`--server-only`).
- **Reservations ≠ stays.** A reservation is the booking agreement; a stay is
  actual occupancy created at check-in and completed at check-out.
- **Room status is derived** (`RoomService.effectiveStatus`): maintenance
  blocks/tasks → out-of-service → active stays → housekeeping state →
  reservations covering today. A stored status column exists but is never the
  source of truth.
- **Concurrency:** reservation create/update/cancel and check-in run their
  check-and-insert inside a process lock + transaction template, so two
  simultaneous clients in this single-process app cannot both book the same
  room/dates on SQLite. Transactions wrap reservation/payment operations.

## Modules (`backend/src/main/java/com/hotel`)

| Module | Responsibility |
|---|---|
| `desktop/` | JavaFX shell: `DesktopLauncher` (plain main for fat-jar/jpackage), `DesktopApplication`, `TrayManager`, `SettingsWindow`, `DesktopSettings` (Preferences + OS data dir), `AutostartManager` |
| `config/` | Security config, CORS + SPA resource serving, first-run seeding (`DataInitializer`) |
| `security/` | HMAC bearer token service + filter, current-user helper |
| `common/` | `BaseEntity`, enums, `ApiException`/global error handler, audit service/controller |
| `modules/hotel` | Hotel profile, floors, room types, key/value hotel settings, hotel context |
| `modules/rooms` | Room CRUD/archive, derived status, availability & history endpoints |
| `modules/guests` | Guest profiles, search, history (reservations/stays/payments) |
| `modules/reservations` | Pricing, overlap rules, create/move/cancel/assign |
| `modules/stays` | Check-in/out, walk-in, room change, auto housekeeping + invoice |
| `modules/housekeeping` | Task lifecycle pending→cleaning→clean→inspected |
| `modules/maintenance` | Tasks + room blocks; completion releases the room |
| `modules/payments` | Payments/refunds, invoices + items, minimal PDF writer |
| `modules/dashboard`, `calendar`, `reports` | Operational aggregates, calendar feeds, ADR/RevPAR, CSV/PDF export |
| `modules/users`, `employees`, `notifications`, `system` | Auth/users/roles, employees, in-app notifications, health/version/backup |

## Lifecycle

Startup: resolve OS data dir → apply staged restore (if any) → Flyway migrate →
Hibernate → seed defaults → start Tomcat on localhost → (desktop) tray + window →
WebView loads SPA after `/system/health` succeeds.
Shutdown (tray Exit): stop accepting requests (graceful Tomcat), flush/close
JPA + pool, remove tray icon, exit. Closing the window hides to tray instead.

## Frontend (`frontend/src`)

React 18 + Vite + Tailwind 4, React Router, TanStack Query (server state),
Zustand (auth/theme/toasts), React Hook Form + Zod, FullCalendar
(resource-timeline room calendar with backend-validated drag/resize), Recharts,
Lucide icons. Pages: Login, Dashboard, Rooms(+detail), Guests(+detail),
Reservations, Calendar, Front Desk (check-in/out/walk-in), Housekeeping,
Maintenance, Payments & Invoices, Reports, Settings (incl. users, employees,
backup/restore, audit log). Global search (Ctrl+K), keyboard shortcuts,
light/dark themes, in-app notifications.
