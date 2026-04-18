'use strict';

const ical = require('ical-generator').default || require('ical-generator');
const { getMonthStatuses } = require('./shiftEngine');

function pad2(n) { return String(n).padStart(2, '0'); }

function buildDateTime(dateISO, timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  const [y, mo, d] = dateISO.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m, 0);
}

function generateIcal({ startYear, endYear, timed, profile, pattern, templateName, overrideMap }) {
  const cal = ical({
    name: `Khonsu — ${templateName}${profile && profile.platoon ? ` — Platoon ${profile.platoon}` : ''}`,
    prodId: { company: 'AxlysCustoms', product: 'Khonsu', language: 'EN' },
  });

  const shiftStart = pattern.shiftStart || '06:30';
  const duration = pattern.shiftDurationHours || 24;

  for (let year = startYear; year <= endYear; year++) {
    for (let month = 1; month <= 12; month++) {
      const statuses = getMonthStatuses(year, month, profile, pattern);
      for (const day of statuses) {
        const override = overrideMap && overrideMap.get(day.date);
        const effectiveStatus = override ? override.status : day.status;
        if (effectiveStatus === 'off' || effectiveStatus === 'unknown') continue;

        const title = titleFor(effectiveStatus, profile, templateName);
        const description = override && override.note
          ? override.note
          : (day.note || '');

        if (timed && (effectiveStatus === 'work' || effectiveStatus === 'kelly')) {
          const start = buildDateTime(day.date, shiftStart);
          const end = new Date(start.getTime() + duration * 3600 * 1000);
          cal.createEvent({
            start, end,
            summary: title,
            description,
          });
        } else {
          const [y, mo, d] = day.date.split('-').map(Number);
          const start = new Date(y, mo - 1, d);
          cal.createEvent({
            start,
            allDay: true,
            summary: title,
            description,
          });
        }
      }
    }
  }

  return cal.toString();
}

function titleFor(status, profile, templateName) {
  const tag = profile && profile.platoon ? ` — Platoon ${profile.platoon}` : '';
  switch (status) {
    case 'work': return `${templateName}${tag}`;
    case 'kelly': return `Kelly Day${tag}`;
    case 'vacation': return `Vacation${tag}`;
    case 'sick': return `Sick${tag}`;
    case 'comp': return `Comp Time${tag}`;
    case 'debit': return `Debit Day${tag}`;
    default: return `Shift${tag}`;
  }
}

module.exports = { generateIcal };
