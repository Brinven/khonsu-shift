'use strict';

const MS_PER_DAY = 86400000;

function parseISODateUTC(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) throw new Error(`Invalid ISO date: ${iso}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function daysBetweenUTC(fromISO, toISO) {
  const a = parseISODateUTC(fromISO);
  const b = parseISODateUTC(toISO);
  return Math.round((b - a) / MS_PER_DAY);
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function addMinutesToTime(startTime, minutes) {
  const [h, m] = startTime.split(':').map(Number);
  const total = h * 60 + m + minutes;
  const mod = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${pad2(Math.floor(mod / 60))}:${pad2(mod % 60)}`;
}

function getShiftStatus(date, profile, pattern) {
  if (!pattern) {
    return { status: 'unknown', reason: 'no_pattern' };
  }

  // Manual / self-scheduled: engine reports off for all dates. Work status comes
  // from day_overrides written by the user.
  if (pattern.patternType === 'manual') {
    return {
      status: 'off',
      shiftStart: null,
      shiftEnd: null,
      shiftDurationHours: 0,
      manual: true,
    };
  }

  const anchor = pattern.anchorDate || (profile && profile.personal_anchor_date);
  if (!anchor) {
    return { status: 'unknown', reason: 'no_anchor' };
  }

  const cycleLen = pattern.cycleLengthDays;
  if (!cycleLen || cycleLen <= 0) {
    return { status: 'unknown', reason: 'bad_cycle' };
  }

  let dayOffset = daysBetweenUTC(anchor, date);
  const platoonOffsets = pattern.platoonOffsets || {};
  const platoon = profile && profile.platoon;
  const platoonOffset = (platoon && platoonOffsets[platoon] != null) ? platoonOffsets[platoon] : 0;

  // Subtract: a platoonOffset of +N means that platoon is N days BEHIND the
  // anchor platoon in the cycle. Anchor date = the day Platoon A starts cyclePos 0.
  // On the anchor, B (offset 1) is at cyclePos -1 → bumped to cycleLen-1 (still on tail of previous cycle).
  let adjusted = dayOffset - platoonOffset;
  if (adjusted < 0) {
    const bump = Math.ceil(Math.abs(adjusted) / cycleLen);
    adjusted += bump * cycleLen;
  }
  const cyclePos = adjusted % cycleLen;

  const dayDef = (pattern.days || []).find((d) => d.day === cyclePos);
  if (!dayDef) {
    return { status: 'off', shiftStart: null, shiftDurationHours: 0, cyclePos };
  }

  // shiftStart priority: per-day override > pattern default > '06:30' fallback
  const shiftStart = dayDef.shiftStart || pattern.shiftStart || '06:30';
  // shiftType priority: per-day override > pattern default > profile default > null
  const shiftType = dayDef.shiftType
    || pattern.shiftType
    || (profile && profile.shift_type)
    || null;
  const duration = dayDef.shiftDurationHours || pattern.shiftDurationHours || 24;
  const isWork = dayDef.status === 'work';
  const shiftEndTime = isWork ? addMinutesToTime(shiftStart, duration * 60) : null;

  return {
    status: dayDef.status,
    shiftStart: isWork ? shiftStart : null,
    shiftEnd: shiftEndTime,
    shiftType: isWork ? shiftType : null,
    shiftDurationHours: isWork ? duration : 0,
    cyclePos,
  };
}

function getMonthStatuses(year, month, profile, pattern) {
  const total = daysInMonth(year, month);
  const results = [];
  for (let day = 1; day <= total; day++) {
    const dateStr = `${year}-${pad2(month)}-${pad2(day)}`;
    const s = getShiftStatus(dateStr, profile, pattern);
    results.push({
      date: dateStr,
      ...s,
    });
  }
  return results;
}

function isHFDHoliday(dateISO, pattern) {
  const holidays = (pattern && pattern.holidays) || [];
  const md = dateISO.slice(5);
  return holidays.includes(md) || holidays.includes(dateISO);
}

module.exports = {
  getShiftStatus,
  getMonthStatuses,
  parseISODateUTC,
  daysBetweenUTC,
  daysInMonth,
  isHFDHoliday,
  addMinutesToTime,
};
