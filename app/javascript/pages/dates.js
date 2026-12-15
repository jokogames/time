import { $, $$, read } from "#lib/dom"
import { addDays, addMonths, addWorkdays, dayOf, dayOfYear, difference, holiday, isDay, isoWeek, monday, parts, weeksInYear, workdays } from "#lib/dates"
import { capital, formatDay, locale, t } from "#lib/i18n"
import { pref } from "#lib/store"
import { spellGap } from "#lib/spell"

const full = day => capital(formatDay(day, { dateStyle: "full" })) + (holiday(day) ? ` (${t(`holidays.${holiday(day)}`)})` : "")
const days = count => t("units.days", { count })

// Each takes the form's fields and returns the lines of its answer.
const SUMS = {
  gap({ from, to }) {
    const gap = difference(from, to), weeks = Math.floor(gap.total / 7), rest = gap.total % 7
    const other = [gap.total >= 31 && days(gap.total),
      weeks && [t("units.weeks", { count: weeks }), rest && days(rest)].filter(Boolean).join(t("units.and"))].filter(Boolean)
    return [spellGap(gap), other.length && t("dates.or", { list: other.join(", ") })]
  },
  add: fields => [full(addDays(addMonths(fields.from, Number(fields.years) * 12 + Number(fields.months)), Number(fields.days)))],
  workdays: ({ from, to, holidays }) => [t("units.workdays", { count: workdays(from, to, { skipHolidays: holidays }) })],
  workdays_add: ({ from, count, holidays }) => [full(addWorkdays(from, Math.max(-2000, Math.min(2000, Math.round(count)))  || 0, { skipHolidays: holidays }))],
  age({ birth }) {
    const today = dayOf()
    if (birth > today) return [t("dates.not_born")]
    const gap = difference(birth, today), age = spellGap(gap)
    if (!gap.months && !gap.days && gap.years) return [t("dates.birthday", { age })]
    const next = addMonths(birth, (gap.years + 1) * 12)
    return [t("dates.born", { age, left: days(difference(today, next).total), weekday: formatDay(next, { weekday: "long" }) }), t("dates.or", { list: days(gap.total) })]
  },
  week({ from }) {
    const { week, year } = isoWeek(from), calendarYear = parts(from).year
    const short = day => formatDay(day, { day: "numeric", month: "long", year: "numeric" })
    return [t("dates.week", { week, year, from: short(monday(from)), to: short(addDays(monday(from), 6)) }),
      t("dates.year", { day: dayOfYear(from), left: days(dayOfYear(`${from.slice(0, 4)}-12-31`) - dayOfYear(from)), year: calendarYear, weeks: weeksInYear(calendarYear) })]
  },
  unix({ stamp }) {
    if (!stamp) return []
    const number = Number(stamp.replace(/\s/g, ""))
    // Past 100 billion, seconds would be after the year 5000: these are milliseconds.
    const time = new Date(Math.abs(number) > 1e11 ? number : number * 1000)
    if (Number.isNaN(time.getTime())) return [t("dates.bad_stamp")]
    return [capital(time.toLocaleString(locale, { dateStyle: "full", timeStyle: "long" })), time.toISOString()]
  }
}

function solve(form) {
  const fields = read(form)
  const ready = $$('input[type="date"]', form).every(input => isDay(input.value))
  const lines = ready ? SUMS[form.dataset.sum](fields) : [t("dates.incomplete")]
  $("output", form).replaceChildren(...lines.filter(Boolean).map((line, i) => Object.assign(document.createElement(i ? "small" : "strong"), { textContent: line })))
}

const today = dayOf()
for (const form of $$("[data-sum]")) {
  for (const input of $$('input[name="from"]', form)) input.value = today
  for (const input of $$('input[name="to"]', form)) input.value = form.dataset.sum === "gap" ? `${parts(today).year}-12-31` : addMonths(today, 1)
  if (form.dataset.sum === "age") form.elements.birth.value = pref("birth", "")
  form.oninput = () => solve(form)
  form.onsubmit = event => event.preventDefault()
  solve(form)
}

const unix = $('[data-sum="unix"]')
const showStamp = () => { $("#stamp").textContent = t("dates.seconds", { stamp: Math.floor(Date.now() / 1000) }) }
$("#stamp-now").onclick = () => {
  unix.elements.stamp.value = Math.floor(Date.now() / 1000)
  solve(unix)
}
showStamp()
setInterval(showStamp, 1000)
