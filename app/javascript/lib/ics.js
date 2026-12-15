// Calendar events as an iCalendar file (RFC 5545), for other calendars to import.

import { addDays } from "#lib/dates"

const escape = text => String(text).replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n")
const day = text => text.replaceAll("-", "")
const moment = (date, time) => `${day(date)}T${time.replace(":", "")}00`

// Lines are cut at 75 bytes, the rest going on after a space.
function folded(line) {
  const encoder = new TextEncoder()
  let out = "", size = 0
  for (const char of line) {
    const bytes = encoder.encode(char).length
    if (size + bytes > 74) {
      out += "\r\n "
      size = 1
    }
    out += char
    size += bytes
  }
  return out
}

export function calendarFile(events, stamp = new Date()) {
  const now = `${stamp.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Joko Games//Time//EN"]
  for (const event of events) {
    const end = event.end || event.start
    lines.push("BEGIN:VEVENT", `UID:${event.id}@jokogames.com`, `DTSTAMP:${now}`, `SUMMARY:${escape(event.title)}`)
    if (event.time) {
      lines.push(`DTSTART:${moment(event.start, event.time)}`)
      if (event.finish) lines.push(`DTEND:${moment(end, event.finish)}`)
    } else {
      // The end of whole days is the day after the last.
      lines.push(`DTSTART;VALUE=DATE:${day(event.start)}`, `DTEND;VALUE=DATE:${day(addDays(end, 1))}`)
    }
    if (event.repeat) {
      const until = event.until ? `;UNTIL=${event.time ? moment(event.until, "23:59") : day(event.until)}` : ""
      lines.push(`RRULE:FREQ=${event.repeat.toUpperCase()}${until}`)
    }
    if (event.notes) lines.push(`DESCRIPTION:${escape(event.notes)}`)
    lines.push("END:VEVENT")
  }
  return [...lines, "END:VCALENDAR", ""].map(folded).join("\r\n")
}
