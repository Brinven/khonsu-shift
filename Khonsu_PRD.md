# Khonsu — Product Requirements Document

**Version:** 1.0  
**Date:** 2026-04-18  
**Author:** Axly's Customs  
**License:** MIT (open source)  
**Status:** Pre-development — MVP scope

---

## 1. Overview

Khonsu is a free, open-source, native Windows desktop application for first responders who need a reliable shift calendar that actually understands how fire and EMS scheduling works. It is not a generic calendar app with a fire truck emoji slapped on it. It is built specifically around 24-hour platoon rotations, overnight shift handling, department-specific patterns (starting with HFD), leave tracking, and easy calendar export — with zero cloud dependency, zero cost, and zero tracking.

The app is distributed as a standard Windows `.exe` installer via GitHub Releases and optionally the Microsoft Store. No account. No subscription. Click installer, done.

---

## 2. Problem Statement

Firefighters and EMS personnel work non-standard schedules that generic tools handle badly:

- **24-hour shifts that cross midnight** break most calendar apps' day/week logic.
- **Platoon rotations** (A/B/C/D) have complex multi-week patterns that must be set up manually every year.
- **Debit days, Kelly days, and comp time** require tracking logic no general calendar provides.
- **Mobile-only apps** (FireSync, RescueShift) don't work well on station desktop computers.
- **Google Calendar hacks** require annual re-entry, break on pattern updates, and don't understand leave balance math.

There is currently **no strong native Windows desktop option** in this space. That is the gap Khonsu fills.

---

## 3. Goals

### Must-Have (MVP)
- Pre-load HFD's exact A/B/C/D platoon rotation for 2026+ with one click.
- Generate a full year (or multi-year) shift calendar from a rotation pattern automatically.
- Handle overnight shifts correctly (shift starts 6:30 AM Day 1, ends 6:30 AM Day 2).
- Color-code days: Work / Off / Kelly Day / Vacation / Sick / Comp.
- Track leave balances: vacation, sick, and comp time with automatic deduction.
- Export/sync: iCal file (for Outlook, Google Calendar, iPhone) + Windows Calendar integration.
- Print-ready monthly PDF calendar export.
- Simple one-click Windows installer with no technical setup required.

### Nice-to-Have (Post-MVP)
- Department template library (community-contributed via GitHub PRs).
- System tray icon showing today's shift status.
- Shift swap request log (local notes, no network).
- Overtime / callback tracking.
- Reminder notifications (e.g., "Shift starts in 2 hours").
- Multiple profiles (for households with two first responders).
- Dark mode / station-friendly high-contrast theme.

### Non-Goals (Explicitly Out of Scope)
- Any backend server, user accounts, or cloud sync (unless user-initiated iCal export).
- iOS/Android app (other tools already cover mobile).
- Payroll calculation or HR integration.
- Real-time department scheduling / roster management (this is a personal calendar, not a dispatch system).
- Paid features, ads, or analytics of any kind.

---

## 4. Target Users

### Primary: HFD Firefighter or EMS Personnel (Houston, TX)
- Works 24-hour shifts on A, B, C, or D platoon.
- Uses a Windows desktop or laptop at home or at the station.
- Non-technical: expects the app to "just work" after a 2-click install.
- Pain point: spends 30+ minutes every January manually entering their whole year into Google Calendar, then redoes it whenever the schedule changes.

### Secondary: Any U.S. Fire/EMS Personnel with Standard Rotations
- 24/48, 48/96, Kelly day schedules.
- Same non-technical profile.
- May contribute their department's rotation pattern back to the community repo.

### Contributor (Developer/Power User)
- Submits department templates via GitHub PR.
- May add features or translations.
- Comfortable with Node.js or basic JavaScript.

---

## 5. HFD Rotation Logic (Critical Accuracy Requirement)

Houston Fire Department (HFD) uses a **four-platoon system (A, B, C, D)** with 24-hour shifts.

### Shift Hours
- **Start:** 6:30 AM
- **End:** 6:30 AM the following day (24 hours, crosses midnight)

### Rotation Pattern
HFD runs a **24/24/24/96** rotation:
- Work 24 hours
- Off 24 hours
- Work 24 hours
- Off 24 hours
- Work 24 hours
- Off 96 hours (4 days)
- Repeat

This means each platoon works **roughly 8–10 shifts per month** and the four platoons are offset by 24 hours from each other.

### Debit Days
- HFD uses a "debit" system: when a firefighter works on a City holiday, they earn a **debit day** (a floating day off).
- Khonsu must track debit day balances separately from vacation/sick.
- Debit days are accrued automatically when a work shift falls on a designated HFD holiday.

### Implementation Note
The rotation pattern must be stored as a simple offset calculation relative to a known "anchor date" (the date Platoon A last started a work cycle). The app calculates every future shift date from that anchor without manually entering every date.

**Anchor date for 2026 HFD calendar must be verified against the official HFD schedule before release.** Do not hardcode a guess — pull from official HFD communications or confirm with a firefighter contributor.

---

## 6. Core Features (Detailed)

### 6.1 First-Run Setup Wizard
- **Step 1 — Pick Department:** List of preset templates (HFD, generic 24/48, 48/96, Kelly Day). "Custom / My Department" option.
- **Step 2 — Pick Platoon/Shift:** For HFD, user picks A, B, C, or D. For custom, user defines the rotation.
- **Step 3 — Pick Start Date:** Calendar picker. App calculates all future shifts from here.
- **Step 4 — Enter Leave Balances:** Optional. Input current vacation hours, sick hours, comp hours, debit days.
- **Step 5 — Done.** Calendar view opens immediately, fully populated.

Wizard must be re-runnable from Settings for users who switch departments or need to reset.

### 6.2 Calendar Views
- **Monthly View** (default): Grid showing each day's status. Work days show platoon letter + shift hours. Off days are muted. Leave days are color-coded distinctly.
- **Yearly Overview:** Compact 12-month grid. Color fills only, no text. Good for printing and planning.
- **List View (optional):** Scrolling list of upcoming shifts with dates and notes.

Navigation: Previous/Next month arrow buttons. Year selector. "Today" jump button.

### 6.3 Day Detail Panel
Click any day → side panel or modal shows:
- Shift status (Work / Off / Kelly / Leave type)
- Shift start/end time if a work day
- Personal note field (free text, auto-saved)
- Leave assignment button ("Mark as Vacation / Sick / Comp" with balance deduction)

### 6.4 Leave Tracker
- Balance display for: Vacation Hours, Sick Hours, Comp Hours, Debit Days.
- Manual adjustment buttons ("+/−" for admin corrections).
- When a work shift is marked as any leave type, balance is automatically decremented.
- Warning when balance would go negative.
- Audit log (local): list of every leave entry with date and type.

### 6.5 Rotation Pattern Editor (Custom Mode)
- Visual drag-and-drop block builder: drag "Work," "Off," "Kelly" blocks to build a repeating cycle.
- Define cycle length in days.
- Define shift start time and duration.
- Save as named template (stored locally, shareable as a `.khonsu-template` JSON file).
- Templates can be imported from file (for community sharing outside GitHub).

### 6.6 Export & Sync

#### iCal Export
- Generates a standard `.ics` file.
- Each shift = one all-day event OR a timed event from 6:30 AM to 6:30 AM next day (user choice).
- Includes event title (e.g., "HFD Shift — Platoon A"), notes, and leave type if applicable.
- Import into: Outlook, Google Calendar, Apple Calendar, Windows Calendar.

#### Windows Calendar Integration
- Uses the Windows `ms-calendar:` URI scheme or direct `.ics` import to push events into the built-in Windows Calendar app.

#### Print / PDF Export
- Generates a clean single-page monthly calendar PDF.
- Color-coded, legible at 8.5×11 or 11×17 (for station wall posting).
- Uses a headless browser print API (Electron's `printToPDF()`).
- Department name and platoon letter displayed in header.

### 6.7 Settings
- Re-run setup wizard.
- Change color theme (light/dark).
- Change first day of week (Sunday/Monday).
- Manage department templates (import/export/delete).
- About / version / GitHub link.
- Check for updates (manual trigger — calls GitHub Releases API, open source so no proprietary update server).

---

## 7. Tech Stack

### Framework
**Electron 32+** with Node.js

Rationale: Matches the developer's existing Node.js/SQLite/vanilla JS skill set exactly. Ships as a standard `.exe` Windows installer. Supports auto-updates via `electron-updater` and GitHub Releases. Cross-platform capable (Windows primary, Linux/Mac free).

### UI
**Vanilla HTML/CSS/JavaScript** — no frameworks, no build steps (consistent with developer's existing app fleet).

Styling target: Clean, modern Windows 11 aesthetic. Use CSS custom properties for theming. No external CSS frameworks to avoid dependency bloat.

### Storage
**SQLite via `better-sqlite3`** — identical to the rest of the developer's app fleet. WAL mode enabled. All data stored in `%APPDATA%\Khonsu\khonsu.db`.

### PDF Export
**Electron's built-in `printToPDF()`** — no external library needed. Render a print-optimized HTML page in a hidden BrowserWindow, call printToPDF, save to disk.

### iCal Generation
**`ical-generator`** npm package (MIT license, zero dependencies). Generates RFC 5545-compliant `.ics` files.

### Installer
**`electron-builder`** with NSIS target — produces a standard `Khonsu-Setup-x.x.x.exe` installer. One-click install with desktop shortcut and Start menu entry. No admin rights required (user-level install).

### Auto-Update
**`electron-updater`** pointing to GitHub Releases. User clicks "Check for Updates" → downloads and installs in background → prompts to restart. No update server to maintain.

### No paid APIs. No analytics. No telemetry. Zero external network calls except user-initiated update checks and iCal sync.

---

## 8. Data Models

### `departments` table
```
id          INTEGER PRIMARY KEY
name        TEXT NOT NULL           -- "Houston Fire Department"
short_name  TEXT                    -- "HFD"
pattern_json TEXT NOT NULL          -- JSON blob of rotation definition
anchor_date TEXT NOT NULL           -- ISO date string, known cycle start
created_at  TEXT
```

### `user_profile` table
```
id              INTEGER PRIMARY KEY
department_id   INTEGER
platoon         TEXT                -- "A", "B", "C", "D", or null
shift_start     TEXT                -- "06:30"
shift_duration  INTEGER             -- hours (24)
vac_hours       REAL DEFAULT 0
sick_hours      REAL DEFAULT 0
comp_hours      REAL DEFAULT 0
debit_days      INTEGER DEFAULT 0
created_at      TEXT
updated_at      TEXT
```

### `day_overrides` table
```
id              INTEGER PRIMARY KEY
date            TEXT NOT NULL       -- ISO date "YYYY-MM-DD"
status          TEXT                -- 'vacation','sick','comp','debit','note'
hours_used      REAL DEFAULT 0
note            TEXT
created_at      TEXT
```

### `leave_log` table
```
id              INTEGER PRIMARY KEY
date            TEXT
leave_type      TEXT
hours           REAL
balance_after   REAL
note            TEXT
created_at      TEXT
```

### `templates` table
```
id              INTEGER PRIMARY KEY
name            TEXT
department      TEXT
pattern_json    TEXT
is_builtin      INTEGER DEFAULT 0   -- 1 = shipped with app, 0 = user-added
created_at      TEXT
```

---

## 9. Shift Calculation Engine

The engine must be a pure JavaScript module with no side effects — easy to unit test.

### Core Algorithm

```
function getShiftStatus(date, profile, overrides) {
  1. Check day_overrides for this date → if found, return override status.
  2. Load department pattern from profile.department_id.
  3. Calculate dayOffset = daysBetween(pattern.anchor_date, date).
  4. Determine platoon offset for user's platoon (A=0, B=1, C=2, D=3 × 24hr).
  5. cyclePosition = (dayOffset + platoonOffset) % pattern.cycleLengthDays.
  6. Return pattern.days[cyclePosition].status.
}
```

### Pattern JSON Format (standard for all templates)
```json
{
  "name": "HFD 24/24/24/96",
  "cycleLengthDays": 8,
  "platoons": ["A", "B", "C", "D"],
  "platoonOffsets": { "A": 0, "B": 1, "C": 2, "D": 3 },
  "shiftStart": "06:30",
  "shiftDurationHours": 24,
  "days": [
    { "day": 0, "status": "work" },
    { "day": 1, "status": "off" },
    { "day": 2, "status": "work" },
    { "day": 3, "status": "off" },
    { "day": 4, "status": "work" },
    { "day": 5, "status": "off" },
    { "day": 6, "status": "off" },
    { "day": 7, "status": "off" }
  ]
}
```

This format is the contribution standard for community-submitted department templates.

---

## 10. Installer & Distribution Strategy

### Goal: Zero Technical Friction for Non-Technical Users

**Primary distribution:** GitHub Releases page.
- File: `Khonsu-Setup-1.0.0.exe`
- User downloads, double-clicks, clicks "Next" twice, done.
- App installs to `%LOCALAPPDATA%\Khonsu` (no admin required).

**Secondary distribution (post-MVP):** Microsoft Store via MSIX packaging (electron-builder supports this). Enables automatic Store updates for users who prefer it.

**Update flow:**
- Electron-updater checks GitHub Releases on launch (configurable).
- Downloads update in background.
- Shows "Update ready — restart to install" notification.
- No forced updates. User controls timing.

**README must include:**
- Animated GIF of the install process (record once with ScreenToGif).
- "Download Latest Release" button at the top (not buried).
- Screenshots.
- A "Contributing Your Department" guide with the template JSON format.

---

## 11. Open Source Strategy

### Repository: `github.com/axlyscustoms/khonsu-shift` (or personal account)
### License: MIT

### Key Files at Launch
- `README.md` — Install instructions, screenshots, what it does, why.
- `CONTRIBUTING.md` — How to submit a department template (JSON format + PR instructions). Written for non-developers.
- `templates/` folder — JSON files, one per department preset. Named `hfd.json`, `generic-24-48.json`, etc.
- `CHANGELOG.md` — Version history.

### Community Growth Path
1. Ship HFD preset + 2-3 common generic presets at launch.
2. Post in r/Firefighting, r/EMS, r/ems, Houston firefighter Facebook groups.
3. Tweet/X post: "Free, open-source Windows shift calendar for fire/EMS. No ads, no account, no BS. HFD preset built in."
4. As PRs come in with new department templates, merge and cut a new release — each new template is a reason for that department's community to share the app.

### Avoiding Maintenance Burnout
- Accept template PRs eagerly (low risk, high value).
- Feature PRs: evaluate case-by-case. Don't be afraid to say "out of scope for now."
- Issues: use GitHub issue templates. Label `good first issue` liberally.
- Document the shift calculation engine well — it's the core that contributors need to understand.

---

## 12. MVP Milestones

| Milestone | Deliverable |
|---|---|
| M1 — Scaffold | Electron app boots, main window, SQLite connected, IPC bridge working |
| M2 — Engine | Shift calculation engine unit-tested, HFD pattern verified |
| M3 — Calendar UI | Monthly view renders correctly, overnight shifts handled, color coding |
| M4 — Setup Wizard | 5-step wizard complete, HFD + generic presets selectable |
| M5 — Leave Tracker | Balance display, mark-as-leave flow, leave log |
| M6 — Export | iCal export working, PDF print working |
| M7 — Installer | electron-builder NSIS installer, auto-updater wired to GitHub |
| M8 — Polish | Settings screen, dark mode, README, CONTRIBUTING.md, GitHub repo public |
| **Public Launch** | GitHub release, Reddit posts, community outreach |

---

## 13. Known Risks & Mitigations

| Risk | Mitigation |
|---|---|
| HFD anchor date is wrong | Verify with an active HFD firefighter before M2 ship. Make anchor date user-editable as fallback. |
| WinAPI quirks with Windows Calendar integration | Fall back to iCal file drop if `ms-calendar:` URI unreliable |
| Electron binary size (~150MB) concerns | Document clearly in README. Offer portable (no-install) ZIP as secondary option. |
| Community never contributes templates | App is still fully useful as a standalone tool. Templates are a bonus, not a requirement. |
| Another developer forks and abandons | MIT license explicitly allows this. Not a problem. |

---

*This PRD defines the MVP scope for Khonsu v1.0. Features not listed here are post-v1.0 unless explicitly re-scoped.*
