// The personal timeline: moments and periods whose dates may be vague ("1998", "2004-09"), placed
// on a scale of days.

import { addDays, addMonths, daysInMonth, fromNumber, iso, isDay, parts, toNumber } from "#lib/dates"

// What people type, as "YYYY", "YYYY-MM" or "YYYY-MM-DD": also 09/2004 and 14/07/2004. Else null.
export function readPartial(text) {
  text = String(text || "").trim()
  const slashed = text.match(/^(?:(\d{1,2})[/.])?(\d{1,2})[/.](\d{4})$/)
  if (slashed) text = [slashed[3], slashed[2], slashed[1]].filter(Boolean).map(part => part.padStart(2, "0")).join("-")
  if (/^\d{4}$/.test(text)) return text === "0000" ? null : text
  if (/^\d{4}-\d\d$/.test(text)) return isDay(`${text}-01`) ? text : null
  return isDay(text) ? text : null
}

// The first and last days a vague date covers.
export function bounds(partial) {
  if (partial.length === 4) return [`${partial}-01-01`, `${partial}-12-31`]
  if (partial.length === 7) {
    const [year, month] = partial.split("-").map(Number)
    return [`${partial}-01`, iso(year, month, daysInMonth(year, month))]
  }
  return [partial, partial]
}

// From when to when a moment lasts, as day numbers, the end excluded. `end` "now" is still going on.
export function extent(moment, today) {
  const [from, last] = bounds(moment.start)
  const to = moment.end === "now" ? today : moment.end ? bounds(moment.end)[1] : last
  return [toNumber(from), Math.max(toNumber(from), toNumber(to)) + 1]
}

// Packs { from, to } boxes (in pixels) in as few rows as it can without overlap; sets their `row`
// and returns how many rows there are.
export function pack(boxes, gap = 8) {
  const ends = []
  for (const box of [...boxes].sort((a, b) => a.from - b.from)) {
    let row = ends.findIndex(end => end + gap <= box.from)
    if (row < 0) row = ends.length
    ends[row] = box.to
    box.row = row
  }
  return ends.length
}

const STEPS = [["day", 1], ["day", 7], ["month", 1], ["month", 3], ["year", 1], ["year", 5], ["year", 10], ["year", 25], ["year", 100], ["year", 500]]
const DAYS = { day: 1, month: 30.4, year: 365.25 }

// The axis between two day numbers: the finest step whose marks stay `room` pixels apart, and its
// marks as { at, day }.
export function ticks(from, to, pixelsPerDay, room = 70) {
  const [unit, count] = STEPS.find(([unit, count]) => DAYS[unit] * count * pixelsPerDay >= room) || STEPS.at(-1)
  const { year, month } = parts(fromNumber(Math.floor(from)))
  let day, next
  if (unit === "day") {
    // Day number -3 was a Monday: weekly marks fall on Mondays.
    day = fromNumber(Math.floor((Math.floor(from) + 3) / count) * count - 3)
    next = day => addDays(day, count)
  } else if (unit === "month") {
    day = iso(year, Math.floor((month - 1) / count) * count + 1, 1)
    next = day => addMonths(day, count)
  } else {
    day = iso(Math.max(1, Math.floor(year / count) * count), 1, 1)
    next = day => iso(Math.floor(parts(day).year / count) * count + count, 1, 1)
  }
  const marks = []
  for (; toNumber(day) <= to && parts(day).year < 9000; day = next(day)) marks.push({ at: toNumber(day), day })
  return { unit, count, marks }
}
