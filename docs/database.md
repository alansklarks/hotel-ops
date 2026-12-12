# Database (SQLite + Flyway)

Single-file SQLite database (`hotel.db` in the OS data directory), schema owned
by Flyway migration `V1__init.sql`; Hibernate `ddl-auto: none` (SQLite type
reporting — INTEGER/REAL vs BIGINT/DECIMAL — makes `validate` produce false
failures, so Flyway is the schema source of truth).

## Tables

`hotels`, `hotel_settings` (key/value, unique per hotel), `floors`,
`room_types`, `rooms`, `guests`, `reservations`, `reservation_rooms`,
`reservation_guests`, `stays`, `payments`, `invoices`, `invoice_items`,
`housekeeping_tasks`, `maintenance_tasks`, `room_blocks`, `employees`,
`users`, `roles`, `role_permissions`, `audit_logs`, `notifications`.

Every hotel-scoped entity carries `hotel_id` for future multi-property support.
Primary keys are stable `INTEGER` identities (rowid-backed, auto-generated).
Foreign keys and indexes cover the hot paths (reservation dates/status/guest,
payments by reservation, housekeeping/maintenance by room/status).
Monetary columns are `REAL` in SQLite storage affinity but all arithmetic is
done with Java `BigDecimal` (scale 2) — never floating point for money.

`roles` / `role_permissions` are seeded by the migration (ADMIN, MANAGER,
RECEPTIONIST, HOUSEKEEPING, MAINTENANCE, ACCOUNTANT).

## Connection settings

WAL journal mode, `busy_timeout=5000`, `foreign_keys=ON`, small pool (4) —
suited to a single-process desktop app with occasional concurrent requests.

## Backup & restore

- Backup: `VACUUM INTO '<backupDir>/hotel-backup-<timestamp>.db'`
  (transactionally consistent; never a raw copy of a live DB).
- Restore: the chosen file is staged as `hotel.db.restore-pending`; on the
  next startup `HotelApplication.main` replaces `hotel.db` **before** Spring,
  Flyway or JPA open it.

## Migrations

Add `V3__*.sql`, `V4__*.sql`, … under `backend/src/main/resources/db/migration/`
(`V2__user_startup_page.sql` added `users.startup_page`, the per-user landing
page after login, default `/dashboard`).
Never edit an applied migration. The schema is deliberately portable
(no SQLite-only types beyond affinity) so a future PostgreSQL server mode only
needs dialect/migration changes, not business-logic rewrites.
