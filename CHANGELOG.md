# Changelog

All notable changes to Khonsu are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [1.2.1] — 2026-04-18

### Added
- **Collapsible wizard template sections.** Category headers in the setup wizard (Fire/EMS, Healthcare/Nursing, Self-Scheduled, Your custom templates) are now accordion buttons — all collapsed by default. Click a header to expand and see templates in that category. Keeps the first-open experience uncluttered.
- **Extended shift duration support.** Template editor now accepts shifts up to 168 hours (one week), unblocking multi-day on-call and weekend-coverage schedules. Basic tab, Advanced per-day popover, and save validation all raised from 24h to 168h cap.
- **New built-in template: Nursing — Weekend On-Call (Fri 5 PM → Mon 7 AM).** 62-hour continuous shift covering a full weekend. Anchor on a Friday you're scheduled to work; iCal export produces a single 62-hour event spanning the weekend.

### Known limitations (noted in the new template's notes field)
- Calendar display highlights only the start day of a multi-day shift. Saturday and Sunday of a Fri-Mon on-call will appear "off" on the grid even though you're on duty. iCal and PDF exports render the full duration correctly. A future release may add a "shift spans" visual indicator across intermediate days.

---

## [1.2.0] — 2026-04-18

### Added
- **Drag-and-drop template editor.** Build your own rotation template without editing JSON. Find it under Settings → Templates → "+ Create new template."
  - **Basic tab** covers ~80% of real rotations: name, department, category, cycle length, shift start/duration, default shift type, platoons with offsets, and leave types. Includes a palette of Work / Off / Kelly status blocks with hybrid drag-drop (mouse) and tap-to-arm-then-tap-to-paint (touchscreen) interaction.
  - **Advanced tab** unlocks per-day shift-start, shift-type, and duration overrides (needed for rotating day/night 12s); shift-options multi-select for day/night wizard pickers; day/night-start time pair; holidays (MM-DD) for debit day auto-accrual; free-text notes; and pattern-type toggle (platoon vs manual/self-scheduled).
  - **Live preview** — a 14-day sample renders below the editor and refreshes as you type.
  - **Built-in safety** — built-in templates can be opened via "Edit a copy," which clones them into a new custom template. The originals stay intact across app updates.
  - **Cycle-length validation** — shrinking the cycle warns before losing days with status or overrides; platoon offsets auto-clamp to the new range.

### Changed
- Settings → Templates row layout: each template now has Edit (custom) or "Edit a copy" (built-in) button, Export, and optional Delete.

### Technical
- New IPC handlers `templates:get` and `templates:save`. The save handler rejects writes to built-in rows; any "save" against a built-in creates a new custom row instead.
- No engine changes — editor produces schema-compliant JSON that the existing engine already handles.
- All 21 existing tests continue to pass.

---

## [1.1.0] — 2026-04-18

### Added
- **Nursing & healthcare support.** Seven new built-in templates: 3x12 day/night, 5x8 day/night (office/clinic), Baylor (weekend-only), rotating day/night 12s, and 7-on/7-off.
- **Self-scheduled mode.** New "Self-Scheduled" template for PRN, float-pool, per-diem, and anyone without a fixed rotation. Calendar starts blank; tap any day to add a work shift (day or night).
- **Day vs night shift distinction.** Work cells can now display day-shift (☀) or night-shift (☾) variants. Controlled by a new "Day / night shift appearance" setting with three modes: subtle accent (colored top border + glyph, default), distinct tint (warm/cool background wash), or text-only.
- **Wizard — category grouping.** Templates are now grouped by Fire/EMS, Healthcare/Nursing, and Self-Scheduled for a friendlier picker.
- **Wizard — shift-type step.** When a template supports both day and night (e.g., Baylor, 7-on/7-off), the wizard asks which you work.
- **Template schema additions:** `category`, `shiftType`, `shiftOptions`, `dayShiftStart`/`nightShiftStart`, per-day `shiftStart`/`shiftType` overrides, and `patternType: "manual"` for self-scheduled modes. Documented in CONTRIBUTING.md.
- **Leave tracker respects `leaveTypes`.** Templates that use PTO instead of split vacation/sick now show the right balance pills. Templates without debit hide the debit pill.

### Changed
- README rewritten to reflect the broader audience: fire/EMS, healthcare, and self-scheduled workers.
- Wizard tagline updated: "A shift calendar that understands how you actually work."
- Day detail modal now shows the shift glyph (☀/☾) alongside the status label.

### Technical
- Database migration is idempotent: existing v1.0 profiles keep working unchanged; new `shift_type` column added via `ALTER TABLE` on first launch.
- Engine regression: all 13 original HFD tests still pass. 8 new tests cover nursing templates, rotating patterns, manual mode, and shiftType priority resolution.
- Zero breaking changes for v1.0 users.

---

## [1.0.0] — 2026-04-18

### Added
- First public release.
- Houston Fire Department 24/24/24/96 rotation preset (A/B/C/D platoons).
- Generic 24/48, 48/96, and Kelly Day presets.
- 5-step setup wizard: department → platoon → anchor date → leave balances → done.
- Monthly calendar view with status color coding: Work / Off / Kelly / Vacation / Sick / Comp / Debit.
- Day detail modal with free-text notes and one-click "mark as leave" flow.
- Leave balance tracking for vacation, sick, comp hours, and debit days. Auto-decrements when you mark a day as leave; warns when a balance would go negative.
- Full audit log of every leave adjustment with date, type, delta, and resulting balance.
- iCal (`.ics`) export — standards-compliant, works with Outlook, Google Calendar, Apple Calendar. Timed events (default) preserve the 6:30 AM → 6:30 AM overnight shift.
- Print-ready landscape PDF export of any month.
- Dark mode (default) and light mode.
- Template import/export for sharing community rotations (`.khonsu-template` files).
- Auto-update wired to GitHub Releases via `electron-updater`.
- One-click Windows installer (NSIS) and portable ZIP — both unsigned for v1.0, per-user install, no admin required.
