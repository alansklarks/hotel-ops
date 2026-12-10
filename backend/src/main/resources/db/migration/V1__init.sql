-- Hotel Management System schema (SQLite)
-- Flyway manages all schema changes; Hibernate validates mappings against it.

CREATE TABLE hotels (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    address     TEXT,
    phone       TEXT,
    email       TEXT,
    timezone    TEXT NOT NULL DEFAULT 'UTC',
    currency    TEXT NOT NULL DEFAULT 'USD',
    tax_rate    REAL NOT NULL DEFAULT 0,
    created_at  TIMESTAMP,
    updated_at  TIMESTAMP
);

CREATE TABLE hotel_settings (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id     INTEGER NOT NULL REFERENCES hotels(id),
    setting_key  TEXT NOT NULL,
    setting_value TEXT,
    UNIQUE (hotel_id, setting_key)
);

CREATE TABLE floors (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id   INTEGER NOT NULL REFERENCES hotels(id),
    name       TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE room_types (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id      INTEGER NOT NULL REFERENCES hotels(id),
    name          TEXT NOT NULL,
    code          TEXT,
    description   TEXT,
    max_occupancy INTEGER NOT NULL DEFAULT 2,
    base_rate     REAL NOT NULL DEFAULT 0,
    amenities     TEXT
);

CREATE TABLE rooms (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id          INTEGER NOT NULL REFERENCES hotels(id),
    floor_id          INTEGER REFERENCES floors(id),
    room_type_id      INTEGER REFERENCES room_types(id),
    room_number       TEXT NOT NULL,
    name              TEXT,
    max_occupancy     INTEGER NOT NULL DEFAULT 2,
    bed_config        TEXT,
    description       TEXT,
    amenities         TEXT,
    base_rate         REAL NOT NULL DEFAULT 0,
    status            TEXT NOT NULL DEFAULT 'AVAILABLE',
    housekeeping_status TEXT NOT NULL DEFAULT 'INSPECTED',
    out_of_service    BOOLEAN NOT NULL DEFAULT 0,
    archived          BOOLEAN NOT NULL DEFAULT 0,
    created_at        TIMESTAMP,
    updated_at        TIMESTAMP
);
CREATE INDEX idx_rooms_hotel ON rooms(hotel_id);
CREATE INDEX idx_rooms_floor ON rooms(floor_id);
CREATE INDEX idx_rooms_type  ON rooms(room_type_id);

CREATE TABLE guests (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id           INTEGER NOT NULL REFERENCES hotels(id),
    first_name         TEXT NOT NULL,
    last_name          TEXT NOT NULL,
    email              TEXT,
    phone              TEXT,
    country            TEXT,
    address            TEXT,
    id_document_type   TEXT,
    id_document_number TEXT,
    date_of_birth      DATE,
    notes              TEXT,
    preferences        TEXT,
    created_at         TIMESTAMP,
    updated_at         TIMESTAMP
);
CREATE INDEX idx_guests_hotel ON guests(hotel_id);
CREATE INDEX idx_guests_name  ON guests(last_name, first_name);
CREATE INDEX idx_guests_email ON guests(email);

CREATE TABLE reservations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id        INTEGER NOT NULL REFERENCES hotels(id),
    guest_id        INTEGER NOT NULL REFERENCES guests(id),
    check_in_date   DATE NOT NULL,
    check_out_date  DATE NOT NULL,
    adults          INTEGER NOT NULL DEFAULT 1,
    children        INTEGER NOT NULL DEFAULT 0,
    nights          INTEGER NOT NULL DEFAULT 1,
    rate_per_night  REAL NOT NULL DEFAULT 0,
    discount        REAL NOT NULL DEFAULT 0,
    tax_amount      REAL NOT NULL DEFAULT 0,
    total_amount    REAL NOT NULL DEFAULT 0,
    deposit_amount  REAL NOT NULL DEFAULT 0,
    currency        TEXT NOT NULL DEFAULT 'USD',
    status          TEXT NOT NULL DEFAULT 'CONFIRMED',
    payment_status  TEXT NOT NULL DEFAULT 'UNPAID',
    booking_source  TEXT,
    special_requests TEXT,
    internal_notes  TEXT,
    created_by      TEXT,
    created_at      TIMESTAMP,
    updated_at      TIMESTAMP,
    CHECK (check_out_date > check_in_date)
);
CREATE INDEX idx_res_hotel ON reservations(hotel_id);
CREATE INDEX idx_res_guest ON reservations(guest_id);
CREATE INDEX idx_res_dates ON reservations(check_in_date, check_out_date);
CREATE INDEX idx_res_status ON reservations(status);

CREATE TABLE reservation_rooms (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
    room_id       INTEGER NOT NULL REFERENCES rooms(id),
    UNIQUE (reservation_id, room_id)
);
CREATE INDEX idx_rr_room ON reservation_rooms(room_id);

CREATE TABLE reservation_guests (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    reservation_id INTEGER NOT NULL REFERENCES reservations(id) ON DELETE CASCADE,
    guest_id      INTEGER NOT NULL REFERENCES guests(id),
    UNIQUE (reservation_id, guest_id)
);

CREATE TABLE stays (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    reservation_id      INTEGER REFERENCES reservations(id),
    guest_id            INTEGER NOT NULL REFERENCES guests(id),
    room_id             INTEGER NOT NULL REFERENCES rooms(id),
    actual_check_in     TIMESTAMP NOT NULL,
    expected_check_out  DATE NOT NULL,
    actual_check_out    TIMESTAMP,
    occupants           INTEGER NOT NULL DEFAULT 1,
    extra_charges       REAL NOT NULL DEFAULT 0,
    final_amount        REAL,
    outstanding_balance REAL,
    status              TEXT NOT NULL DEFAULT 'ACTIVE',
    created_at          TIMESTAMP,
    updated_at          TIMESTAMP
);
CREATE INDEX idx_stays_room ON stays(room_id);
CREATE INDEX idx_stays_status ON stays(status);

CREATE TABLE employees (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id   INTEGER NOT NULL REFERENCES hotels(id),
    first_name TEXT NOT NULL,
    last_name  TEXT NOT NULL,
    email      TEXT,
    phone      TEXT,
    role       TEXT,
    active     BOOLEAN NOT NULL DEFAULT 1,
    created_at TIMESTAMP
);

CREATE TABLE housekeeping_tasks (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id         INTEGER NOT NULL REFERENCES hotels(id),
    room_id          INTEGER NOT NULL REFERENCES rooms(id),
    stay_id          INTEGER REFERENCES stays(id),
    employee_id      INTEGER REFERENCES employees(id),
    assigned_to      TEXT,
    task_type        TEXT NOT NULL DEFAULT 'STANDARD_CLEANING',
    priority         TEXT NOT NULL DEFAULT 'NORMAL',
    status           TEXT NOT NULL DEFAULT 'PENDING',
    inspection_result TEXT,
    notes            TEXT,
    created_at       TIMESTAMP,
    started_at       TIMESTAMP,
    completed_at     TIMESTAMP,
    inspected_at     TIMESTAMP
);
CREATE INDEX idx_hk_room ON housekeeping_tasks(room_id);
CREATE INDEX idx_hk_status ON housekeeping_tasks(status);

CREATE TABLE maintenance_tasks (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id    INTEGER NOT NULL REFERENCES hotels(id),
    room_id     INTEGER REFERENCES rooms(id),
    employee_id INTEGER REFERENCES employees(id),
    assigned_to TEXT,
    title       TEXT NOT NULL,
    description TEXT,
    priority    TEXT NOT NULL DEFAULT 'NORMAL',
    status      TEXT NOT NULL DEFAULT 'OPEN',
    cost        REAL NOT NULL DEFAULT 0,
    notes       TEXT,
    created_at  TIMESTAMP,
    started_at  TIMESTAMP,
    completed_at TIMESTAMP
);
CREATE INDEX idx_mt_room ON maintenance_tasks(room_id);
CREATE INDEX idx_mt_status ON maintenance_tasks(status);

CREATE TABLE room_blocks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id   INTEGER NOT NULL REFERENCES hotels(id),
    room_id    INTEGER NOT NULL REFERENCES rooms(id),
    start_date DATE NOT NULL,
    end_date   DATE NOT NULL,
    reason     TEXT,
    active     BOOLEAN NOT NULL DEFAULT 1,
    created_at TIMESTAMP
);
CREATE INDEX idx_rb_room ON room_blocks(room_id);

CREATE TABLE invoices (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id      INTEGER NOT NULL REFERENCES hotels(id),
    reservation_id INTEGER REFERENCES reservations(id),
    stay_id       INTEGER REFERENCES stays(id),
    guest_id      INTEGER REFERENCES guests(id),
    invoice_number TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'ISSUED',
    currency      TEXT NOT NULL DEFAULT 'USD',
    subtotal      REAL NOT NULL DEFAULT 0,
    tax_amount    REAL NOT NULL DEFAULT 0,
    discount      REAL NOT NULL DEFAULT 0,
    total_amount  REAL NOT NULL DEFAULT 0,
    issued_at     TIMESTAMP,
    created_at    TIMESTAMP
);
CREATE INDEX idx_inv_res ON invoices(reservation_id);

CREATE TABLE invoice_items (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    quantity   INTEGER NOT NULL DEFAULT 1,
    unit_price REAL NOT NULL DEFAULT 0,
    amount     REAL NOT NULL DEFAULT 0
);

CREATE TABLE payments (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    reservation_id INTEGER REFERENCES reservations(id),
    stay_id       INTEGER REFERENCES stays(id),
    guest_id      INTEGER REFERENCES guests(id),
    invoice_id    INTEGER REFERENCES invoices(id),
    refund_of_id  INTEGER REFERENCES payments(id),
    amount        REAL NOT NULL DEFAULT 0,
    currency      TEXT NOT NULL DEFAULT 'USD',
    method        TEXT NOT NULL DEFAULT 'CASH',
    type          TEXT NOT NULL DEFAULT 'PAYMENT',
    status        TEXT NOT NULL DEFAULT 'COMPLETED',
    reference     TEXT,
    received_at   TIMESTAMP,
    created_by    TEXT,
    created_at    TIMESTAMP
);
CREATE INDEX idx_pay_res ON payments(reservation_id);
CREATE INDEX idx_pay_guest ON payments(guest_id);
CREATE INDEX idx_pay_received ON payments(received_at);

CREATE TABLE roles (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL UNIQUE,
    description TEXT
);

CREATE TABLE role_permissions (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    role_name  TEXT NOT NULL,
    module     TEXT NOT NULL,
    permission TEXT NOT NULL
);

CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    hotel_id      INTEGER REFERENCES hotels(id),
    username      TEXT NOT NULL UNIQUE,
    email         TEXT,
    password_hash TEXT NOT NULL,
    display_name  TEXT,
    role          TEXT NOT NULL DEFAULT 'RECEPTIONIST',
    enabled       BOOLEAN NOT NULL DEFAULT 1,
    last_login_at TIMESTAMP,
    created_at    TIMESTAMP,
    updated_at    TIMESTAMP
);

CREATE TABLE audit_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,
    username   TEXT,
    action     TEXT NOT NULL,
    entity_type TEXT,
    entity_id  INTEGER,
    details    TEXT,
    created_at TIMESTAMP
);
CREATE INDEX idx_audit_created ON audit_logs(created_at);

CREATE TABLE notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    type       TEXT,
    title      TEXT NOT NULL,
    message    TEXT,
    read_flag  BOOLEAN NOT NULL DEFAULT 0,
    created_at TIMESTAMP
);

INSERT INTO roles (name, description) VALUES
 ('ADMIN','Full access to all modules'),
 ('MANAGER','Operational and financial management'),
 ('RECEPTIONIST','Front desk operations'),
 ('HOUSEKEEPING','Housekeeping operations'),
 ('MAINTENANCE','Maintenance operations'),
 ('ACCOUNTANT','Financial operations');

INSERT INTO role_permissions (role_name, module, permission) VALUES
 ('ADMIN','*','*'),
 ('RECEPTIONIST','dashboard','VIEW'),
 ('RECEPTIONIST','guests','MANAGE'),
 ('RECEPTIONIST','rooms','VIEW'),
 ('RECEPTIONIST','reservations','MANAGE'),
 ('RECEPTIONIST','stays','MANAGE'),
 ('RECEPTIONIST','housekeeping','MANAGE'),
 ('RECEPTIONIST','payments','RECORD'),
 ('RECEPTIONIST','reports','VIEW_BASIC'),
 ('HOUSEKEEPING','housekeeping','MANAGE'),
 ('HOUSEKEEPING','rooms','VIEW'),
 ('MAINTENANCE','maintenance','MANAGE'),
 ('MAINTENANCE','rooms','VIEW'),
 ('ACCOUNTANT','payments','MANAGE'),
 ('ACCOUNTANT','invoices','MANAGE'),
 ('ACCOUNTANT','reports','VIEW');
