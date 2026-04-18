# Khonsu

**Open-source shift calendar for 24/7 workers.**

Khonsu is a free, native Windows desktop app built for people whose calendars don't fit the 9-to-5 mold — firefighters, EMS, nurses, healthcare workers, and anyone on a rotating or self-scheduled pattern. It understands overnight shifts, day/night rotations, multi-week cycles, and debit days — without a cloud account, without tracking, without a subscription.

### Who's it for?

- **Fire & EMS personnel** — HFD A/B/C/D platoon rotation built in, plus generic 24/48, 48/96, and Kelly day presets.
- **Nurses & healthcare workers** — 12-hour day and night shifts, Baylor (weekend-only), 7-on/7-off, rotating day/night, and 8-hour clinic schedules.
- **PRN, float pool, per diem, and self-scheduled roles** — "Self-scheduled" mode lets you tap days to build your schedule one shift at a time.

### What you get

- **Pre-loaded rotation templates** — 11+ built-in, plus a drag-and-drop editor for building your own without touching JSON.
- **Day vs night shift distinction** — with three visual styles to choose from (subtle accent, distinct tint, or text-only).
- **Leave tracking** — vacation/PTO, sick, comp hours, and HFD-style debit days. Automatic deduction when you mark a day as leave, with full audit log.
- **Export** — standards-compliant iCal (`.ics`) for Outlook, Google Calendar, Apple Calendar; print-ready landscape PDF.
- **100% local** — data lives in a SQLite file in your user profile. No account. No network except user-initiated update checks.
- **Dark mode** (default) and light mode.
- **MIT licensed**, open contributions welcome.

---

## Download

Grab the latest Windows installer from the [Releases page](https://github.com/Brinven/khonsu-shift/releases). Two flavors:

- **`Khonsu-Setup-*.exe`** — one-click installer, adds a Start menu entry. Installs per-user, no admin required.
- **`Khonsu-*-portable.exe`** — no install, runs from anywhere (USB stick, Downloads folder). Data still saved to `%APPDATA%\Khonsu`.

> **First-run SmartScreen warning?** Khonsu is unsigned for early releases. Click "More info" → "Run anyway." We plan to sign future releases.

---

## Quick start

1. Install and launch Khonsu.
2. Pick your pattern. Examples:
   - **HFD firefighter** → select HFD template → pick platoon (A/B/C/D).
   - **ICU nurse, 3x12 nights** → select Nursing 3x12 Night.
   - **PRN nurse or float-pool medic** → select Self-Scheduled.
3. Pick a date you know you'll be working (or skip if self-scheduled).
4. (Optional) Enter current leave balances.
5. Done — your calendar is ready. Click any day to add notes or mark as vacation/sick/comp.

Exports, dark mode, and the day/night display style live under **Settings** (top right of the calendar).

---

## Why "Khonsu"?

Khonsu is the Egyptian god of the moon, time, and travellers. Shifts, calendars, and long nights away from home felt like a fit — for first responders, nurses, and everyone else who's awake when the city sleeps.

---

## Tech stack

Electron 32, Node.js, `better-sqlite3`, vanilla HTML/CSS/JS, `ical-generator`. No frameworks, no build step. See `CLAUDE.md` for the full architecture.

---

## Contributing a template

If your department, hospital, or unit uses a pattern Khonsu doesn't ship with, we want it. See [CONTRIBUTING.md](CONTRIBUTING.md) for the JSON format — it's a single file.

Healthcare templates especially welcome. The shift engine already handles 12-hour shifts, day/night distinction, per-day shift-start overrides, and fully manual (self-scheduled) patterns.

---

## License

MIT © 2026 Axly's Customs. See [LICENSE](LICENSE).
