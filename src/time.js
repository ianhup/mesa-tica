// Restaurant-time days and the labels the staff page shows (002 research R7, R8).
// Never depends on the server's own zone.

// 'YYYY-MM-DD' of now in zone.
export const todayIn = (zone, now) => new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(now);

// The UTC moment of today's 00:00 in zone.
// ponytail: uses now's offset, so a DST change between midnight and now is off by its hour;
// Costa Rica has no DST. Compute the offset at midnight itself if a DST zone is ever used.
export function midnightIn(zone, now) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' })
    .formatToParts(now).find((p) => p.type === 'timeZoneName').value; // "GMT-06:00" or "GMT"
  const offset = name === 'GMT' ? '+00:00' : name.slice(3);
  return new Date(`${todayIn(zone, now)}T00:00:00${offset}`);
}

const previousDay = (ymd) => new Date(Date.parse(`${ymd}T00:00:00Z`) - 86400e3).toISOString().slice(0, 10);

// "11:02" today, "Yesterday 20:55", else "27 Nov 20:55".
export function timeLabel(at, now, zone) {
  const date = new Date(at);
  const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  const day = todayIn(zone, date);
  const today = todayIn(zone, now);
  if (day === today) return hhmm;
  if (day === previousDay(today)) return `Yesterday ${hhmm}`;
  const dMon = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short' }).format(date);
  return `${dMon} ${hhmm}`;
}

// "11:20:04" in zone: "Last checked" on the tracking page (003 research R4).
export const secondsLabel = (zone, at) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .format(new Date(at));

// A Time as the staff API sends it (contracts/staff-api.md).
export const time = (at, now, zone) => ({ at: new Date(at).toISOString(), label: timeLabel(at, now, zone) });
