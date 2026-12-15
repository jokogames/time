// Alarms, timers and durations: what rings, and when. Times are milliseconds.

import { addDays, at, dayOf, weekday } from "#lib/dates"

// How late an alarm still rings, after the computer slept through it for instance.
export const GRACE = 10 * 60e3
export const SNOOZE = 5 * 60e3

// An alarm: { time: "07:30", days: [1, 2], on, armed, rung, snooze }. `days` are its weekdays, none
// for an alarm that rings once. `armed` is when it was set, `rung` the last ring it gave.
const plays = (alarm, day) => !alarm.days?.length || alarm.days.includes(weekday(day))

export function nextRing(alarm, now) {
  if (!alarm.on) return null
  if (alarm.snooze > now) return alarm.snooze
  const today = dayOf(new Date(now))
  for (let i = 0; i <= 7; i++) {
    const day = addDays(today, i)
    const time = at(day, alarm.time).getTime()
    if (time > now && plays(alarm, day)) return time
  }
  return null
}

// The ring an alarm owes now: its time passed since it was set, less than GRACE ago, and it has not
// rung for it.
export function dueRing(alarm, now) {
  if (!alarm.on) return null
  const since = Math.max(alarm.armed || 0, alarm.rung || 0, now - GRACE)
  if (alarm.snooze && alarm.snooze <= now && alarm.snooze > since) return alarm.snooze
  const today = dayOf(new Date(now))
  for (const day of [today, addDays(today, -1)]) {
    const time = at(day, alarm.time).getTime()
    if (time <= now && time > since && plays(alarm, day)) return time
  }
  return null
}

// A timer: { length, left, ends }. Running when `ends` is set, else paused with `left` to go.
export const timerLeft = (timer, now) => Math.max(0, timer.ends ? timer.ends - now : timer.left)
export const startTimer = (timer, now) => ({ ...timer, ends: now + (timer.left || timer.length), left: 0 })
export const pauseTimer = (timer, now) => ({ ...timer, ends: null, left: timerLeft(timer, now) })
export const resetTimer = timer => ({ ...timer, ends: null, left: timer.length })
export const extendTimer = (timer, more) => ({
  ...timer, ...(timer.ends ? { ends: timer.ends + more } : { left: timer.left + more })
})

// A stopwatch: { from, kept, laps }. `kept` is what it counted before its last start, `laps` the
// totals at each lap.
export const stopwatchTime = (watch, now) => watch.kept + (watch.from ? now - watch.from : 0)

// 3725000 → "1:02:05", with hundredths of a second if asked. A countdown rounds `up`, so that it
// shows its full length at first and 0 only at the end.
export function formatDuration(ms, { up = false, hundredths = false } = {}) {
  const pad = n => String(n).padStart(2, "0")
  const total = up ? Math.ceil(ms / 1000) : Math.floor(ms / 1000)
  const hours = Math.floor(total / 3600), minutes = Math.floor(total / 60) % 60, seconds = total % 60
  const text = hours ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`
  return hundredths ? `${text}.${pad(Math.floor(ms / 10) % 100)}` : text
}

// What people type for a length: "5" (minutes), "1:30" (minutes and seconds), "1:00:00", "1h30",
// "90s", "2h", "10 min". Null when it is none of these.
export function parseDuration(text) {
  text = String(text).trim().toLowerCase().replace(",", ".")
  if (/^\d+(\.\d+)?$/.test(text)) return Math.round(text * 60e3)
  if (/^\d+(:\d{1,2}){1,2}$/.test(text)) {
    return text.split(":").reduce((total, part) => total * 60 + Number(part), 0) * 1000
  }
  const match = text.match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*(?:min|mn|m|(?=$)))?\s*(?:(\d+)\s*s)?$/)
  if (!match || !match.slice(1).some(Boolean)) return null
  const [hours, minutes, seconds] = match.slice(1).map(part => Number(part || 0))
  return (hours * 3600 + minutes * 60 + seconds) * 1000
}

// The pomodoro's phases: work, short break, work, ..., and a long break after every `rounds` of work.
export function nextPhase({ phase, done }, rounds = 4) {
  if (phase !== "work") return { phase: "work", done }
  return { phase: (done + 1) % rounds === 0 ? "long" : "short", done: done + 1 }
}
