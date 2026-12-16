// NYSE trading calendar, computed from the exchange's standing holiday rules.
// No network call, so the job can always decide whether to run.
// Rules: https://www.nyse.com/markets/hours-calendars

function ymd(y, m, d) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function dow(y, m, d) {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
}

/** The nth given weekday of a month (n = 1..4), or the last one when n = -1. */
function nthWeekday(y, m, weekday, n) {
  if (n > 0) {
    const first = dow(y, m, 1);
    return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  }
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const last = dow(y, m, lastDay);
  return lastDay - ((last - weekday + 7) % 7);
}

/** Easter Sunday (Gregorian, anonymous algorithm). */
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

function shift(y, m, d, days) {
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Fixed-date holiday: Saturday is observed the Friday before, Sunday the Monday after. */
function observed(y, m, d, { saturdayToFriday = true } = {}) {
  const w = dow(y, m, d);
  if (w === 6) return saturdayToFriday ? shift(y, m, d, -1) : null;
  if (w === 0) return shift(y, m, d, 1);
  return ymd(y, m, d);
}

/** Map of YYYY-MM-DD -> holiday name for one year. */
export function holidays(year) {
  const out = new Map();
  const add = (date, name) => { if (date) out.set(date, name); };
  // New Year's Day: when it falls on a Saturday the exchange stays open the Friday before.
  add(observed(year, 1, 1, { saturdayToFriday: false }), "New Year's Day");
  add(ymd(year, 1, nthWeekday(year, 1, 1, 3)), 'Martin Luther King Jr. Day');
  add(ymd(year, 2, nthWeekday(year, 2, 1, 3)), "Washington's Birthday");
  const e = easter(year);
  add(shift(year, e.month, e.day, -2), 'Good Friday');
  add(ymd(year, 5, nthWeekday(year, 5, 1, -1)), 'Memorial Day');
  add(observed(year, 6, 19), 'Juneteenth');
  add(observed(year, 7, 4), 'Independence Day');
  add(ymd(year, 9, nthWeekday(year, 9, 1, 1)), 'Labor Day');
  add(ymd(year, 11, nthWeekday(year, 11, 4, 4)), 'Thanksgiving Day');
  add(observed(year, 12, 25), 'Christmas Day');
  return out;
}

/** Days the exchange closes early (1:00 PM ET): the day after Thanksgiving, Christmas Eve, and July 3. */
export function earlyCloses(year) {
  const out = new Map();
  const hol = holidays(year);
  const add = (date, name) => {
    const [y, m, d] = date.split('-').map(Number);
    const w = dow(y, m, d);
    if (w !== 0 && w !== 6 && !hol.has(date)) out.set(date, name);
  };
  add(shift(year, 11, nthWeekday(year, 11, 4, 4), 1), 'Day after Thanksgiving');
  add(ymd(year, 12, 24), 'Christmas Eve');
  // July 3 closes early only when July 4 is a weekday holiday the next day.
  if (dow(year, 7, 4) >= 2 && dow(year, 7, 4) <= 5) add(ymd(year, 7, 3), 'Day before Independence Day');
  return out;
}

/** Is this New York date a trading day? Returns { open, reason, earlyClose }. */
export function marketDay(date) {
  const [y, m, d] = date.split('-').map(Number);
  const w = dow(y, m, d);
  if (w === 0 || w === 6) return { open: false, reason: w === 6 ? 'Saturday' : 'Sunday', earlyClose: null };
  // A New Year's Day that lands on a Sunday is observed on Monday of the same year; a Saturday one is not observed.
  const name = holidays(y).get(date);
  if (name) return { open: false, reason: `market holiday (${name})`, earlyClose: null };
  return { open: true, reason: 'trading day', earlyClose: earlyCloses(y).get(date) || null };
}

/** The next trading day after a date. */
export function nextTradingDay(date) {
  let [y, m, d] = date.split('-').map(Number);
  for (let i = 0; i < 10; i += 1) {
    const next = shift(y, m, d, 1);
    if (marketDay(next).open) return next;
    [y, m, d] = next.split('-').map(Number);
  }
  return null;
}

/** The trading day before a date. */
export function previousTradingDay(date) {
  let [y, m, d] = date.split('-').map(Number);
  for (let i = 0; i < 10; i += 1) {
    const prev = shift(y, m, d, -1);
    if (marketDay(prev).open) return prev;
    [y, m, d] = prev.split('-').map(Number);
  }
  return null;
}
