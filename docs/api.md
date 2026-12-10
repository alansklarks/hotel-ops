# API (`/api/v1`)

JSON over HTTP on `127.0.0.1`. Authenticate with `Authorization: Bearer <token>`
from `POST /auth/login`. Errors return `{timestamp,status,error,message,path[,fieldErrors]}`.
Money is decimal; dates are ISO (`YYYY-MM-DD`), timestamps ISO-8601 UTC.

## Auth & users

| Endpoint | Notes |
|---|---|
| `POST /auth/login` `{username,password}` | → `{token,username,displayName,role}` |
| `POST /auth/logout`, `GET /auth/me` | Stateless token discard / current user |
| `GET/POST/PUT/DELETE /users`, `GET /users/roles` | **Admin only** |

## Hotel configuration

`GET/PUT /hotel` · `GET/POST/PUT/DELETE /floors` · `GET/POST/PUT/DELETE /room-types`
· `GET/PUT /settings` (key/value map). Writes: ADMIN/MANAGER.

## Rooms, guests

`GET /rooms?floorId&roomTypeId&status&includeArchived` · `GET /rooms/{id}` ·
`POST/PUT /rooms/{id}` · `DELETE` = archive · `POST /rooms/{id}/restore` ·
`POST /rooms/{id}/out-of-service?value=` · `GET /rooms/{id}/history` ·
`GET /rooms/{id}/availability?from&to`.
`GET /guests?q=` (name/email search) · `GET/POST/PUT /guests` · `GET /guests/{id}/history`.

## Reservations & calendar

`GET /reservations?status&guestId&from&to` · `GET /reservations/{id}` ·
`POST /reservations` (409 on overlap/capacity/blocked room) ·
`PUT /reservations/{id}` · `POST /reservations/{id}/cancel` ·
`POST /reservations/{id}/assign-room {roomIds[]|roomId}` ·
`PUT /reservations/{id}/move {checkInDate,checkOutDate,roomId}` (calendar drag/resize, transactional) ·
`GET /calendar/events?from&to&roomTypeId&status`, `GET /calendar/rooms`,
`GET /calendar/availability?from&to`.

Overlap rule: `newIn < existingOut && newOut > existingIn` over blocking
statuses (PENDING/CONFIRMED/CHECKED_IN) + active stays + maintenance blocks.

## Stays (front desk)

`POST /stays/check-in {reservationId,roomId?,occupants?}` (409 if room not
inspected/ready or blocked) · `POST /stays/walk-in` ·
`POST /stays/{id}/check-out {extraCharges,extraDescription,finalPaymentAmount,finalPaymentMethod,reference}`
→ generates invoice + housekeeping task · `POST /stays/{id}/change-room` ·
`GET /stays?status=`, `GET /stays/{id}`.

## Operations & finance

Housekeeping: `GET/POST /housekeeping/tasks`, `PUT /housekeeping/tasks/{id}`,
`POST .../{id}/start|complete|inspect`.
Maintenance: `GET/POST /maintenance/tasks`, `PUT /maintenance/tasks/{id}`,
`GET /maintenance/tasks/blocks`.
Payments: `GET/POST /payments`, `GET /payments/{id}`, `POST /payments/{id}/refund`.
Invoices: `GET /invoices`, `GET /invoices/{id}`, `GET|POST /invoices/{id}/pdf`,
`POST /reservations/{id}/invoice`.
Employees: `GET/POST/PUT/DELETE /employees` (DELETE deactivates).
Notifications: `GET /notifications?unreadOnly=`, `POST /notifications/{id}/read`, `POST /notifications/read-all`.
Audit (ADMIN/MANAGER): `GET /audit-logs?limit=`.

## Dashboard, reports, system

`GET /dashboard/summary|arrivals|departures|occupancy?days=` ·
`GET /reports/occupancy|revenue|arrivals-departures|outstanding|cancellations|room-utilization|maintenance-expenses` ·
`GET /reports/export.csv`, `GET /reports/export.pdf` ·
`GET /system/health` (public), `GET /system/status|version`,
`POST /system/backup`, `GET /system/backups`, `POST /system/restore {fileName}` (Admin).
