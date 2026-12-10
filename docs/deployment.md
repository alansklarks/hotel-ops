# Build & Deployment

## Prerequisites

- JDK 21+ with `jpackage` (Maven wrapper in `backend/` fetches Maven itself)
- Node.js 18+ / npm
- Linux `deb` builds additionally need `fakeroot` + `dpkg` on the build machine

## Build pipeline

```bash
bash scripts/build-frontend.sh   # npm run build -> copies dist/ into backend static resources
bash scripts/build-backend.sh    # ./mvnw package -> target/hotel-management.jar (fat jar)
bash scripts/package-app.sh app-image
```

The fat jar's `Start-Class` is `com.hotel.desktop.DesktopLauncher`, so
`java -jar hotel-management.jar` starts the desktop app and
`java -jar hotel-management.jar --server-only` runs just the API/UI server.

## Packaging per OS (`scripts/package-app.sh <type>`)

| Type | OS | Notes |
|---|---|---|
| `app-image` | any | Directory bundle with bundled JRE + JavaFX; verified on Linux |
| `deb` | Linux | Needs `fakeroot` on build host |
| `rpm` | Linux | Needs `rpmbuild` |
| `dmg` | macOS | Must run on macOS; then codesign/notarize for distribution |
| `exe` / `msi` | Windows | Must run on Windows |

Verified here: the Linux `app-image` builds and runs (server mode smoke-tested:
health, login, SPA) — `dist-app/HotelManagement/bin/HotelManagement --server-only`.

The script stages only the platform JavaFX jars onto the module path and links
the modules the app needs (`javafx.controls/web`, `java.desktop` for tray/AWT,
`java.naming`, `java.security.jgss`, …) into a custom runtime image, so users
never install Java.

## Installation layout & data separation

- Program files: install dir / app-image (read-only is fine).
- User data (SQLite DB, backups, logs, desktop prefs): OS data dir —
  Linux `~/.local/share/hotel-management/`, Windows
  `%APPDATA%/HotelManagement/`, macOS
  `~/Library/Application Support/HotelManagement/`.
  Override with `HOTEL_DATA_DIR` / `HOTEL_BACKUP_DIR`.
- Because data lives outside the install dir, updates/reinstalls never touch
  the hotel database. Back up `hotel.db` (or use in-app backup) before upgrades.

## Server-only / future remote mode

`HOTEL_SERVER_PORT` (default 8080), `HOTEL_SERVER_ADDRESS` (default
`127.0.0.1` — keep localhost binding unless you add TLS/reverse proxy),
`HOTEL_AUTH_SECRET` (required strong secret outside local dev). The same
REST API can later be served centrally with PostgreSQL; business logic does
not depend on JavaFX or SQLite specifics beyond the migration dialect.
