# Contributing to Khonsu

Thanks for wanting to help. The most valuable thing you can contribute is a **department template** — a small JSON file describing how your department's rotation works.

---

## Adding your department's rotation

### Easiest path: use the in-app editor (v1.2+)

Open Khonsu, go to **Settings → Templates → "+ Create new template"**. Build your rotation visually using the drag-drop editor, then click **Export** on the saved template to get a `.khonsu-template` JSON file you can paste into a GitHub issue. No JSON editing required.

If you'd rather write the JSON by hand, or need to go beyond what the Basic editor exposes, read on.

### Step 1 — Figure out your pattern

You need to know:

- **Cycle length in days** — how many days pass before the same shift pattern repeats.
- **Which days of the cycle are WORK, OFF, or KELLY.**
- **Your shift start time and duration** (e.g., 6:30 AM, 24 hours).
- **Platoons or shifts** — do you have A/B/C/D, or just a single rotating schedule?
- **Platoon offsets** — if platoons are offset, how many days behind the "first" platoon is each?

### Step 2 — Write a template JSON

Copy `templates/generic-24-48.json` as a starting point. Edit to match your rotation. Here's the full format:

```json
{
  "name": "My Department — 24/48",
  "department": "My Department",
  "shortName": "MYD",
  "patternType": "platoon",
  "platoons": ["A", "B", "C"],
  "platoonOffsets": { "A": 0, "B": 1, "C": 2 },
  "anchorDate": null,
  "shiftStart": "07:00",
  "shiftDurationHours": 24,
  "cycleLengthDays": 3,
  "days": [
    { "day": 0, "status": "work" },
    { "day": 1, "status": "off" },
    { "day": 2, "status": "off" }
  ],
  "leaveTypes": ["vacation", "sick", "comp"],
  "notes": "Optional — explain any department-specific quirks."
}
```

### Field reference

| Field | Required | Meaning |
|---|---|---|
| `name` | ✅ | Display name shown in the wizard |
| `department` | optional | Full department name, shown as subtitle |
| `shortName` | optional | Short label (e.g., "HFD") |
| `patternType` | ✅ | Either `"platoon"` (multi-platoon) or `"single"` |
| `platoons` | if platoon | Array of platoon names (e.g., `["A","B","C","D"]`) |
| `platoonOffsets` | if platoon | Object mapping platoon → days behind anchor platoon |
| `anchorDate` | optional | ISO date string; leave `null` to require user to pick one |
| `shiftStart` | ✅ | `"HH:MM"` in 24-hour format |
| `shiftDurationHours` | ✅ | How long a shift lasts |
| `cycleLengthDays` | ✅ | Total days in the repeating cycle |
| `days` | ✅ | Array of `{ day: 0..N-1, status: "work"\|"off"\|"kelly" }` |
| `leaveTypes` | optional | Which leave types apply (e.g., `["vacation", "sick", "comp", "debit"]`) |
| `holidays` | optional | Array of MM-DD strings. Work shifts on these auto-accrue 1 debit day |
| `category` | optional | `"firstResponder"`, `"healthcare"`, `"selfScheduled"`, or `"other"`. Drives wizard grouping. Defaults to `firstResponder` |
| `shiftType` | optional | `"day"` or `"night"`. Sets the default shift type for this template |
| `shiftOptions` | optional | Array like `["day", "night"]` — if present, the wizard shows a shift-type picker step |
| `dayShiftStart` / `nightShiftStart` | optional | Alternate start times used by the wizard's day/night picker |
| `leaveTypes` | optional | Which leave types this template uses: `["vacation", "sick", "comp", "debit"]` (fire/EMS default) or `["pto", "sick"]` (typical healthcare). Controls which balance pills and leave buttons show up |
| `notes` | optional | Plain-English description |

### Per-day overrides (advanced)

For rotations where shift start time or shift type changes day-by-day (e.g., rotating day/night 12s), each entry in `days[]` accepts optional `shiftStart` and `shiftType` fields that override the pattern-level defaults:

```json
{ "day": 0, "status": "work", "shiftStart": "07:00", "shiftType": "day" },
{ "day": 7, "status": "work", "shiftStart": "19:00", "shiftType": "night" }
```

See `templates/nurse-rotating-12.json` for a complete example.

### Self-scheduled / manual mode

For PRN, float pool, per diem, or anyone without a fixed rotation, set `"patternType": "manual"` with an empty `days: []` array. The engine returns "off" for every date, and the user builds their schedule by tapping days in the calendar. See `templates/self-scheduled.json`.

### Step 3 — Test it locally

Drop the file in the `templates/` folder and run `npm start`. Your template should appear in the setup wizard.

### Step 4 — Open a Pull Request

- Name the file after your department short-name in kebab-case: `kcfd.json`, `lacofd.json`, etc.
- One template per PR is ideal.
- We'll confirm the rotation is reasonable, merge, and cut a release within a few days.

---

## Developer setup

```bash
git clone https://github.com/Brinven/khonsu-shift.git
cd khonsu-shift
npm install
npm start       # launches Electron dev window
npm test        # runs unit tests for the shift engine
npm run dist    # builds the Windows installer
```

---

## Healthcare templates welcome

The shift engine in v1.1 handles 12-hour shifts, day/night distinction, rotating patterns, per-day shift-start overrides, and fully manual (self-scheduled) patterns. If your hospital or unit uses a rotation we don't ship, please send it — add `"category": "healthcare"` so it groups correctly in the wizard.

---

## Code contributions

Keep the stack as-is: **Electron + vanilla HTML/CSS/JS + SQLite via `better-sqlite3`**. No frameworks, no build tooling, no telemetry. Read `CLAUDE.md` for the full architecture and conventions.

- Keep the shift calculation engine **pure** — no DB calls, no side effects. It's unit-tested via `node:test`.
- **All dates in the engine use UTC** (`Date.UTC()`) to avoid DST bugs. If you're editing engine code, re-read `tests/shiftEngine.test.js` and make sure DST boundary tests still pass.
- Renderer code talks to main only through `window.electronAPI` (see `main/preload.js`). No `require()` in renderer.

---

## Reporting bugs

File a GitHub issue with:

1. Windows version and Khonsu version (shown in Settings).
2. Your department/template.
3. What happened vs. what you expected.
4. If a shift shows the wrong status, include the exact date and your anchor date — that's everything we need to reproduce.

---

## License

By contributing, you agree your contributions will be licensed under the MIT license. See [LICENSE](LICENSE).
