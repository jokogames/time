// Wall-clock times elsewhere, from the browser's own time zone data.

const formats = new Map()
function format(zone) {
  if (!formats.has(zone)) {
    formats.set(zone, new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric",
      day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }))
  }
  return formats.get(zone)
}

export function inZone(time, zone) {
  const got = Object.fromEntries(format(zone).formatToParts(time).map(part => [part.type, Number(part.value)]))
  return { year: got.year, month: got.month, day: got.day, hour: got.hour, minute: got.minute, second: got.second }
}

// Minutes ahead of UTC at a given moment.
export function offset(time, zone) {
  const t = inZone(time, zone)
  return Math.round((Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second) - Math.floor(time / 1000) * 1000) / 60e3)
}

// Minutes, as "+5:30" or "−3".
export function formatOffset(minutes) {
  const size = Math.abs(minutes), rest = size % 60
  return `${minutes < 0 ? "−" : "+"}${Math.floor(size / 60)}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`
}

// [French name, English name, zone]
export const CITIES = [
  ["Paris", "Paris", "Europe/Paris"], ["Londres", "London", "Europe/London"], ["Bruxelles", "Brussels", "Europe/Brussels"],
  ["Genève", "Geneva", "Europe/Zurich"], ["Berlin", "Berlin", "Europe/Berlin"], ["Madrid", "Madrid", "Europe/Madrid"],
  ["Lisbonne", "Lisbon", "Europe/Lisbon"], ["Rome", "Rome", "Europe/Rome"], ["Stockholm", "Stockholm", "Europe/Stockholm"],
  ["Varsovie", "Warsaw", "Europe/Warsaw"], ["Athènes", "Athens", "Europe/Athens"], ["Kiev", "Kyiv", "Europe/Kiev"],
  ["Istanbul", "Istanbul", "Europe/Istanbul"], ["Moscou", "Moscow", "Europe/Moscow"], ["Reykjavik", "Reykjavik", "Atlantic/Reykjavik"],
  ["Casablanca", "Casablanca", "Africa/Casablanca"], ["Alger", "Algiers", "Africa/Algiers"], ["Tunis", "Tunis", "Africa/Tunis"],
  ["Dakar", "Dakar", "Africa/Dakar"], ["Lagos", "Lagos", "Africa/Lagos"], ["Le Caire", "Cairo", "Africa/Cairo"],
  ["Nairobi", "Nairobi", "Africa/Nairobi"], ["Johannesburg", "Johannesburg", "Africa/Johannesburg"],
  ["La Réunion", "Réunion", "Indian/Reunion"], ["Dubaï", "Dubai", "Asia/Dubai"], ["Téhéran", "Tehran", "Asia/Tehran"],
  ["Karachi", "Karachi", "Asia/Karachi"], ["New Delhi", "New Delhi", "Asia/Calcutta"], ["Katmandou", "Kathmandu", "Asia/Katmandu"],
  ["Dacca", "Dhaka", "Asia/Dhaka"], ["Bangkok", "Bangkok", "Asia/Bangkok"], ["Hô Chi Minh-Ville", "Ho Chi Minh City", "Asia/Saigon"],
  ["Jakarta", "Jakarta", "Asia/Jakarta"], ["Singapour", "Singapore", "Asia/Singapore"], ["Hong Kong", "Hong Kong", "Asia/Hong_Kong"],
  ["Pékin", "Beijing", "Asia/Shanghai"], ["Taipei", "Taipei", "Asia/Taipei"], ["Séoul", "Seoul", "Asia/Seoul"],
  ["Tokyo", "Tokyo", "Asia/Tokyo"], ["Perth", "Perth", "Australia/Perth"], ["Sydney", "Sydney", "Australia/Sydney"],
  ["Nouméa", "Nouméa", "Pacific/Noumea"], ["Auckland", "Auckland", "Pacific/Auckland"], ["Tahiti", "Tahiti", "Pacific/Tahiti"],
  ["Honolulu", "Honolulu", "Pacific/Honolulu"], ["Anchorage", "Anchorage", "America/Anchorage"],
  ["Vancouver", "Vancouver", "America/Vancouver"], ["San Francisco", "San Francisco", "America/Los_Angeles"],
  ["Los Angeles", "Los Angeles", "America/Los_Angeles"], ["Denver", "Denver", "America/Denver"], ["Mexico", "Mexico City", "America/Mexico_City"],
  ["Chicago", "Chicago", "America/Chicago"], ["New York", "New York", "America/New_York"], ["Montréal", "Montreal", "America/Toronto"],
  ["Fort-de-France", "Fort-de-France", "America/Martinique"], ["Cayenne", "Cayenne", "America/Cayenne"], ["Bogota", "Bogotá", "America/Bogota"],
  ["Lima", "Lima", "America/Lima"], ["Santiago", "Santiago", "America/Santiago"], ["Buenos Aires", "Buenos Aires", "America/Buenos_Aires"],
  ["São Paulo", "São Paulo", "America/Sao_Paulo"], ["UTC", "UTC", "UTC"]
]
