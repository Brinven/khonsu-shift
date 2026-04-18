/**
 * Khonsu User Manual — DOCX builder
 * Run: npm install && node build-manual.js
 * Output: ../../docs/Khonsu-User-Manual.docx
 */

const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  Header, Footer, AlignmentType, LevelFormat, HeadingLevel, BorderStyle,
  WidthType, ShadingType, PageNumber, PageBreak, TableOfContents,
  ExternalHyperlink, TabStopType, TabStopPosition,
} = require('docx');

// --- Formatting helpers -------------------------------------------------------

const GRAY_BORDER = { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' };
const BORDERS = { top: GRAY_BORDER, bottom: GRAY_BORDER, left: GRAY_BORDER, right: GRAY_BORDER };
const CELL_MARGINS = { top: 100, bottom: 100, left: 140, right: 140 };
const CELL_PAD = { width: { size: 4680, type: WidthType.DXA }, borders: BORDERS, margins: CELL_MARGINS };

const CONTENT_WIDTH = 9360; // 8.5" letter - 2x1" margins
const ACCENT = '2E75B6'; // muted blue
const ACCENT_SOFT = 'E7F0F8';
const SUBTLE_GRAY = 'F5F5F7';
const TEXT_MUTED = '6A6F78';

// Paragraph factories
const p = (text, opts = {}) => new Paragraph({
  children: [new TextRun({ text, ...opts.run })],
  spacing: { before: 80, after: 120, ...opts.spacing },
  alignment: opts.alignment,
});

const pRuns = (runs, opts = {}) => new Paragraph({
  children: runs,
  spacing: { before: 80, after: 120, ...opts.spacing },
  alignment: opts.alignment,
});

const h1 = (text, opts = {}) => new Paragraph({
  heading: HeadingLevel.HEADING_1,
  children: [new TextRun(text)],
  pageBreakBefore: opts.pageBreakBefore,
});

const h2 = (text) => new Paragraph({
  heading: HeadingLevel.HEADING_2,
  children: [new TextRun(text)],
});

const h3 = (text) => new Paragraph({
  heading: HeadingLevel.HEADING_3,
  children: [new TextRun(text)],
});

const bullet = (text) => new Paragraph({
  numbering: { reference: 'bullets', level: 0 },
  children: [new TextRun(text)],
  spacing: { before: 40, after: 40 },
});

const bulletRich = (runs) => new Paragraph({
  numbering: { reference: 'bullets', level: 0 },
  children: runs,
  spacing: { before: 40, after: 40 },
});

const numItem = (text) => new Paragraph({
  numbering: { reference: 'numbers', level: 0 },
  children: [new TextRun(text)],
  spacing: { before: 60, after: 60 },
});

const numItemRich = (runs) => new Paragraph({
  numbering: { reference: 'numbers', level: 0 },
  children: runs,
  spacing: { before: 60, after: 60 },
});

// Horizontal rule via paragraph bottom border
const hr = () => new Paragraph({
  border: {
    bottom: { style: BorderStyle.SINGLE, size: 6, color: ACCENT, space: 1 },
  },
  spacing: { before: 160, after: 160 },
  children: [new TextRun('')],
});

const blockQuote = (text) => new Paragraph({
  children: [new TextRun({ text, italics: true, color: TEXT_MUTED })],
  shading: { fill: SUBTLE_GRAY, type: ShadingType.CLEAR },
  border: {
    left: { style: BorderStyle.SINGLE, size: 12, color: ACCENT, space: 8 },
  },
  indent: { left: 220 },
  spacing: { before: 120, after: 160 },
});

const tip = (text) => pRuns([
  new TextRun({ text: '💡 Tip: ', bold: true, color: ACCENT }),
  new TextRun({ text }),
], { spacing: { before: 80, after: 120 } });

const warn = (text) => pRuns([
  new TextRun({ text: '⚠ Heads up: ', bold: true, color: 'B23A3A' }),
  new TextRun({ text }),
], { spacing: { before: 80, after: 120 } });

// Two-column information table
function kvTable(rows, opts = {}) {
  const colWidths = opts.colWidths || [3200, 6160];
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: colWidths,
    rows: rows.map(([key, value], i) => new TableRow({
      children: [
        new TableCell({
          borders: BORDERS,
          width: { size: colWidths[0], type: WidthType.DXA },
          margins: CELL_MARGINS,
          shading: { fill: i % 2 === 0 ? SUBTLE_GRAY : 'FFFFFF', type: ShadingType.CLEAR },
          children: [new Paragraph({
            children: [new TextRun({ text: key, bold: true })],
            spacing: { before: 0, after: 0 },
          })],
        }),
        new TableCell({
          borders: BORDERS,
          width: { size: colWidths[1], type: WidthType.DXA },
          margins: CELL_MARGINS,
          shading: { fill: i % 2 === 0 ? SUBTLE_GRAY : 'FFFFFF', type: ShadingType.CLEAR },
          children: [new Paragraph({
            children: [new TextRun({ text: value })],
            spacing: { before: 0, after: 0 },
          })],
        }),
      ],
    })),
  });
}

// Three-column table (e.g., template reference)
function threeColTable(headers, rows) {
  const colWidths = [3200, 3200, 2960];
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h, idx) => new TableCell({
      borders: BORDERS,
      width: { size: colWidths[idx], type: WidthType.DXA },
      margins: CELL_MARGINS,
      shading: { fill: ACCENT, type: ShadingType.CLEAR },
      children: [new Paragraph({
        children: [new TextRun({ text: h, bold: true, color: 'FFFFFF' })],
        spacing: { before: 0, after: 0 },
      })],
    })),
  });
  const dataRows = rows.map((r, i) => new TableRow({
    children: r.map((cell, idx) => new TableCell({
      borders: BORDERS,
      width: { size: colWidths[idx], type: WidthType.DXA },
      margins: CELL_MARGINS,
      shading: { fill: i % 2 === 0 ? SUBTLE_GRAY : 'FFFFFF', type: ShadingType.CLEAR },
      children: [new Paragraph({
        children: [new TextRun({ text: cell })],
        spacing: { before: 0, after: 0 },
      })],
    })),
  }));
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: colWidths,
    rows: [headerRow, ...dataRows],
  });
}

const spacer = () => new Paragraph({ children: [new TextRun('')], spacing: { before: 40, after: 40 } });
const smallMuted = (text) => new Paragraph({
  children: [new TextRun({ text, size: 18, color: TEXT_MUTED, italics: true })],
  spacing: { before: 40, after: 160 },
});

// --- Content ------------------------------------------------------------------

function buildCover() {
  return [
    new Paragraph({ spacing: { before: 2400 }, children: [new TextRun('')] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 240 },
      children: [new TextRun({ text: 'Khonsu', size: 96, bold: true, color: ACCENT })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 120 },
      children: [new TextRun({ text: 'Open-source shift calendar for 24/7 workers', size: 28, color: TEXT_MUTED })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 2400 },
      children: [new TextRun({ text: 'Fire / EMS · Healthcare · Self-scheduled roles', size: 22, color: TEXT_MUTED, italics: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 80 },
      children: [new TextRun({ text: 'User Manual', size: 36, bold: true })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 40 },
      children: [new TextRun({ text: 'Version 1.1.0', size: 22 })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 3200 },
      children: [new TextRun({ text: 'April 2026', size: 22, color: TEXT_MUTED })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: "Built by Axly's Customs  ·  MIT licensed  ·  khonsu-shift.com", size: 18, color: TEXT_MUTED })],
    }),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

function buildTOC() {
  return [
    h1('Contents'),
    new TableOfContents('Contents', { hyperlink: true, headingStyleRange: '1-3' }),
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

function buildWelcome() {
  return [
    h1('Welcome to Khonsu'),
    p("Khonsu is a free, open-source Windows desktop app that tracks shift-based work calendars for people whose schedules don't fit the 9-to-5 mold."),
    p("Firefighters, paramedics, EMTs, nurses, healthcare workers, and anyone on a rotating or self-scheduled pattern — this is for you. It handles 24-hour platoon rotations, 12-hour day and night shifts, Kelly days, debit days, weekend-only Baylor schedules, and fully manual self-scheduled work. All of it locally on your machine, with no account, no cloud, and no tracking."),
    h2('What makes Khonsu different'),
    bullet('Built for real shift patterns — HFD 24/24/24/96, nursing 3x12s, 7-on/7-off, and more shipped out of the box.'),
    bullet('Handles overnight shifts correctly — a shift starting 6:30 AM ends 6:30 AM the next day, without breaking the calendar.'),
    bullet('Day / night shift distinction for nurses and anyone else with variable start times.'),
    bullet('Leave tracking — vacation, PTO, sick, comp, and debit days, with automatic deduction and a full audit log.'),
    bullet('Export to iCal (.ics) for Outlook, Google Calendar, Apple Calendar, or print a clean PDF for the station wall.'),
    bullet('100% local — your data lives in a SQLite file in your user profile. No account. No network except user-initiated update checks.'),
    bullet('Dark mode (default) and light mode.'),
    bullet('MIT licensed and actively maintained.'),
    h2('About this manual'),
    p("This manual covers everything in Khonsu v1.1. It's written for non-technical users — if you can open a calendar app, you can follow this guide. Technical notes for curious users and contributors appear in call-out boxes."),
    tip('New to Khonsu? Jump to "Getting Started" (page 3) and run through the setup wizard. Most people are using the calendar within 2 minutes.'),
  ];
}

function buildInstall() {
  return [
    h1('Installation', { pageBreakBefore: true }),
    p("Khonsu is distributed as a standard Windows installer. No account. No admin rights required. Two flavors are available:"),
    h2('Installer (recommended)'),
    p("Download Khonsu-Setup-1.1.0-x64.exe from the Releases page:"),
    pRuns([
      new ExternalHyperlink({
        link: 'https://github.com/Brinven/khonsu-shift/releases',
        children: [new TextRun({ text: 'github.com/Brinven/khonsu-shift/releases', style: 'Hyperlink' })],
      }),
    ]),
    p("Double-click the installer. A desktop shortcut and Start menu entry are created. Khonsu installs to your user profile (no admin required)."),
    h2('Portable ZIP'),
    p("Prefer not to install? Download Khonsu-1.1.0-portable.exe — it runs directly, no install step. Your data still saves to %APPDATA%\\Khonsu. Handy for USB sticks or shared station computers."),
    h2('First-run SmartScreen warning'),
    p("Khonsu is unsigned in v1.1. On first launch you may see a Windows SmartScreen warning (\"Windows protected your PC\"). Click \"More info,\" then \"Run anyway.\" We plan to code-sign future releases to eliminate this step."),
    warn("This warning is normal for new apps from small developers. Khonsu's source code is public on GitHub — you can review it or build from source yourself if you want to be extra cautious."),
    h2('System requirements'),
    new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun('')] }),
    kvTable([
      ['Operating system', 'Windows 10 or 11 (64-bit)'],
      ['Disk space', '~250 MB installed'],
      ['RAM', '4 GB recommended'],
      ['Display', '1280 × 720 or higher'],
      ['Network', 'Not required. Optional for update checks.'],
    ]),
    spacer(),
    p("Linux and macOS builds exist as a side-effect of Electron and work, but are unofficial for v1.1."),
  ];
}

function buildFirstLaunch() {
  return [
    h1('Getting Started', { pageBreakBefore: true }),
    p("The first time you launch Khonsu, a five-step setup wizard appears. It takes about 60 seconds. You can re-run it anytime from Settings."),
    h2('Step 1 — Pick your work pattern'),
    p("Khonsu groups templates into three categories:"),
    bulletRich([new TextRun({ text: 'Fire / EMS — ', bold: true }), new TextRun("HFD 24/24/24/96, generic 24/48, 48/96, and Kelly day patterns.")]),
    bulletRich([new TextRun({ text: 'Healthcare / Nursing — ', bold: true }), new TextRun("3x12 day or night, 5x8 day or night, Baylor, rotating day/night 12s, 7-on/7-off.")]),
    bulletRich([new TextRun({ text: 'Self-Scheduled — ', bold: true }), new TextRun("For PRN, float-pool, per-diem, or anyone without a fixed rotation. Calendar starts blank; you tap days to add shifts.")]),
    p("Click a template to select it, then click Next. If your department or unit uses a pattern that isn't in the list, pick the closest match — you can import custom templates later, or contribute one (see \"Contributing a Template\" on page 15)."),
    h2('Step 2 — Pick your platoon (if applicable)'),
    p("For fire/EMS templates with multiple platoons (HFD, generic multi-platoon), the wizard asks which platoon you're on (A, B, C, or D). This determines which days of the cycle are YOUR work days versus the other platoons'. For templates with a single rotation (most nursing templates), this step is skipped automatically."),
    h2('Step 3 — Day or night shift? (if applicable)'),
    p("If the template supports both day and night shifts (Baylor, 7-on/7-off), the wizard shows a day-or-night picker. Pick the shift type you typically work — this sets your default start time. You can still adjust individual days from the calendar later."),
    h2('Step 4 — Anchor date'),
    p("This is the most important step. Pick the first date YOU are scheduled to work. Khonsu back-calculates the rest of your cycle from this date."),
    tip("Check your station's posted schedule, a recent pay stub, or your unit's calendar. Even better: ask a coworker on the same platoon or shift which date they started their last rotation."),
    p("For self-scheduled mode, this step is skipped — there's no fixed anchor to pick from, since you'll be manually entering each shift."),
    h2('Step 5 — Leave balances (optional)'),
    p("Enter your current leave balances if you want to track them. Fields shown depend on your template:"),
    bulletRich([new TextRun({ text: 'Fire/EMS templates: ', bold: true }), new TextRun("Vacation hours, sick hours, comp hours, debit days.")]),
    bulletRich([new TextRun({ text: 'Healthcare templates: ', bold: true }), new TextRun("PTO hours, sick hours.")]),
    bulletRich([new TextRun({ text: 'Self-Scheduled: ', bold: true }), new TextRun("All four (PTO, vacation, sick, comp).")]),
    p("Leave the fields at zero if you don't track them — you can edit them anytime. Click Next to finish."),
    h2("Step 6 — You're set"),
    p("Confirmation screen. Click Open Calendar. Your monthly calendar populates immediately with your pattern."),
  ];
}

function buildCalendar() {
  return [
    h1('Using the Calendar', { pageBreakBefore: true }),
    p("The main calendar shows your current month. Navigation, export buttons, and settings are in the top toolbar."),
    h2('Monthly navigation'),
    new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun('')] }),
    kvTable([
      ['‹ (left arrow)', 'Previous month'],
      ['› (right arrow)', 'Next month'],
      ['Today', 'Jump to current month'],
      ['Year picker', 'Jump to any year within ±3 years'],
    ]),
    spacer(),
    h2('Reading a day cell'),
    p("Each day cell shows:"),
    bullet("Day number (top-left)"),
    bullet("Status chip (Work, Off, Kelly, Vacation, Sick, Comp, or Debit)"),
    bullet("Shift times (for work days — e.g., 07:00 → 19:00)"),
    bullet("Platoon letter or shift type tag (for fire/EMS work days)"),
    bullet("Sun (☀) or moon (☾) glyph (if day/night appearance setting is \"Subtle accent\")"),
    bullet("Blue dot in the top-right corner (indicates you've added a note to that day)"),
    p("The current day is outlined with a thicker blue border. Off-month days (trailing from previous or leading into next month) are dimmed."),
    h2('Status colors'),
    new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun('')] }),
    threeColTable(
      ['Status', 'Color', 'Meaning'],
      [
        ['Work', 'Red', "You're on shift"],
        ['Off', 'Dark green', 'Off duty'],
        ['Kelly', 'Blue', 'Kelly day (contract off day)'],
        ['Vacation', 'Orange', 'Vacation / PTO day'],
        ['Sick', 'Light teal', 'Sick day'],
        ['Comp', 'Purple-gray', 'Comp time day'],
        ['Debit', 'Amber', 'Debit day used'],
      ]
    ),
    spacer(),
    h2('Day detail modal'),
    p("Click any day to open its detail modal. From here you can:"),
    bullet('Read the shift status, time, and any existing note'),
    bullet('Add or edit a free-text note (auto-saved on close)'),
    bullet('Mark the day as vacation/PTO, sick, comp, or debit'),
    bullet('Clear any override you previously applied (returns the day to its engine-calculated status)'),
    bullet('Add a work shift (self-scheduled mode only — see next section)'),
    p("Press Escape or click outside the modal to close without saving. Click Save note to persist a note you've typed."),
    h2('Adding notes'),
    p("Notes live on individual days. They're searchable in the leave log and appear in the day cell as a small blue dot in the top-right corner. Notes are plain text — no formatting — and are capped at your screen's realistic reading length. Good uses:"),
    bullet('"Training at HQ — class 2A"'),
    bullet('"Swapped with Marcus — he covered the night"'),
    bullet('"On-call for supervisor"'),
    bullet('"Court appearance at 10 AM"'),
  ];
}

function buildLeaveTracking() {
  return [
    h1('Leave Tracking', { pageBreakBefore: true }),
    p("Khonsu tracks your accrued leave balances and decrements them automatically when you mark a day as leave. All changes are logged to an audit trail you can review anytime."),
    h2('Balance bar'),
    p("The balance bar sits at the top of the calendar, under the toolbar. Each pill shows one leave type and your current balance. Pills shown depend on your template:"),
    bulletRich([new TextRun({ text: 'Fire/EMS templates: ', bold: true }), new TextRun("Vacation, Sick, Comp, Debit.")]),
    bulletRich([new TextRun({ text: 'Healthcare templates: ', bold: true }), new TextRun("PTO, Sick.")]),
    bulletRich([new TextRun({ text: 'Self-Scheduled: ', bold: true }), new TextRun("PTO, Vacation, Sick, Comp.")]),
    p("Hours are shown with an \"h\" suffix; debit days with a \"d\" suffix. Balances that would go negative display in red as a warning — they're still saved, but Khonsu will let you know you've overdrawn."),
    h2('Marking a day as leave'),
    p("Click a day → click one of the leave buttons in the detail modal (Vacation, Sick, Comp, or Debit). Khonsu will:"),
    numItem("Create an override record for that date."),
    numItem("Deduct the correct hours (or 1 day for debit) from the right balance."),
    numItem("Record the transaction in the leave log."),
    numItem("Warn you via a banner toast if the deduction would make your balance go negative (saved anyway — this is just a heads-up)."),
    p("The day cell changes color to reflect the new leave status (orange for vacation, teal for sick, etc.)."),
    h2('Manual balance adjustments'),
    p("Click any balance pill in the top bar to open an adjustment dialog. Enter a positive or negative number (and an optional note), and click Apply. Typical uses:"),
    bullet('Annual refresh when your HR system rolls over'),
    bullet('Correcting a balance after your department updated the books'),
    bullet('Adding new accrual for a pay period'),
    bullet('Removing hours you used but forgot to log'),
    p("Every adjustment is logged to the leave log with a note."),
    h2('Leave log'),
    p("Click \"Leave log\" on the far right of the balance bar to see the audit trail. Every leave transaction is shown with date, type, hours delta, resulting balance, and any note you entered. The most recent 500 entries are shown. Useful for:"),
    bullet('Reconciling against your department\'s records'),
    bullet('Reviewing your leave patterns over time'),
    bullet('Catching any data entry mistakes'),
    h2('HFD debit day auto-accrual'),
    p("For Houston Fire Department profiles, Khonsu has a list of designated HFD holidays. If you work a shift on one of these holidays, you automatically earn a debit day — it'll show up in your balance without any action from you."),
    smallMuted("HFD holidays are listed in the template file. If the list changes, contributors can submit a PR to update it. See the CONTRIBUTING.md in the repo."),
  ];
}

function buildSelfScheduled() {
  return [
    h1('Self-Scheduled Mode', { pageBreakBefore: true }),
    p("If your work doesn't follow a fixed rotation — PRN nursing, float-pool, per-diem, contractor work, or similar — Khonsu's Self-Scheduled mode lets you build your calendar one shift at a time."),
    h2('What it does'),
    p("When you pick the Self-Scheduled template in the setup wizard, Khonsu skips the anchor-date and platoon steps. Your calendar opens with every day set to Off. You manually tap days to add work shifts."),
    h2('Adding a work shift'),
    numItem("Click the day you want to work."),
    numItem("In the day detail modal, click either ☀ Day shift or ☾ Night shift under \"Add a work shift.\""),
    numItem("The day's status immediately changes to Work with the appropriate start time (from your wizard selection — usually 07:00 for day, 19:00 for night)."),
    p("Add as many shifts as you want, in any pattern."),
    h2('Editing or removing a shift'),
    p("Click the day → click \"Clear override\" at the bottom of the modal. The day returns to Off. To change from day to night (or vice versa), clear the override and re-add with the other button."),
    h2('Notes still work'),
    p("You can add notes to any day — work or off — regardless of self-scheduled status. Notes persist even if you clear the override."),
    h2('Leave balances still work'),
    p("You can still mark a day as vacation, PTO, sick, or comp in Self-Scheduled mode. Self-Scheduled is the only template that shows all four leave types plus PTO, because anyone could be using this mode."),
    tip("Self-Scheduled mode is perfect for fire/EMS officers who don't work a standard rotation, or for anyone covering shifts on an irregular basis. The calendar stays accurate because YOU control what goes on it."),
  ];
}

function buildExport() {
  return [
    h1('Exporting Your Calendar', { pageBreakBefore: true }),
    p("Khonsu exports in two formats: iCal for syncing with other calendars, and PDF for printing."),
    h2('iCal export'),
    p("Click \"Export iCal\" in the top toolbar. A Save dialog opens. Choose a location and click Save. Khonsu generates a standards-compliant .ics file containing all your shifts for the current year (by default)."),
    h3('Importing into other calendar apps'),
    bulletRich([new TextRun({ text: 'Microsoft Outlook: ', bold: true }), new TextRun("File → Open & Export → Import/Export → Import an iCalendar (.ics) file.")]),
    bulletRich([new TextRun({ text: 'Google Calendar: ', bold: true }), new TextRun("Settings → Import & export → Import → select the .ics file.")]),
    bulletRich([new TextRun({ text: 'Apple Calendar: ', bold: true }), new TextRun("File → Import → select the .ics file.")]),
    bulletRich([new TextRun({ text: 'Windows Calendar app: ', bold: true }), new TextRun("Double-click the .ics file; it should open the Calendar app automatically.")]),
    h3('Timed vs all-day events'),
    p("By default, Khonsu exports each shift as a timed event spanning the exact start and end times — including overnight shifts that cross midnight. A 19:00 Monday night shift will show as starting Monday at 19:00 and ending Tuesday at 07:00, which is how most calendar apps display overnight work correctly."),
    h2('PDF export'),
    p("Click \"Export PDF\" in the top toolbar to export the current month. Khonsu generates a landscape US Letter PDF with:"),
    bullet('Full month grid in color'),
    bullet('Your template name and platoon / shift type in the header'),
    bullet('Status legend at the bottom'),
    bullet('Shift times printed in each work cell'),
    bullet('Notes printed in cell (truncated to one line if long)'),
    p("Perfect for posting on the station bulletin board, tucking in a locker, or giving to a family member so they know when you're working."),
    tip("For a full-year print, export each month separately. A 12-page stapled printout is surprisingly useful for planning around a partner's or kid's schedule."),
  ];
}

function buildTemplates() {
  return [
    h1('Templates', { pageBreakBefore: true }),
    p("A template defines a work pattern — how long the cycle is, which days are work vs off, what time shifts start, and how many platoons rotate through it. Khonsu ships with 11 built-in templates."),
    h2('Built-in templates'),
    new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun('')] }),
    threeColTable(
      ['Name', 'Cycle', 'Notes'],
      [
        ['HFD 24/24/24/96', '8-day, 4 platoons', 'Houston Fire Department. 24hr shifts, A/B/C/D platoons offset by 1 day each.'],
        ['Generic 24/48', '3-day, 3 platoons', 'Classic 24 on / 48 off firefighter schedule.'],
        ['Generic 48/96', '6-day, 3 platoons', 'Two consecutive 24s, four days off.'],
        ['Generic Kelly Day', '27-day, 3 platoons', '24/48 with a Kelly day every 9th shift.'],
        ['Nursing 3x12 Day', '7-day, 1 group', 'Three consecutive 12hr day shifts, then four off. 07:00 start.'],
        ['Nursing 3x12 Night', '7-day, 1 group', 'Three consecutive 12hr night shifts, then four off. 19:00 start.'],
        ['Nursing 5x8 Day', '7-day', 'Office / clinic schedule — Mon-Fri, 08:00 start.'],
        ['Nursing 5x8 Night', '7-day', 'Mon-Fri, 8-hour nights. 23:00 start.'],
        ['Nursing Baylor', '7-day', 'Weekend-only two 12s (Sat + Sun). Day or night.'],
        ['Nursing Rotating 12s', '14-day', 'Week of day shifts, week of night shifts. Auto-alternates.'],
        ['Nursing 7-on/7-off', '14-day', 'Seven consecutive 12s, then seven off. Day or night.'],
        ['Self-Scheduled', 'n/a (manual)', "Blank calendar; tap days to add shifts. For PRN, float pool, per diem."],
      ]
    ),
    spacer(),
    h2('Importing a custom template'),
    p("Settings → Templates → Import template. Select a .khonsu-template or .json file. The template is added to your list and appears in the wizard next time you run setup."),
    h2('Exporting a template'),
    p("Settings → Templates → click Export next to any template. Saves to a .khonsu-template file you can share with a coworker, paste into a Reddit comment, or submit as a PR to the Khonsu repo."),
    h2('Contributing a template'),
    p("If your department, hospital, or unit uses a rotation Khonsu doesn't ship, please share it. The JSON format is documented in CONTRIBUTING.md in the repo. Steps:"),
    numItem("Copy an existing template in the templates/ folder as a starting point."),
    numItem("Edit the JSON to match your rotation: cycle length, days, shift start, etc."),
    numItem("Test it locally by dropping the file in your templates/ folder and relaunching."),
    numItem("Open a pull request on GitHub, or open an issue with the JSON pasted in."),
    p("Even easier: open a GitHub issue using the \"Department template contribution\" template — you describe your rotation in plain English and a maintainer writes the JSON for you."),
  ];
}

function buildSettings() {
  return [
    h1('Settings', { pageBreakBefore: true }),
    p("Click Settings in the top-right of the calendar to open the settings screen."),
    h2('Appearance'),
    bulletRich([new TextRun({ text: 'Theme — ', bold: true }), new TextRun("Dark (default) or Light.")]),
    bulletRich([new TextRun({ text: 'First day of week — ', bold: true }), new TextRun("Sunday (default) or Monday. Affects how the calendar grid is laid out.")]),
    bulletRich([new TextRun({ text: 'Day / night shift appearance — ', bold: true }), new TextRun("Three modes:")]),
    new Paragraph({
      numbering: { reference: 'bullets', level: 1 },
      children: [new TextRun({ text: 'Subtle accent (default) — colored top border on each work cell (warm yellow for day, cool indigo for night) plus a sun or moon glyph in the chip.', size: 22 })],
      spacing: { before: 40, after: 40 },
    }),
    new Paragraph({
      numbering: { reference: 'bullets', level: 1 },
      children: [new TextRun({ text: 'Distinct tint — whole cell gets a warm (day) or cool (night) background wash. Most visible option.', size: 22 })],
      spacing: { before: 40, after: 40 },
    }),
    new Paragraph({
      numbering: { reference: 'bullets', level: 1 },
      children: [new TextRun({ text: "Text only — no visual; shift times in each cell are the only indicator. Cleanest look.", size: 22 })],
      spacing: { before: 40, after: 40 },
    }),
    h2('Profile'),
    bulletRich([new TextRun({ text: 'Re-run setup wizard — ', bold: true }), new TextRun("Restart the wizard to change templates, platoons, or anchor dates. Existing leave balances and overrides are preserved.")]),
    bulletRich([new TextRun({ text: 'Reset profile & data — ', bold: true }), new TextRun("DESTRUCTIVE. Wipes your profile, all day overrides, and the leave log. Templates are preserved. Use only if you want to completely start over.")]),
    warn("Reset cannot be undone. If you want a clean start without losing data, back up %APPDATA%\\Khonsu\\khonsu.db first."),
    h2('Templates'),
    p("Manage your template library. Built-in templates can be exported but not deleted. Custom templates can be exported or deleted."),
    h2('Updates'),
    p("Click \"Check for updates\" to see if a newer version is on GitHub Releases. If one is found, Khonsu downloads it in the background. Once downloaded, click \"Install & restart\" to apply."),
    p("Khonsu does NOT force updates. You're always in control of when to install."),
    h2('About'),
    p("Shows your current Khonsu version, license, and a link to the GitHub repo."),
  ];
}

function buildData() {
  return [
    h1('Data & Privacy', { pageBreakBefore: true }),
    p("Khonsu takes privacy seriously. Here's exactly what happens with your data."),
    h2('Where your data lives'),
    new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun('')] }),
    kvTable([
      ['Database file', '%APPDATA%\\Khonsu\\khonsu.db (SQLite)'],
      ['Settings file', 'Same SQLite database, app_settings table'],
      ['Exports you save', 'Wherever you chose in the Save dialog'],
      ['Crash logs / telemetry', 'None. Khonsu does not collect any.'],
    ]),
    spacer(),
    h2('Network activity'),
    p("Khonsu makes network requests in exactly two scenarios:"),
    numItem('You click "Check for updates" in Settings. Khonsu contacts github.com to compare your version against the latest release.'),
    numItem('If an update is available and you clicked check, Khonsu downloads the new installer from GitHub Releases.'),
    p("Khonsu never transmits your profile, your shifts, your notes, or any other personal data. Auto-updates can be disabled by simply not clicking \"Check for updates\" — Khonsu never pushes an update automatically."),
    h2('Backing up your data'),
    p("Copy %APPDATA%\\Khonsu\\khonsu.db to a backup location periodically. The file is small (typically under 1 MB) and contains everything: profile, overrides, leave log, custom templates, and settings."),
    tip("To restore: quit Khonsu, copy your backup file over %APPDATA%\\Khonsu\\khonsu.db, and relaunch."),
    h2('Moving to a new computer'),
    numItem("Install Khonsu on the new computer."),
    numItem("Quit it immediately after the first launch."),
    numItem("Copy your old %APPDATA%\\Khonsu\\khonsu.db file to the same location on the new machine."),
    numItem("Launch Khonsu — everything's there, no setup wizard needed."),
  ];
}

function buildTroubleshooting() {
  return [
    h1('Troubleshooting', { pageBreakBefore: true }),
    h2('My shifts are on the wrong days'),
    p("This almost always means your anchor date is off by one day, or you picked the wrong platoon. Check:"),
    numItem("Settings → Re-run setup wizard. Change the anchor date or platoon and see if that fixes it."),
    numItem("Cross-reference with your station's posted schedule or a recent pay stub."),
    numItem("If a single specific date is wrong, click it and use \"Clear override\" in case you accidentally saved an override."),
    h2("The calendar is empty or shows \"Complete setup\""),
    p("Your profile isn't saved. Re-run the wizard from Settings → Re-run setup wizard, or click the Settings button and then the wizard button."),
    h2('Update check fails'),
    p("You may be offline, or GitHub is temporarily unreachable. Try again later. Khonsu works completely offline otherwise — updates are optional."),
    h2('\"Windows protected your PC\" warning on first run'),
    p("Normal for unsigned apps. Click \"More info\" → \"Run anyway.\" See Installation → First-run SmartScreen warning for details."),
    h2('Dark mode / light mode won\'t stick'),
    p("Settings are saved to the SQLite database. If the database file is read-only or the folder permissions are wrong, Khonsu can't write settings. Check %APPDATA%\\Khonsu\\ exists and is writable."),
    h2('iCal export imported into Outlook but times look wrong'),
    p("This usually means a timezone mismatch. Khonsu generates timed events in your machine's local timezone. Make sure Outlook's timezone matches your Windows timezone."),
    h2('Overnight shift shows on the wrong day'),
    p("A 19:00 Monday night shift correctly displays on Monday in Khonsu, even though it ends Tuesday morning. This is intentional — the shift \"belongs\" to the day it starts. In iCal export, the end time crosses midnight correctly."),
    h2('None of the above — still broken'),
    p("Open a GitHub issue:"),
    pRuns([
      new ExternalHyperlink({
        link: 'https://github.com/Brinven/khonsu-shift/issues',
        children: [new TextRun({ text: 'github.com/Brinven/khonsu-shift/issues', style: 'Hyperlink' })],
      }),
    ]),
    p("Include your Khonsu version, Windows version, template/platoon, anchor date, and what's happening vs what you expected. Screenshots help a lot."),
  ];
}

function buildGlossary() {
  return [
    h1('Glossary', { pageBreakBefore: true }),
    p("Terms used throughout Khonsu and this manual, in plain English."),
    new Paragraph({ spacing: { before: 80, after: 80 }, children: [new TextRun('')] }),
    kvTable([
      ['Anchor date', "The first date on which the chosen pattern's \"day zero\" occurs. Khonsu calculates every past and future date relative to this."],
      ['Cycle', "The repeating pattern of work and off days. For HFD, it's 8 days. For nursing 3x12, it's 7 days. The cycle length is declared in each template."],
      ['Platoon', "In multi-group rotations, one of several teams (A/B/C/D, etc.) that rotate through the same cycle offset from each other. Your platoon determines which days of the cycle are YOUR work days."],
      ['Platoon offset', "How many days behind the anchor platoon a given platoon is. B with offset +1 means B is one day behind A in the cycle."],
      ['Kelly day', "A scheduled off day built into a rotation to reduce average weekly hours to a contract-mandated level. Common in fire departments."],
      ['Debit day', "Specific to HFD: a floating day off earned by working on a designated holiday. Auto-accrued by Khonsu when a work shift lands on an HFD holiday."],
      ['PTO', "Paid Time Off. Combined vacation + sick bank, common in healthcare. Khonsu uses PTO for templates with leaveTypes including \"pto\"; otherwise vacation and sick are tracked separately."],
      ['Override', "A manual change to a specific date that takes precedence over the engine-calculated status (e.g., you marked a work day as vacation). Stored in day_overrides."],
      ['Shift type', "Day (starts in the morning) or night (starts in the evening, often crosses midnight). Drives the visual distinction and default start times."],
      ['Self-scheduled', "A work pattern with no fixed cycle. The user picks each shift manually. In Khonsu, this is patternType:manual."],
      ['Template', "A JSON file describing a work pattern. Includes cycle length, days, shift times, platoons, leave types, and optional holidays. Khonsu ships 12 built-in templates."],
      ['iCal', "A standardized calendar file format (.ics). Imports into Outlook, Google Calendar, Apple Calendar, and most other calendar apps."],
    ]),
  ];
}

function buildSupport() {
  return [
    h1('Support & Contributing', { pageBreakBefore: true }),
    h2('Getting help'),
    p("Khonsu is an open-source project. Support happens on GitHub:"),
    pRuns([
      new ExternalHyperlink({
        link: 'https://github.com/Brinven/khonsu-shift',
        children: [new TextRun({ text: 'github.com/Brinven/khonsu-shift', style: 'Hyperlink' })],
      }),
    ]),
    p("Open an issue if you hit a bug, want to request a feature, or need a question answered. Response times are best-effort — this is a passion project."),
    h2('Contributing'),
    p("The easiest and most valuable contribution is a new department or unit template. See CONTRIBUTING.md in the repo for the JSON format — it's one file, and you don't need to know JavaScript to submit one."),
    p("Code contributions are welcome too. Keep the stack as-is: Electron, vanilla HTML/CSS/JS, SQLite via better-sqlite3. No frameworks, no build tooling, no telemetry."),
    h2('Stay in touch'),
    bullet('GitHub: github.com/Brinven/khonsu-shift'),
    bullet('Website: khonsu-shift.com'),
    bullet("Built by: Axly's Customs"),
    bullet('License: MIT (use it, fork it, sell modified versions if you want — attribution appreciated)'),
    hr(),
    p(""),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 480 },
      children: [new TextRun({ text: "Thank you for using Khonsu.", size: 28, italics: true, color: ACCENT })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 80 },
      children: [new TextRun({ text: "Stay safe out there.", size: 22, italics: true, color: TEXT_MUTED })],
    }),
  ];
}

// --- Document -----------------------------------------------------------------

function build() {
  const children = [
    ...buildCover(),
    ...buildTOC(),
    ...buildWelcome(),
    ...buildInstall(),
    ...buildFirstLaunch(),
    ...buildCalendar(),
    ...buildLeaveTracking(),
    ...buildSelfScheduled(),
    ...buildExport(),
    ...buildTemplates(),
    ...buildSettings(),
    ...buildData(),
    ...buildTroubleshooting(),
    ...buildGlossary(),
    ...buildSupport(),
  ];

  const doc = new Document({
    creator: "Axly's Customs",
    title: "Khonsu User Manual",
    description: "User manual for Khonsu, the open-source shift calendar for first responders and healthcare workers.",
    styles: {
      default: {
        document: { run: { font: 'Arial', size: 22 } },
      },
      paragraphStyles: [
        {
          id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 36, bold: true, color: ACCENT, font: 'Arial' },
          paragraph: {
            spacing: { before: 400, after: 240 },
            outlineLevel: 0,
            border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: ACCENT, space: 4 } },
          },
        },
        {
          id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 28, bold: true, font: 'Arial', color: '1A1D23' },
          paragraph: { spacing: { before: 280, after: 120 }, outlineLevel: 1 },
        },
        {
          id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
          run: { size: 24, bold: true, font: 'Arial', color: '3A4252' },
          paragraph: { spacing: { before: 200, after: 80 }, outlineLevel: 2 },
        },
        {
          id: 'Hyperlink', name: 'Hyperlink', basedOn: 'Normal',
          run: { color: ACCENT, underline: {} },
        },
      ],
    },
    numbering: {
      config: [
        {
          reference: 'bullets',
          levels: [
            {
              level: 0, format: LevelFormat.BULLET, text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
            {
              level: 1, format: LevelFormat.BULLET, text: '◦',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 1440, hanging: 360 } } },
            },
          ],
        },
        {
          reference: 'numbers',
          levels: [
            {
              level: 0, format: LevelFormat.DECIMAL, text: '%1.',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } },
            },
          ],
        },
      ],
    },
    sections: [{
      properties: {
        page: {
          size: { width: 12240, height: 15840 }, // US Letter
          margin: { top: 1440, right: 1440, bottom: 1440, left: 1440 }, // 1"
        },
      },
      headers: {
        default: new Header({
          children: [
            new Paragraph({
              tabStops: [{ type: TabStopType.RIGHT, position: TabStopPosition.MAX }],
              children: [
                new TextRun({ text: 'Khonsu User Manual', size: 18, color: TEXT_MUTED }),
                new TextRun({ text: '\tv1.1.0', size: 18, color: TEXT_MUTED }),
              ],
              border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC', space: 4 } },
            }),
          ],
        }),
      },
      footers: {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC', space: 4 } },
              children: [
                new TextRun({ text: "Axly's Customs  ·  khonsu-shift.com  ·  Page ", size: 18, color: TEXT_MUTED }),
                new TextRun({ children: [PageNumber.CURRENT], size: 18, color: TEXT_MUTED }),
                new TextRun({ text: ' of ', size: 18, color: TEXT_MUTED }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 18, color: TEXT_MUTED }),
              ],
            }),
          ],
        }),
      },
      children,
    }],
  });

  return doc;
}

// --- Main ---------------------------------------------------------------------

const outDir = path.resolve(__dirname, '..', '..', 'docs');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'Khonsu-User-Manual.docx');

const doc = build();
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(outPath, buf);
  console.log(`Wrote ${outPath} (${buf.length} bytes)`);
}).catch((err) => {
  console.error('Failed to build manual:', err);
  process.exit(1);
});
