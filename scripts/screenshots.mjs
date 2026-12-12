#!/usr/bin/env node
/**
 * Capture README screenshots of every page and dialog in light and dark mode.
 *
 * Usage (from the repository root):
 *
 *   npm install
 *   npx playwright install chromium
 *   npm run screenshots
 *
 * By default the script starts a throw-away backend (temporary data directory,
 * seeded demo data) and the Vite dev server, captures everything and shuts the
 * servers down again. To reuse an already running instance instead:
 *
 *   npm run screenshots -- --base-url http://127.0.0.1:5173
 *
 * Options:
 *   --base-url <url>   Capture an already running frontend (default: start one)
 *   --out <dir>        Output directory (default: docs/screenshots)
 *   --no-seed          Do not create demo data (useful with --base-url)
 *   --headed           Show the browser while capturing
 *   --help             Show this help
 *
 * Screenshots are written to <out>/light and <out>/dark as PNG files.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VIEWPORT_WIDTH = 1440;
const THEMES = ['light', 'dark'];

function usage() {
  console.log(`Capture README screenshots (light + dark).

Usage: npm run screenshots [-- options]

  --base-url <url>   Use an already running frontend (e.g. http://127.0.0.1:5173)
  --out <dir>        Output directory (default: docs/screenshots)
  --no-seed          Do not create demo data
  --headed           Run the browser with a visible window
  --help             Show this help

Without --base-url the script starts a temporary backend on port 18081
(using backend/target/hotel-management.jar, a scratch data directory and
seeded demo data) plus the Vite dev server on port 5173.`);
}

function parseArgs(argv) {
  const args = { out: path.join(ROOT, 'docs', 'screenshots'), seed: true, headed: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') args.help = true;
    else if (arg === '--no-seed') args.seed = false;
    else if (arg === '--headed') args.headed = true;
    else if (arg === '--base-url') args.baseUrl = argv[++i];
    else if (arg === '--out') args.out = path.resolve(ROOT, argv[++i]);
    else throw new Error(`Unknown option: ${arg}`);
  }
  args.out = path.resolve(ROOT, args.out);
  return args;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForHttp(url, timeoutMs = 90_000) {
  const started = Date.now();
  let lastError;
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return;
      lastError = new Error(`HTTP ${res.status}`);
    } catch (error) {
      lastError = error;
    }
    await sleep(500);
  }
  throw new Error(`Timed out waiting for ${url}: ${lastError?.message ?? 'no response'}`);
}

function startProcess(label, command, commandArgs, options) {
  const child = spawn(command, commandArgs, {
    ...options,
    // Put each server in its own process group so cleanup can stop the
    // whole tree (npm -> vite, java) instead of leaving orphans behind.
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const log = fs.createWriteStream(path.join(options.logDir, `${label}.log`));
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  child.on('exit', (code) => {
    if (code !== 0 && code !== null && code !== 143 && code !== 137) {
      console.error(`[${label}] exited with code ${code}`);
    }
  });
  return child;
}

function stopProcess(child) {
  if (!child || child.exitCode != null) return;
  try {
    if (process.platform !== 'win32') process.kill(-child.pid, 'SIGTERM');
    else child.kill('SIGTERM');
  } catch {
    try { child.kill('SIGTERM'); } catch { /* already gone */ }
  }
}

async function startServices() {
  const jar = path.join(ROOT, 'backend', 'target', 'hotel-management.jar');
  if (!fs.existsSync(jar)) {
    throw new Error(
      `Backend jar not found at ${path.relative(ROOT, jar)}.\n` +
      'Build it first: bash scripts/build-backend.sh --skip-tests\n' +
      'Or point the script at a running app with: npm run screenshots -- --base-url http://127.0.0.1:5173',
    );
  }
  if (!fs.existsSync(path.join(ROOT, 'frontend', 'node_modules'))) {
    throw new Error('frontend/node_modules is missing. Run: (cd frontend && npm install)');
  }

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hotel-screenshots-'));
  const logDir = path.join(dataDir, 'logs');
  fs.mkdirSync(logDir, { recursive: true });
  console.log(`Scratch data directory: ${dataDir}`);

  let backend;
  let frontend;
  const cleanup = () => {
    stopProcess(frontend);
    stopProcess(backend);
  };
  process.once('exit', cleanup);
  process.once('SIGINT', () => { cleanup(); process.exit(130); });
  process.once('SIGTERM', () => { cleanup(); process.exit(143); });

  backend = startProcess(
    'backend',
    'java',
    ['-jar', jar, '--server-only'],
    {
      cwd: ROOT,
      logDir,
      env: { ...process.env, HOTEL_SERVER_PORT: '18081', HOTEL_DATA_DIR: dataDir },
    },
  );
  await waitForHttp('http://127.0.0.1:18081/api/v1/system/health');

  frontend = startProcess(
    'vite',
    'npm',
    ['run', 'dev', '--', '--port', '5173', '--strictPort'],
    { cwd: path.join(ROOT, 'frontend'), logDir, env: process.env },
  );
  await waitForHttp('http://127.0.0.1:5173/');

  return {
    baseUrl: 'http://127.0.0.1:5173',
    dataDir,
    cleanup,
  };
}

// ---------------------------------------------------------------------------
// API helpers + demo data
// ---------------------------------------------------------------------------

function createApi(baseUrl) {
  let token;
  async function request(method, apiPath, body) {
    const res = await fetch(`${baseUrl}/api/v1${apiPath}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    const data = text ? JSON.parse(text) : null;
    if (!res.ok) {
      throw new Error(`${method} ${apiPath} failed (${res.status}): ${data?.message ?? text}`);
    }
    return data;
  }
  return {
    async login(username = 'admin', password = 'admin123') {
      const session = await request('POST', '/auth/login', { username, password });
      token = session.token;
      return session;
    },
    get: (apiPath) => request('GET', apiPath),
    post: (apiPath, body = {}) => request('POST', apiPath, body),
    put: (apiPath, body = {}) => request('PUT', apiPath, body),
  };
}

const iso = (offsetDays = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
};

async function seedDemoData(api) {
  const hotel = await api.get('/hotel');
  if (!hotel) throw new Error('No hotel configured in the target database.');

  const guests = [
    ['Alice', 'Johnson', 'alice.johnson@example.com', '+1 202 555 0147', 'United States', '1200 Ocean Drive, Miami, FL', 'Passport', 'X1234567', '1988-04-12', 'Prefers a quiet, high floor. Allergic to feather pillows.', 'VIP repeat guest.'],
    ['Bob', 'Smith', 'bob.smith@example.com', '+44 20 7946 0182', 'United Kingdom', '48 Baker Street, London', 'Passport', 'GB998877', '1975-11-02', 'Extra towels on arrival.', 'Corporate account.'],
    ['Maria', 'Garcia', 'maria.garcia@example.com', '+34 612 345 678', 'Spain', 'Carrer de Mallorca 210, Barcelona', 'National ID', 'ES445566', '1992-07-23', 'Late arrival around 22:00.', 'Honeymoon — sparkling water on arrival.'],
    ['Kenji', 'Watanabe', 'kenji.watanabe@example.com', '+81 3 5555 0199', 'Japan', '2-1 Marunouchi, Chiyoda, Tokyo', 'Passport', 'JP112233', '1980-01-15', 'High floor, away from the elevator.', 'Business traveller.'],
    ['Olivia', 'Brown', 'olivia.brown@example.com', '+61 2 5550 1234', 'Australia', '25 Harbour Street, Sydney', 'Driving Licence', 'AU778899', '1995-09-30', 'Vegetarian breakfast.', 'Repeat guest — anniversary stay.'],
  ].map(([firstName, lastName, email, phone, country, address, idDocumentType, idDocumentNumber, dateOfBirth, preferences, notes]) =>
    ({ firstName, lastName, email, phone, country, address, idDocumentType, idDocumentNumber, dateOfBirth, preferences, notes }));

  const guestIds = [];
  for (const guest of guests) guestIds.push((await api.post('/guests', guest)).id);

  const reservation = (guestId, roomIds, checkInOffset, checkOutOffset, extra = {}) => api.post('/reservations', {
    guestId,
    roomIds,
    checkInDate: iso(checkInOffset),
    checkOutDate: iso(checkOutOffset),
    adults: 1,
    children: 0,
    depositAmount: 0,
    bookingSource: 'DIRECT',
    status: 'CONFIRMED',
    ...extra,
  });

  const bob = await reservation(guestIds[1], [2], -3, 0, {
    depositAmount: 80,
    bookingSource: 'PHONE',
    specialRequests: 'Early breakfast at 07:00.',
    internalNotes: 'Corporate rate approved.',
  });
  const alice = await reservation(guestIds[0], [1], -1, 2, {
    depositAmount: 120,
    bookingSource: 'WEBSITE',
    adults: 2,
    specialRequests: 'High floor if possible.',
    internalNotes: 'VIP — welcome amenity.',
  });
  await reservation(guestIds[2], [3], 2, 5, {
    depositAmount: 100,
    bookingSource: 'BOOKING_COM',
    adults: 2,
    specialRequests: 'Late arrival around 22:00, sparkling water.',
    internalNotes: 'Honeymoon stay.',
  });
  await reservation(guestIds[3], [], 5, 8, {
    status: 'PENDING',
    specialRequests: 'Quiet room away from the lift.',
    internalNotes: 'Awaiting room assignment.',
  });
  await reservation(guestIds[4], [4], 1, 3, {
    depositAmount: 180,
    adults: 2,
    specialRequests: 'Vegetarian breakfast.',
    internalNotes: 'Anniversary — flowers arranged.',
  });

  // Bob checks out (creates an invoice + housekeeping task), Alice stays in-house.
  const bobStay = await api.post('/stays/check-in', { reservationId: bob.id, occupants: 1 });
  await api.post(`/stays/${bobStay.id}/check-out`, {
    extraCharges: 18.5,
    extraDescription: 'Minibar',
    finalPaymentAmount: 80,
    finalPaymentMethod: 'CARD',
    reference: 'CARD-4412',
  });
  await api.post('/stays/check-in', { reservationId: alice.id, occupants: 2 });

  await api.post('/payments', {
    reservationId: (await api.get('/reservations')).find((r) => r.guestName === 'Maria Garcia').id,
    amount: 100,
    method: 'CARD',
    type: 'DEPOSIT',
    reference: 'VISA-8821',
  });

  const pendingTask = await api.post('/housekeeping/tasks', {
    roomId: 3,
    taskType: 'STANDARD_CLEANING',
    priority: 'HIGH',
    assignedTo: 'Maria Lopez',
    notes: 'Full turndown service requested.',
  });
  await api.post(`/housekeeping/tasks/${pendingTask.id}/start`);
  await api.post(`/housekeeping/tasks/${pendingTask.id}/complete`);
  const cleaningTask = await api.post('/housekeeping/tasks', {
    roomId: 4,
    taskType: 'DEEP_CLEANING',
    priority: 'NORMAL',
    assignedTo: 'Sofia Martinez',
    notes: 'Deep clean before the anniversary arrival.',
  });
  await api.post(`/housekeeping/tasks/${cleaningTask.id}/start`);

  await api.post('/maintenance/tasks', {
    roomId: 4,
    title: 'Air conditioning service',
    description: 'Living room unit is noisy and cooling poorly.',
    priority: 'HIGH',
    assignedTo: 'Facilities Team',
    cost: 150,
    blockRoom: true,
    blockFrom: iso(0),
    blockTo: iso(3),
    outOfService: false,
  });
  const faucet = await api.post('/maintenance/tasks', {
    roomId: 2,
    title: 'Replace bathroom faucet',
    description: 'Dripping faucet reported by housekeeping.',
    priority: 'NORMAL',
    assignedTo: 'Tom Reed',
    cost: 45,
    blockRoom: false,
  });
  await api.put(`/maintenance/tasks/${faucet.id}`, { status: 'IN_PROGRESS' });

  for (const employee of [
    { firstName: 'Sofia', lastName: 'Martinez', role: 'Housekeeping Supervisor', email: 'sofia@example.com', phone: '+1 202 555 0110' },
    { firstName: 'Tom', lastName: 'Reed', role: 'Maintenance Technician', email: 'tom@example.com', phone: '+1 202 555 0111' },
  ]) {
    await api.post('/employees', employee);
  }
}

async function ensureBackup(api) {
  const backups = await api.get('/system/backups');
  if (backups.length > 0) return backups[0].fileName;
  return (await api.post('/system/backup')).fileName;
}

// ---------------------------------------------------------------------------
// Screenshot definitions
// ---------------------------------------------------------------------------

const PAGE_CAPTURES = [
  { name: 'login', path: '/login', waitFor: 'text=Sign in to the front desk' },
  { name: 'dashboard', path: '/dashboard', waitFor: 'h1:text("Dashboard")' },
  { name: 'reservations', path: '/reservations', waitFor: 'table tbody tr' },
  {
    name: 'calendar',
    path: '/calendar',
    waitFor: '.fc',
    tall: true,
    action: async (page) => {
      // The month grid gives a much clearer README image than the resource
      // timeline's dense half-hour slots.
      await page.getByRole('button', { name: 'Month', exact: true }).click();
      await page.locator('.fc-event').first().waitFor({ state: 'visible' });
    },
  },
  { name: 'rooms', path: '/rooms', waitFor: 'text=Status is derived from stays' },
  { name: 'room-detail', path: '/rooms/1', waitFor: 'h1:text("Room 101")' },
  { name: 'guests', path: '/guests', waitFor: 'table tbody tr' },
  { name: 'guest-detail', path: '/guests/1', waitFor: 'h1:text("Alice Johnson")' },
  { name: 'front-desk-check-in', path: '/front-desk?tab=check-in', waitFor: 'text=Check in a reservation' },
  { name: 'front-desk-check-out', path: '/front-desk?tab=check-out', waitFor: 'text=Active stays' },
  { name: 'housekeeping', path: '/housekeeping', waitFor: 'text=Rooms need inspection before check-in' },
  { name: 'maintenance', path: '/maintenance', waitFor: 'h1:text("Maintenance")' },
  { name: 'payments', path: '/payments', waitFor: 'table tbody tr' },
  {
    name: 'invoices',
    path: '/payments',
    waitFor: 'text=Payments & Invoices',
    action: async (page) => {
      await page.getByRole('button', { name: /^invoices$/i }).click();
      await page.getByText('Invoices', { exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Details' }).first().waitFor();
    },
  },
  { name: 'reports', path: '/reports', waitFor: 'text=Occupancy, revenue' },
  { name: 'settings-hotel', path: '/settings', waitFor: 'text=Hotel profile' },
  {
    name: 'settings-inventory',
    path: '/settings',
    waitFor: 'text=Hotel configuration',
    action: async (page) => {
      await page.getByRole('button', { name: 'Inventory', exact: true }).click();
      await page.getByRole('heading', { name: 'Floors' }).waitFor();
    },
  },
  {
    name: 'settings-users',
    path: '/settings',
    waitFor: 'text=Hotel configuration',
    action: async (page) => {
      await page.getByRole('button', { name: 'Users & Employees', exact: true }).click();
      await page.getByText('Application users (Admin only)').waitFor();
    },
  },
  {
    name: 'settings-system',
    path: '/settings',
    waitFor: 'text=Hotel configuration',
    action: async (page) => {
      await page.getByRole('button', { name: 'System & Backup', exact: true }).click();
      await page.getByText('Server status').waitFor();
    },
  },
  {
    name: 'settings-audit',
    path: '/settings',
    waitFor: 'text=Hotel configuration',
    action: async (page) => {
      await page.getByRole('button', { name: 'Audit Log', exact: true }).click();
      await page.getByRole('heading', { name: 'Audit log' }).waitFor();
    },
  },
];

const DIALOG_CAPTURES = [
  {
    name: 'dialog-help-shortcuts',
    path: '/dashboard',
    action: async (page) => page.getByRole('button', { name: 'Help & shortcuts' }).click(),
  },
  {
    name: 'dialog-create-room',
    path: '/rooms',
    action: async (page) => page.getByRole('button', { name: 'New room' }).click(),
  },
  {
    name: 'dialog-archive-room',
    path: '/rooms/1',
    action: async (page) => page.getByRole('button', { name: 'Archive room' }).click(),
  },
  {
    name: 'dialog-register-guest',
    path: '/guests',
    action: async (page) => page.getByRole('button', { name: 'New guest' }).click(),
  },
  {
    name: 'dialog-new-reservation',
    path: '/reservations',
    action: async (page) => page.getByRole('button', { name: 'New reservation' }).click(),
  },
  {
    name: 'dialog-reservation-detail',
    path: '/reservations',
    action: async (page) => page.locator('tbody tr').filter({ hasText: 'Maria Garcia' }).first().click(),
  },
  {
    name: 'dialog-edit-reservation',
    path: '/reservations',
    action: async (page) => {
      await page.locator('tbody tr').filter({ hasText: 'Maria Garcia' }).first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Edit', exact: true }).click();
    },
  },
  {
    name: 'dialog-cancel-reservation',
    path: '/reservations',
    action: async (page) => {
      await page.locator('tbody tr').filter({ hasText: 'Maria Garcia' }).first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Cancel reservation' }).click();
    },
  },
  {
    name: 'dialog-check-out',
    path: '/front-desk?tab=check-out',
    action: async (page) => page.getByRole('button', { name: 'Check out' }).first().click(),
  },
  {
    name: 'dialog-walk-in',
    path: '/front-desk?tab=check-in',
    action: async (page) => page.getByRole('button', { name: 'Walk-in guest' }).click(),
  },
  {
    name: 'dialog-new-housekeeping-task',
    path: '/housekeeping',
    action: async (page) => page.getByRole('button', { name: 'New task' }).click(),
  },
  {
    name: 'dialog-new-maintenance-request',
    path: '/maintenance',
    action: async (page) => page.getByRole('button', { name: 'New request' }).click(),
  },
  {
    name: 'dialog-record-payment',
    path: '/payments',
    action: async (page) => page.getByRole('button', { name: 'Record payment' }).click(),
  },
  {
    name: 'dialog-invoice',
    path: '/payments',
    action: async (page) => {
      await page.getByRole('button', { name: /^invoices$/i }).click();
      await page.getByRole('button', { name: 'Details' }).first().click();
    },
  },
  {
    name: 'dialog-delete-floor',
    path: '/settings',
    action: async (page) => {
      await page.getByRole('button', { name: 'Inventory', exact: true }).click();
      await page.getByRole('heading', { name: 'Floors' }).waitFor();
      const floorRow = page.getByText('Ground Floor', { exact: true }).first().locator('..');
      await floorRow.getByRole('button').click();
    },
  },
  {
    name: 'dialog-delete-user',
    path: '/settings',
    action: async (page) => {
      await page.getByRole('button', { name: 'Users & Employees', exact: true }).click();
      await page.getByText('Application users (Admin only)').waitFor();
      const row = page.locator('tbody tr').filter({ has: page.locator('td:first-child', { hasText: 'receptionist' }) }).first();
      await row.locator('button').last().click();
    },
  },
  {
    name: 'dialog-restore-database',
    path: '/settings',
    backupFile: true,
    action: async (page, context) => {
      await page.getByRole('button', { name: 'System & Backup', exact: true }).click();
      await page.getByText('Server status').waitFor();
      await page.getByRole('button', { name: context.backupFile }).click();
      await page.getByRole('button', { name: /Stage restore/ }).click();
    },
  },
];

// ---------------------------------------------------------------------------
// Browser capture
// ---------------------------------------------------------------------------

async function applyTheme(page, theme) {
  await page.evaluate((value) => {
    const raw = localStorage.getItem('hotel-auth');
    const data = raw ? JSON.parse(raw) : { state: {}, version: 0 };
    data.state.theme = value;
    localStorage.setItem('hotel-auth', JSON.stringify(data));
    document.documentElement.classList.toggle('dark', value === 'dark');
  }, theme);
}

async function setViewportForPage(page, tall) {
  const contentHeight = await page.evaluate(() => {
    const main = document.querySelector('main');
    return main ? main.scrollHeight + main.getBoundingClientRect().top : document.documentElement.scrollHeight;
  });
  const height = Math.max(900, Math.min(tall ? 2200 : 1600, Math.ceil(contentHeight) + 24));
  await page.setViewportSize({ width: VIEWPORT_WIDTH, height });
  await page.waitForTimeout(150);
}

async function setViewportForDialog(page) {
  const panel = page.locator('[role="dialog"]:visible > div').last();
  const box = await panel.boundingBox();
  const height = Math.max(900, Math.min(1800, Math.ceil((box?.height ?? 900) + 96)));
  await page.setViewportSize({ width: VIEWPORT_WIDTH, height });
  await page.waitForTimeout(150);
}

async function capturePage(page, baseUrl, theme, outDir, capture) {
  await page.setViewportSize({ width: VIEWPORT_WIDTH, height: 1000 });
  await page.goto(`${baseUrl}${capture.path}`, { waitUntil: 'networkidle' });
  await page.locator(capture.waitFor).first().waitFor({ state: 'visible', timeout: 30_000 });
  await applyTheme(page, theme);
  if (capture.action) await capture.action(page);
  await page.waitForTimeout(500);
  await setViewportForPage(page, capture.tall);
  await page.screenshot({ path: path.join(outDir, `${capture.name}.png`) });
}

async function captureDialog(page, baseUrl, theme, outDir, capture, backupFile) {
  await page.setViewportSize({ width: VIEWPORT_WIDTH, height: 1000 });
  await page.goto(`${baseUrl}${capture.path}`, { waitUntil: 'networkidle' });
  await applyTheme(page, theme);
  await page.waitForTimeout(400);
  await capture.action(page, { backupFile });
  await page.locator('[role="dialog"]:visible').last().waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForTimeout(300);
  await setViewportForDialog(page);
  await page.screenshot({ path: path.join(outDir, `${capture.name}.png`) });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { usage(); return; }

  let services;
  let baseUrl = args.baseUrl?.replace(/\/$/, '');
  if (!baseUrl) {
    services = await startServices();
    baseUrl = services.baseUrl;
  }

  try {
    const api = createApi(baseUrl);
    const session = await api.login();

    if (args.seed) {
      const existing = await api.get('/guests');
      if (existing.length > 0) {
        console.log(`Seed data already present (${existing.length} guests) — skipping seeding.`);
      } else {
        console.log('Seeding demo data…');
        await seedDemoData(api);
      }
    }
    const backupFile = await ensureBackup(api);

    for (const theme of THEMES) {
      fs.mkdirSync(path.join(args.out, theme), { recursive: true });
    }

    const browser = await chromium.launch({ headless: !args.headed });
    try {
      for (const theme of THEMES) {
        console.log(`\nCapturing ${theme} screenshots…`);
        const outDir = path.join(args.out, theme);
        const context = await browser.newContext({
          viewport: { width: VIEWPORT_WIDTH, height: 1000 },
          deviceScaleFactor: 1,
          reducedMotion: 'reduce',
          colorScheme: theme,
        });
        await context.addInitScript(({ auth, activeTheme }) => {
          localStorage.setItem('hotel-auth', JSON.stringify({
            state: {
              token: auth.token,
              username: auth.username,
              role: auth.role,
              displayName: auth.displayName,
              theme: activeTheme,
            },
            version: 0,
          }));
          document.addEventListener('DOMContentLoaded', () => {
            const style = document.createElement('style');
            style.textContent = '*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;caret-color:transparent!important}';
            document.head.appendChild(style);
          });
        }, { auth: session, activeTheme: theme });

        try {
          const page = await context.newPage();
          for (const capture of PAGE_CAPTURES) {
            process.stdout.write(`  ${capture.name}… `);
            await capturePage(page, baseUrl, theme, outDir, capture);
            console.log('done');
          }
          for (const capture of DIALOG_CAPTURES) {
            process.stdout.write(`  ${capture.name}… `);
            await captureDialog(page, baseUrl, theme, outDir, capture, backupFile);
            console.log('done');
          }
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }

    console.log(`\nScreenshots written to ${path.relative(ROOT, args.out)}`);
  } finally {
    services?.cleanup();
  }
}

main().then(() => {
  // The spawned servers' pipes can keep the event loop alive even after their
  // process groups have been stopped; exit explicitly once capture is done.
  process.exit(0);
}).catch((error) => {
  console.error(`\nScreenshot capture failed: ${error.stack ?? error.message}`);
  process.exit(1);
});
