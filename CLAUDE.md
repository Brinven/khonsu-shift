# CLAUDE.md — Khonsu

## Project Identity

**App Name:** Khonsu  
**Tagline:** Open-source shift calendar for first responders
**Domain:** khonsu-shift.com  
**Built by:** Axly's Customs  
**License:** MIT  
**Repo:** github.com/[owner]/khonsu-shift  
**Target OS:** Windows 10/11 (primary), Linux/Mac (bonus — Electron makes this free)

Khonsu is a **native Windows desktop app** built with Electron + Node.js + SQLite + vanilla HTML/CSS/JS. It generates and manages shift calendars for firefighters and EMS personnel, with built-in support for HFD's A/B/C/D platoon rotation. It is 100% local — no cloud, no accounts, no telemetry.

---

## Stack

| Layer | Technology |
|---|---|
| Desktop shell | Electron 32+ |
| UI | Vanilla HTML/CSS/JavaScript (no frameworks, no build steps) |
| Backend/IPC | Node.js (Electron main process) |
| Database | SQLite via `better-sqlite3` |
| iCal generation | `ical-generator` (MIT) |
| PDF export | Electron's built-in `printToPDF()` |
| Installer | `electron-builder` with NSIS target |
| Auto-update | `electron-updater` → GitHub Releases |

**No React. No TypeScript. No Webpack. No Vite. No Tailwind. No external CSS frameworks.** Everything is plain ES6+ in the renderer, with module-style imports where Electron allows. Keep the stack exactly as described — this is intentional.

---

## Directory Structure

```
khonsu-shift/
├── main/                        # Electron main process (Node.js)
│   ├── main.js                  # App entry point, window creation
│   ├── ipc.js                   # All IPC handler registrations
│   ├── db.js                    # SQLite connection + schema init
│   ├── updater.js               # electron-updater setup
│   └── engine/
│       ├── shiftEngine.js       # Core shift calculation logic (pure functions)
│       ├── icalExport.js        # iCal file generation
│       └── pdfExport.js         # PDF print logic
├── renderer/                    # Electron renderer process (browser context)
│   ├── index.html               # App shell / main window
│   ├── css/
│   │   ├── main.css             # Base styles, CSS custom properties for theming
│   │   ├── calendar.css         # Calendar grid styles
│   │   └── wizard.css           # Setup wizard styles
│   ├── js/
│   │   ├── app.js               # Router / view orchestrator
│   │   ├── calendar.js          # Calendar view logic
│   │   ├── wizard.js            # Setup wizard steps
│   │   ├── leaveTracker.js      # Leave balance UI
│   │   ├── settings.js          # Settings screen
│   │   └── api.js               # Thin wrapper around window.electronAPI (IPC)
│   └── print/
│       └── calendarPrint.html   # Standalone HTML for PDF generation (hidden window)
├── templates/                   # Department rotation templates (JSON)
│   ├── hfd.json                 # Houston Fire Department (verified)
│   ├── generic-24-48.json
│   ├── generic-48-96.json
│   └── generic-kelly.json
├── tests/
│   └── shiftEngine.test.js      # Unit tests for shift calculation engine
├── build/                       # electron-builder output (gitignored)
├── package.json
├── electron-builder.yml         # Build/packaging config
└── CLAUDE.md                    # This file
```

---

## Key Commands

```bash
# Install dependencies
npm install

# Run in development mode
npm start

# Run unit tests
npm test

# Build Windows installer (.exe)
npm run dist

# Build portable (no install) ZIP
npm run dist:portable
```

**package.json scripts to define:**
```json
{
  "scripts": {
    "start": "electron .",
    "test": "node --test tests/",
    "dist": "electron-builder --win nsis",
    "dist:portable": "electron-builder --win portable"
  }
}
```

---

## Electron Architecture Rules

### Context Isolation = ON. Node Integration = OFF.
This is non-negotiable for security. All communication between renderer and main process goes through `contextBridge` + `ipcRenderer`/`ipcMain`.

### preload.js pattern
```javascript
// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getShiftStatus: (date) => ipcRenderer.invoke('shift:getStatus', date),
  getMonthCalendar: (year, month) => ipcRenderer.invoke('shift:getMonth', year, month),
  saveOverride: (data) => ipcRenderer.invoke('day:saveOverride', data),
  getLeaveBalances: () => ipcRenderer.invoke('leave:getBalances'),
  adjustLeave: (data) => ipcRenderer.invoke('leave:adjust', data),
  exportIcal: (options) => ipcRenderer.invoke('export:ical', options),
  exportPdf: (options) => ipcRenderer.invoke('export:pdf', options),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (data) => ipcRenderer.invoke('settings:save', data),
  getTemplates: () => ipcRenderer.invoke('templates:list'),
  saveProfile: (data) => ipcRenderer.invoke('profile:save', data),
  getProfile: () => ipcRenderer.invoke('profile:get'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
});
```

All renderer code calls `window.electronAPI.*` — never `require()` anything directly in renderer files.

---

## Database (db.js)

Use `better-sqlite3` (synchronous — no async needed, it's fast enough).  
Database file location: `app.getPath('userData') + '/khonsu.db'`  
Enable WAL mode on every connection: `db.pragma('journal_mode = WAL')`

### Schema initialization order:
1. `templates`
2. `departments`
3. `user_profile`
4. `day_overrides`
5. `leave_log`

Seed built-in templates from the `templates/` JSON files on first run. Mark them with `is_builtin = 1` so users can't accidentally delete them. On app update, re-seed built-in templates to pick up any corrections.

### Schema (copy exactly):
```sql
CREATE TABLE IF NOT EXISTS templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  department TEXT,
  pattern_json TEXT NOT NULL,
  is_builtin INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS user_profile (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  department_id INTEGER,
  template_id INTEGER,
  platoon TEXT,
  shift_start TEXT DEFAULT '06:30',
  shift_duration_hours INTEGER DEFAULT 24,
  vac_hours REAL DEFAULT 0,
  sick_hours REAL DEFAULT 0,
  comp_hours REAL DEFAULT 0,
  debit_days INTEGER DEFAULT 0,
  setup_complete INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS day_overrides (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  hours_used REAL DEFAULT 0,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS leave_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  leave_type TEXT NOT NULL,
  hours REAL,
  balance_after REAL,
  note TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
```

---

## Shift Calculation Engine (`engine/shiftEngine.js`)

This is the most critical module. It must be a **pure function module** — no database calls, no side effects. It receives pattern data and returns shift status. This makes it independently unit-testable.

### Core export:
```javascript
/**
 * Calculate shift status for a given date.
 * @param {string} date - ISO date string 'YYYY-MM-DD'
 * @param {object} profile - user profile with platoon, template data
 * @param {object} pattern - parsed pattern JSON from template
 * @returns {object} { status: 'work'|'off'|'kelly', shiftStart, shiftEnd }
 */
function getShiftStatus(date, profile, pattern) { ... }

/**
 * Get all shift statuses for a calendar month.
 * @param {number} year
 * @param {number} month - 1-indexed
 * @param {object} profile
 * @param {object} pattern
 * @returns {Array<{date, status, shiftStart, shiftEnd}>}
 */
function getMonthStatuses(year, month, profile, pattern) { ... }
```

### Algorithm for `getShiftStatus`:
```
1. Parse date and anchor_date as UTC midnight to avoid DST bugs.
2. dayOffset = Math.floor((date - anchorDate) / 86400000)
3. platoonOffset = pattern.platoonOffsets[profile.platoon] ?? 0
4. adjustedOffset = dayOffset + platoonOffset
5. if adjustedOffset < 0: adjustedOffset += cycleLengthDays * ceil(abs/cycle)
6. cyclePosition = adjustedOffset % pattern.cycleLengthDays
7. dayDef = pattern.days[cyclePosition]
8. return { status: dayDef.status, shiftStart: pattern.shiftStart, shiftDurationHours: pattern.shiftDurationHours }
```

**Critical:** All date arithmetic must be done in UTC (use `Date.UTC()` everywhere). Never use local timezone math for shift calculations — a firefighter in Houston must see the same date labels regardless of DST transitions.

### Overnight shift display rule:
A shift starting at 6:30 AM on Day 1 ends at 6:30 AM on Day 2.  
Display it on **Day 1 only** in the calendar. Day 2 is "off" unless the next cycle lands another work shift there.  
In iCal export, use a timed event: `DTSTART: 20260101T063000`, `DTEND: 20260102T063000`.

---

## IPC Handler Pattern (`ipc.js`)

```javascript
const { ipcMain } = require('electron');
const db = require('./db');
const { getMonthStatuses } = require('./engine/shiftEngine');

function registerHandlers() {
  ipcMain.handle('shift:getMonth', async (event, year, month) => {
    const profile = db.prepare('SELECT * FROM user_profile LIMIT 1').get();
    if (!profile) return null;
    const template = db.prepare('SELECT * FROM templates WHERE id = ?').get(profile.template_id);
    const pattern = JSON.parse(template.pattern_json);
    const overrides = db.prepare(
      "SELECT * FROM day_overrides WHERE date LIKE ?").all(`${year}-${String(month).padStart(2,'0')}%`
    );
    const statuses = getMonthStatuses(year, month, profile, pattern);
    // Merge overrides into statuses
    for (const override of overrides) {
      const day = statuses.find(d => d.date === override.date);
      if (day) { day.status = override.status; day.note = override.note; day.override = true; }
    }
    return statuses;
  });
  // ... other handlers
}

module.exports = { registerHandlers };
```

Always return plain serializable objects from IPC handlers — no class instances, no circular refs.

---

## Template JSON Format

All department templates in `templates/` must conform to this schema. This is also the standard for community contributions.

```json
{
  "name": "Houston Fire Department — 24/24/24/96",
  "department": "Houston Fire Department",
  "shortName": "HFD",
  "patternType": "platoon",
  "platoons": ["A", "B", "C", "D"],
  "platoonOffsets": { "A": 0, "B": 1, "C": 2, "D": 3 },
  "anchorDate": "2026-01-01",
  "anchorPlatoon": "A",
  "shiftStart": "06:30",
  "shiftDurationHours": 24,
  "cycleLengthDays": 8,
  "days": [
    { "day": 0, "status": "work" },
    { "day": 1, "status": "off" },
    { "day": 2, "status": "work" },
    { "day": 3, "status": "off" },
    { "day": 4, "status": "work" },
    { "day": 5, "status": "off" },
    { "day": 6, "status": "off" },
    { "day": 7, "status": "off" }
  ],
  "leaveTypes": ["vacation", "sick", "comp", "debit"],
  "notes": "Anchor date must be verified with HFD official schedule before release."
}
```

**⚠️ CRITICAL:** The `anchorDate` in `hfd.json` must be verified against official HFD communications before being shipped. Do not guess. If unverified, set `anchorDate: null` and require the user to input it during wizard setup with a note to check their station's schedule.

---

## UI Conventions

- Use **CSS custom properties** for all colors and spacing. Define them in `:root` in `main.css`.
- Color palette for shift status:
  - `--color-work: #e63946` (red — on shift)
  - `--color-off: #2d6a4f` (dark green — off duty)
  - `--color-kelly: #457b9d` (blue — Kelly day)
  - `--color-vacation: #f4a261` (orange — vacation)
  - `--color-sick: #a8dadc` (light teal — sick)
  - `--color-comp: #6d6875` (purple — comp time)
  - `--color-debit: #ffb703` (amber — debit day)
- Dark mode: override custom properties on `[data-theme="dark"]` on `<body>`.
- All clickable elements must have a visible `:focus` ring (accessibility).
- Minimum click/tap target size: 44×44px.
- No inline styles in HTML. Everything in CSS files.

---

## Calendar Grid Implementation

Build the monthly calendar as a pure HTML `<table>` or CSS grid — no third-party calendar library. The shift engine returns an array of day objects; the renderer maps them into cells. This keeps the dependency footprint minimal.

```javascript
// calendar.js — core rendering logic
async function renderMonth(year, month) {
  const days = await window.electronAPI.getMonthCalendar(year, month);
  const grid = document.getElementById('calendar-grid');
  grid.innerHTML = '';
  // Build 6×7 grid cells, fill in days, apply status class
  days.forEach(day => {
    const cell = document.createElement('div');
    cell.className = `calendar-day status-${day.status}`;
    cell.dataset.date = day.date;
    // ... populate cell content
    cell.addEventListener('click', () => openDayDetail(day));
    grid.appendChild(cell);
  });
}
```

---

## electron-builder Configuration (`electron-builder.yml`)

```yaml
appId: com.axlyscustoms.khonsu
productName: Khonsu
copyright: Copyright © 2026 Axly's Customs

directories:
  output: build
  buildResources: assets

files:
  - main/**/*
  - renderer/**/*
  - templates/**/*
  - package.json

win:
  target:
    - target: nsis
      arch: [x64]
    - target: portable
      arch: [x64]
  icon: assets/icon.ico

nsis:
  oneClick: true
  perMachine: false
  allowToChangeInstallationDirectory: false
  createDesktopShortcut: true
  createStartMenuShortcut: true

publish:
  provider: github
  owner: [GITHUB_OWNER]
  repo: khonsu-shift
```

---

## Auto-Updater (`updater.js`)

```javascript
const { autoUpdater } = require('electron-updater');
const { ipcMain } = require('electron');

function setupUpdater(mainWindow) {
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update:available', info.version);
  });

  autoUpdater.on('update-downloaded', () => {
    mainWindow.webContents.send('update:ready');
  });

  ipcMain.handle('updater:check', () => {
    autoUpdater.checkForUpdates();
  });

  ipcMain.handle('updater:install', () => {
    autoUpdater.quitAndInstall();
  });
}

module.exports = { setupUpdater };
```

---

## Unit Tests (`tests/shiftEngine.test.js`)

Use Node.js built-in `node:test` module — no Jest, no Mocha.

Write tests that cover:
- Correct shift status for Platoon A on a known HFD work date.
- Correct shift status for Platoon B (offset by 1 day).
- Off-day detection.
- Cycle boundary crossing (day 7 → day 0).
- Edge case: date before anchor date.
- Edge case: anchor date itself.
- DST boundary date (second Sunday of March, first Sunday of November).

---

## What NOT to Build (Scope Guard)

Do not implement any of the following unless explicitly added to scope:
- User accounts or authentication
- Cloud sync or any server-side component
- iOS/Android companion app
- Payroll or overtime calculation
- Real-time multi-user roster management
- Push notifications (OS toast notifications for reminders are OK post-MVP)
- In-app purchases or any monetization

---

## Build & Release Checklist

Before cutting a GitHub Release:
- [ ] Unit tests pass: `npm test`
- [ ] Verified HFD anchor date with a real firefighter or official HFD source
- [ ] Tested installer on a clean Windows 10 VM and a clean Windows 11 machine
- [ ] Tested auto-update path from previous version
- [ ] README screenshots are current
- [ ] CHANGELOG.md updated
- [ ] Installer binary is signed (optional but recommended — obtain free signing cert from SignPath.io or use self-signed with README note)

---

## Axly's Customs Standards

- All external-facing documents and UI text: "Axly's Customs" where attribution is shown.
- Stack stays consistent with the rest of the app fleet (Node.js, SQLite, better-sqlite3, vanilla JS, PM2 not applicable here since it's Electron).
- PRD-first: any significant feature changes require PRD update before implementation begins.
- No paid APIs, no analytics libraries, no telemetry of any kind — ever.
