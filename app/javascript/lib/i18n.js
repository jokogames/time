// The page's language and texts: Rails puts the `js` part of config/locales in the page.

export const lang = document.documentElement.lang === "fr" ? "fr" : "en"
export const locale = lang === "fr" ? "fr-FR" : "en-GB"
const texts = JSON.parse(document.getElementById("texts").textContent)

// t("units.days", { count: 3 }) fills %{count} in; with a count, picks `one` or `other`.
export function t(key, values = {}) {
  let text = key.split(".").reduce((node, part) => node?.[part], texts)
  if (text && typeof text === "object" && "count" in values) {
    const single = lang === "fr" ? Math.abs(values.count) < 2 : values.count === 1
    text = single ? text.one : text.other
  }
  if (typeof text !== "string") return key
  return text.replace(/%\{(\w+)\}/g, (_, name) => name === "count" ? formatNumber(values.count) : values[name])
}

const formats = new Map()
// A calendar day ("YYYY-MM-DD") written for people, with Intl's options.
export function formatDay(day, options = { dateStyle: "long" }) {
  const key = JSON.stringify(options)
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }))
  const time = new Date(0)
  const [year, month, date] = day.split("-").map(Number)
  time.setUTCFullYear(year, month - 1, date)
  return formats.get(key).format(time)
}

export const formatNumber = (number, options) => new Intl.NumberFormat(locale, options).format(number)
export const capital = text => text.charAt(0).toUpperCase() + text.slice(1)
// Monday first, in the `width` asked: "long", "short" or "narrow". 2024 began on a Monday.
export const weekdays = width => [1, 2, 3, 4, 5, 6, 7].map(n => formatDay(`2024-01-0${n}`, { weekday: width }))
export const months = width => Array.from({ length: 12 }, (_, i) => formatDay(`2024-${String(i + 1).padStart(2, "0")}-01`, { month: width }))
