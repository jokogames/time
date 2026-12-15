import { addDays, addMonths, daysBetween, parts } from "#lib/dates"

// A calendar event: { title, start, end, time, finish, repeat, until }. `start` and `end` are days,
// `time` and `finish` hours ("09:30") or empty for whole days, `repeat` is "", "daily", "weekly",
// "monthly" or "yearly", `until` the last day it may start on.

const STEPS = {
  daily: (start, n) => addDays(start, n),
  weekly: (start, n) => addDays(start, n * 7),
  monthly: (start, n) => addMonths(start, n),
  yearly: (start, n) => addMonths(start, n * 12)
}

// How many repeats certainly fit before `day`, so that an old event is not walked from its first day.
function skip(repeat, start, day) {
  const days = daysBetween(start, day)
  if (days <= 0) return 0
  if (repeat === "daily") return days
  if (repeat === "weekly") return Math.floor(days / 7)
  const a = parts(start), b = parts(day)
  const months = (b.year - a.year) * 12 + b.month - a.month
  return Math.max(0, (repeat === "monthly" ? months : Math.floor(months / 12)) - 1)
}

// The times an event takes place between two days, both included, as { event, start, end }.
export function occurrences(event, from, to) {
  const length = Math.max(0, daysBetween(event.start, event.end || event.start))
  const step = STEPS[event.repeat]
  if (!step) {
    const end = addDays(event.start, length)
    return event.start <= to && end >= from ? [{ event, start: event.start, end }] : []
  }
  const found = []
  for (let n = skip(event.repeat, event.start, addDays(from, -length)); ; n++) {
    const start = step(event.start, n)
    if (start > to || (event.until && start > event.until)) return found
    const end = addDays(start, length)
    if (end >= from) found.push({ event, start, end })
  }
}

// Every event's occurrences, in order: by day, whole days first, then by time.
export function agenda(events, from, to) {
  return events.flatMap(event => occurrences(event, from, to)).sort((a, b) =>
    a.start.localeCompare(b.start) || (a.event.time || "").localeCompare(b.event.time || "") ||
    (a.event.title || "").localeCompare(b.event.title || ""))
}

// Lays timed things side by side when they overlap: gives each { from, to } its `lane` and the
// number of `lanes` of its group.
export function columns(list) {
  const sorted = [...list].sort((a, b) => a.from - b.from || b.to - a.to)
  let group = [], ends = [], latest = -Infinity
  const close = () => { for (const item of group) item.lanes = ends.length }
  for (const item of sorted) {
    if (item.from >= latest) {
      close()
      group = []
      ends = []
    }
    let lane = ends.findIndex(end => end <= item.from)
    if (lane < 0) lane = ends.length
    ends[lane] = item.to
    item.lane = lane
    latest = group.length ? Math.max(latest, item.to) : item.to
    group.push(item)
  }
  close()
  return sorted
}
