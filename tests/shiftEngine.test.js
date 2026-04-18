'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const fs = require('fs');

const {
  getShiftStatus,
  getMonthStatuses,
  daysBetweenUTC,
  daysInMonth,
  addMinutesToTime,
} = require('../main/engine/shiftEngine');

const templatesDir = path.join(__dirname, '..', 'templates');
const loadTemplate = (name) => JSON.parse(fs.readFileSync(path.join(templatesDir, name), 'utf8'));

const hfdPattern = loadTemplate('hfd.json');
const kellyPattern = loadTemplate('generic-kelly.json');
const nurseDayPattern = loadTemplate('nurse-3x12-day.json');
const nurseNightPattern = loadTemplate('nurse-3x12-night.json');
const nurseBaylorPattern = loadTemplate('nurse-baylor.json');
const nurseRotatingPattern = loadTemplate('nurse-rotating-12.json');
const selfScheduledPattern = loadTemplate('self-scheduled.json');

function withAnchor(pattern, anchor) {
  return { ...pattern, anchorDate: anchor };
}

test('daysBetweenUTC — simple cases', () => {
  assert.equal(daysBetweenUTC('2026-01-01', '2026-01-02'), 1);
  assert.equal(daysBetweenUTC('2026-01-01', '2026-01-01'), 0);
  assert.equal(daysBetweenUTC('2026-01-02', '2026-01-01'), -1);
  assert.equal(daysBetweenUTC('2026-01-01', '2026-12-31'), 364);
  assert.equal(daysBetweenUTC('2025-12-31', '2026-01-01'), 1);
});

test('daysInMonth — including leap year', () => {
  assert.equal(daysInMonth(2026, 1), 31);
  assert.equal(daysInMonth(2026, 2), 28);
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2026, 4), 30);
  assert.equal(daysInMonth(2026, 12), 31);
});

test('addMinutesToTime — 24h wrap', () => {
  assert.equal(addMinutesToTime('06:30', 24 * 60), '06:30');
  assert.equal(addMinutesToTime('23:30', 60), '00:30');
  assert.equal(addMinutesToTime('00:00', 30), '00:30');
});

test('HFD Platoon A — anchor date is a work day', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  const profile = { platoon: 'A' };
  const r = getShiftStatus('2026-01-01', profile, pattern);
  assert.equal(r.status, 'work');
  assert.equal(r.cyclePos, 0);
  assert.equal(r.shiftStart, '06:30');
  assert.equal(r.shiftDurationHours, 24);
});

test('HFD Platoon A — day 1 is off, day 2 is work (24/24/24/96)', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  const profile = { platoon: 'A' };
  assert.equal(getShiftStatus('2026-01-02', profile, pattern).status, 'off');
  assert.equal(getShiftStatus('2026-01-03', profile, pattern).status, 'work');
  assert.equal(getShiftStatus('2026-01-04', profile, pattern).status, 'off');
  assert.equal(getShiftStatus('2026-01-05', profile, pattern).status, 'work');
  // 96-hour block off
  assert.equal(getShiftStatus('2026-01-06', profile, pattern).status, 'off');
  assert.equal(getShiftStatus('2026-01-07', profile, pattern).status, 'off');
  assert.equal(getShiftStatus('2026-01-08', profile, pattern).status, 'off');
  // Cycle restarts — day 9 of calendar = day 0 of cycle
  assert.equal(getShiftStatus('2026-01-09', profile, pattern).status, 'work');
});

test('HFD Platoon B — offset by 1 day from Platoon A', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  const profileA = { platoon: 'A' };
  const profileB = { platoon: 'B' };
  // B's first work day should be A's day 1 (one day later)
  assert.equal(getShiftStatus('2026-01-01', profileB, pattern).status, 'off');
  assert.equal(getShiftStatus('2026-01-02', profileB, pattern).status, 'work');
  // B on 2026-01-02 == A on 2026-01-01
  const a1 = getShiftStatus('2026-01-01', profileA, pattern);
  const b2 = getShiftStatus('2026-01-02', profileB, pattern);
  assert.equal(a1.cyclePos, b2.cyclePos);
});

test('HFD Platoons A/B/C/D — all distinct cycle positions on same date', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  const positions = ['A','B','C','D'].map(
    p => getShiftStatus('2026-01-01', { platoon: p }, pattern).cyclePos
  );
  // A=0, B=cycle-1=7, C=6, D=5 because we SUBTRACT offset (see engine)
  // verify they're all distinct
  assert.equal(new Set(positions).size, 4);
});

test('Date before anchor — negative offset handled', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  const profile = { platoon: 'A' };
  // 2025-12-31 is one day before anchor; expected cycle position: 7 (last of 8-day cycle)
  const r = getShiftStatus('2025-12-31', profile, pattern);
  assert.equal(r.cyclePos, 7);
  assert.equal(r.status, 'off');
  // 10 days before anchor (dayOffset = -10, cycle length 8, bumped to 8→6)
  // -10 + 2*8 = 6
  const r2 = getShiftStatus('2025-12-22', profile, pattern);
  assert.equal(r2.cyclePos, 6);
});

test('DST boundary — 2026-03-08 (spring forward) and 2026-11-01 (fall back) land on stable cycle positions', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  const profile = { platoon: 'A' };
  // 2026-03-08: 66 days after Jan 1, 66 % 8 = 2, which is 'work'
  const dst1 = getShiftStatus('2026-03-08', profile, pattern);
  assert.equal(dst1.cyclePos, 2);
  assert.equal(dst1.status, 'work');
  // 2026-11-01: 304 days after Jan 1, 304 % 8 = 0, which is 'work'
  const dst2 = getShiftStatus('2026-11-01', profile, pattern);
  assert.equal(dst2.cyclePos, 0);
  assert.equal(dst2.status, 'work');
  // Day after each DST boundary should still shift by exactly 1 in cycle
  const after1 = getShiftStatus('2026-03-09', profile, pattern);
  assert.equal(after1.cyclePos, 3);
  const after2 = getShiftStatus('2026-11-02', profile, pattern);
  assert.equal(after2.cyclePos, 1);
});

test('No anchor — returns unknown with reason', () => {
  const pattern = { ...hfdPattern, anchorDate: null };
  const profile = { platoon: 'A' };
  const r = getShiftStatus('2026-06-15', profile, pattern);
  assert.equal(r.status, 'unknown');
  assert.equal(r.reason, 'no_anchor');
});

test('getMonthStatuses — correct length and order', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  const profile = { platoon: 'A' };
  const statuses = getMonthStatuses(2026, 1, profile, pattern);
  assert.equal(statuses.length, 31);
  assert.equal(statuses[0].date, '2026-01-01');
  assert.equal(statuses[30].date, '2026-01-31');
  // Work days in January for Platoon A anchored on Jan 1:
  //   cyclePos 0, 2, 4 in each 8-day block → 3 work days per cycle.
  //   Jan has 31 days → ~3.875 cycles → 11-12 work days range expected.
  const workCount = statuses.filter((s) => s.status === 'work').length;
  assert.ok(workCount >= 10 && workCount <= 14, `workCount out of range: ${workCount}`);
});

test('Kelly day appears on expected cycle position', () => {
  const pattern = withAnchor(kellyPattern, '2026-01-01');
  const profile = { platoon: 'A' };
  // Day 24 in the 27-day cycle is the kelly day; from 2026-01-01, that is 2026-01-25
  const r = getShiftStatus('2026-01-25', profile, pattern);
  assert.equal(r.cyclePos, 24);
  assert.equal(r.status, 'kelly');
});

test('Invalid ISO date throws loudly', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  assert.throws(() => getShiftStatus('not-a-date', { platoon: 'A' }, pattern), /Invalid ISO date/);
});

// =================== M9 — Nursing / Healthcare / Manual mode ===================

test('Nurse 3x12 Day — 07:00 start, 19:00 end, shiftType=day on work days', () => {
  const pattern = withAnchor(nurseDayPattern, '2026-01-05'); // Mon
  const profile = { platoon: 'day' };
  const r = getShiftStatus('2026-01-05', profile, pattern);
  assert.equal(r.status, 'work');
  assert.equal(r.shiftStart, '07:00');
  assert.equal(r.shiftEnd, '19:00');
  assert.equal(r.shiftType, 'day');
  assert.equal(r.shiftDurationHours, 12);

  // Day 3 of cycle = off
  const off = getShiftStatus('2026-01-08', profile, pattern);
  assert.equal(off.status, 'off');
  assert.equal(off.shiftStart, null);
  assert.equal(off.shiftType, null);
});

test('Nurse 3x12 Night — 19:00 start, 07:00 end (crosses midnight), shiftType=night', () => {
  const pattern = withAnchor(nurseNightPattern, '2026-01-05');
  const profile = { platoon: 'night' };
  const r = getShiftStatus('2026-01-05', profile, pattern);
  assert.equal(r.status, 'work');
  assert.equal(r.shiftStart, '19:00');
  assert.equal(r.shiftEnd, '07:00');
  assert.equal(r.shiftType, 'night');
  assert.equal(r.shiftDurationHours, 12);
});

test('Baylor — only days 5 and 6 of cycle are work', () => {
  const pattern = withAnchor(nurseBaylorPattern, '2026-01-05'); // Mon = day 0
  const profile = { platoon: 'day' };
  // Mon-Fri off
  for (let d = 5; d <= 9; d++) {
    const dateStr = `2026-01-0${d}`;
    assert.equal(getShiftStatus(dateStr, profile, pattern).status, 'off', `${dateStr} should be off`);
  }
  // Sat + Sun work
  assert.equal(getShiftStatus('2026-01-10', profile, pattern).status, 'work');
  assert.equal(getShiftStatus('2026-01-11', profile, pattern).status, 'work');
});

test('Rotating day/night — per-day shiftStart + shiftType override works', () => {
  const pattern = withAnchor(nurseRotatingPattern, '2026-01-05'); // Mon
  const profile = { platoon: 'rotating' };
  // Day 0 = day shift
  const d0 = getShiftStatus('2026-01-05', profile, pattern);
  assert.equal(d0.status, 'work');
  assert.equal(d0.shiftStart, '07:00');
  assert.equal(d0.shiftType, 'day');
  // Day 7 = night shift
  const d7 = getShiftStatus('2026-01-12', profile, pattern);
  assert.equal(d7.status, 'work');
  assert.equal(d7.shiftStart, '19:00');
  assert.equal(d7.shiftType, 'night');
});

test('Manual pattern — returns off with manual:true for any date', () => {
  const r1 = getShiftStatus('2026-06-15', {}, selfScheduledPattern);
  assert.equal(r1.status, 'off');
  assert.equal(r1.manual, true);
  const r2 = getShiftStatus('2025-01-01', {}, selfScheduledPattern);
  assert.equal(r2.status, 'off');
  assert.equal(r2.manual, true);
});

test('shiftType priority: profile fallback when neither per-day nor pattern sets it', () => {
  // Use a pattern with no shiftType at pattern level or per-day
  const bareDayPattern = {
    ...nurseDayPattern,
    anchorDate: '2026-01-05',
    shiftType: undefined,
  };
  delete bareDayPattern.shiftType;
  const r = getShiftStatus('2026-01-05', { platoon: 'day', shift_type: 'night' }, bareDayPattern);
  assert.equal(r.shiftType, 'night');
});

test('shiftType priority: per-day beats pattern-level', () => {
  // Rotating template already proves per-day override wins — just assert explicitly
  const pattern = withAnchor(nurseRotatingPattern, '2026-01-05');
  const profile = { platoon: 'rotating', shift_type: 'day' };
  // Day 7 is explicitly marked as night in the template — should override profile
  const d7 = getShiftStatus('2026-01-12', profile, pattern);
  assert.equal(d7.shiftType, 'night');
});

test('HFD regression — platoon A Jan 1 anchor still yields work at cyclePos 0', () => {
  const pattern = withAnchor(hfdPattern, '2026-01-01');
  const r = getShiftStatus('2026-01-01', { platoon: 'A' }, pattern);
  assert.equal(r.status, 'work');
  assert.equal(r.cyclePos, 0);
  assert.equal(r.shiftStart, '06:30');
});
