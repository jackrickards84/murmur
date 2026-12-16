// Date helpers. The job runs on UTC servers but thinks in New York time.

const NY = 'America/New_York';

/** Parts of "now" (or a given Date) on the New York clock. */
export function nyParts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: NY, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return {
    ymd: `${p.year}-${p.month}-${p.day}`,
    year: +p.year, month: +p.month, day: +p.day,
    hour: +p.hour, minute: +p.minute,
    weekday: p.weekday, // Mon, Tue, ...
  };
}

/** YYYY-MM-DD for a date shifted by n days (UTC arithmetic on a plain date string). */
export function addDays(ymd, n) {
  const d = new Date(`${ymd}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function compact(ymd) {
  return ymd.replaceAll('-', '');
}
