// Calendar days are "YYYY-MM-DD" strings, and the arithmetic counts days since 1970 in UTC, so no
// daylight saving change can ever shorten or lengthen a day.

const pad = (n, width = 2) => String(n).padStart(width, "0")

export function iso(year, month, day) {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`
}

export function parts(day) {
  const [year, month, date] = day.split("-").map(Number)
  return { year, month, day: date }
}

export function isDay(text) {
  if (!/^\d{4}-\d\d-\d\d$/.test(text || "")) return false
  return fromNumber(toNumber(text)) === text
}

export function toNumber(day) {
  const { year, month, day: date } = parts(day)
  const time = new Date(0)
  time.setUTCFullYear(year, month - 1, date) // unlike Date.UTC, takes the years 0 to 99 as they are
  return Math.round(time.getTime() / 864e5)
}

export function fromNumber(number) {
  const time = new Date(number * 864e5)
  return iso(time.getUTCFullYear(), time.getUTCMonth() + 1, time.getUTCDate())
}

// The calendar day of a moment, where the visitor is.
export function dayOf(date = new Date()) {
  return iso(date.getFullYear(), date.getMonth() + 1, date.getDate())
}

// A day's local midnight, or another time of it ("HH:MM"), as a Date.
export function at(day, time = "00:00") {
  const { year, month, day: date } = parts(day)
  const [hours, minutes] = time.split(":").map(Number)
  return new Date(year, month - 1, date, hours, minutes)
}

export const addDays = (day, count) => fromNumber(toNumber(day) + count)
export const daysBetween = (from, to) => toNumber(to) - toNumber(from)
export const daysInMonth = (year, month) => new Date(Date.UTC(2000 + (year % 400), month, 0)).getUTCDate()

// The same day `count` months later, or that month's last day when it is shorter.
export function addMonths(day, count) {
  const { year, month, day: date } = parts(day)
  const index = year * 12 + month - 1 + count
  const y = Math.floor(index / 12)
  const m = index - y * 12 + 1
  return iso(y, m, Math.min(date, daysInMonth(y, m)))
}

// Monday 1 ... Sunday 7
export const weekday = day => ((toNumber(day) + 3) % 7 + 7) % 7 + 1
export const monday = day => addDays(day, 1 - weekday(day))
export const dayOfYear = day => daysBetween(`${day.slice(0, 4)}-01-01`, day) + 1

// ISO 8601: a week belongs to the year of its Thursday.
export function isoWeek(day) {
  const thursday = addDays(monday(day), 3)
  return { year: parts(thursday).year, week: Math.ceil(dayOfYear(thursday) / 7) }
}

export const weeksInYear = year => isoWeek(iso(year, 12, 28)).week

// The full years, months and days from one day to a later one.
export function difference(from, to) {
  if (from > to) [from, to] = [to, from]
  const a = parts(from), b = parts(to)
  let months = (b.year - a.year) * 12 + b.month - a.month
  if (addMonths(from, months) > to) months--
  return {
    years: Math.floor(months / 12),
    months: months % 12,
    days: daysBetween(addMonths(from, months), to),
    total: daysBetween(from, to)
  }
}

// Easter Sunday in the Gregorian calendar (Meeus, Jones and Butcher).
export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return iso(year, Math.floor(n / 31), n % 31 + 1)
}

const FIXED = {
  "01-01": "new_year", "05-01": "labour", "05-08": "victory", "07-14": "bastille",
  "08-15": "assumption", "11-01": "all_saints", "11-11": "armistice", "12-25": "christmas"
}
const holidayYears = new Map()

// France's public holidays of a year: a Map from the day to the holiday's key.
export function holidays(year) {
  if (!holidayYears.has(year)) {
    const days = new Map(Object.entries(FIXED).map(([day, key]) => [`${pad(year, 4)}-${day}`, key]))
    const sunday = easter(year)
    for (const [offset, key] of [[1, "easter_monday"], [39, "ascension"], [50, "whit_monday"]]) {
      const day = addDays(sunday, offset)
      // Ascension can fall on May 1st or 8th: the first name stays.
      if (!days.has(day)) days.set(day, key)
    }
    holidayYears.set(year, days)
  }
  return holidayYears.get(year)
}

export const holiday = day => holidays(parts(day).year).get(day)

// Monday to Friday days from one day to another, both included, without France's public holidays if asked.
export function workdays(from, to, { skipHolidays = true } = {}) {
  if (from > to) [from, to] = [to, from]
  const total = daysBetween(from, to) + 1
  let count = Math.floor(total / 7) * 5
  for (let i = 0; i < total % 7; i++) if (weekday(addDays(from, i)) < 6) count++
  if (skipHolidays) {
    for (let year = parts(from).year; year <= parts(to).year; year++) {
      for (const day of holidays(year).keys()) if (day >= from && day <= to && weekday(day) < 6) count--
    }
  }
  return count
}

// The day reached after `count` working days (before, when negative).
export function addWorkdays(day, count, { skipHolidays = true } = {}) {
  const step = Math.sign(count)
  for (let left = Math.abs(count); left > 0;) {
    day = addDays(day, step)
    if (weekday(day) < 6 && !(skipHolidays && holiday(day))) left--
  }
  return day
}

// The moon's age as a share of its cycle: 0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter.
// The mean cycle, so a phase may be off by some hours.
const LUNATION = 29.530588853
export function moon(time) {
  const cycles = (time - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / LUNATION
  return cycles - Math.floor(cycles)
}

// Which of the four phases falls on a day (0 new ... 3 last quarter), or null.
export function moonPhase(day) {
  const start = Math.floor(moon(toNumber(day) * 864e5) * 4)
  const end = Math.floor(moon((toNumber(day) + 1) * 864e5) * 4)
  return start === end ? null : end
}
