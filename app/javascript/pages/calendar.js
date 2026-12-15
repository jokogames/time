import { $, arc, download, edit, h, polar, s } from "#lib/dom"
import { capital, formatDay, formatNumber, months, t, weekdays } from "#lib/i18n"
import { addDays, addMonths, dayOf, dayOfYear, daysBetween, daysInMonth, holiday, isDay, iso, isoWeek, monday, moonPhase, parts, weekday } from "#lib/dates"
import { agenda, columns } from "#lib/recurrence"
import { calendarFile } from "#lib/ics"
import { choice } from "#lib/choice"
import { all, onChange, pref, put, remove, setPref } from "#lib/store"

const view = $("#view"), dialog = $("#event")
const MOONS = ["🌑", "🌓", "🌕", "🌗"]
let today = dayOf()
let anchor = today // the day the view is around

const showHolidays = () => pref("holidays", true)
const showMoons = () => pref("moons", false)

// ---- Events -------------------------------------------------------------------------------------

function open(event) {
  const known = Boolean(event.id)
  edit(dialog, { color: "cyan", end: event.start, ...event }, {
    save({ title, start, end, time, finish, repeat, until, color, notes }) {
      if (!title) return t("calendar.need_title")
      end ||= start
      if (!isDay(start) || end < start || (finish && !time) || (time && finish && start === end && finish <= time)) return t("calendar.bad_dates")
      put("event", { id: event.id, title, start, end, time, finish, repeat, until: repeat ? until : "", color, notes })
    },
    remove: known && (() => remove(event.id))
  })
}

const hours = event => event.time ? `${event.time}${event.finish ? ` – ${event.finish}` : ""}` : ""

function chip({ event }, short = false) {
  return h("button", { type: "button", class: `chip c-${event.color}`, title: [event.title, hours(event), event.notes].filter(Boolean).join("\n"), onclick: click => {
    click.stopPropagation()
    open(event)
  } }, event.time && h("small", {}, short ? event.time : hours(event)), " ", event.title)
}

// What a day carries besides events: its public holiday and its moon.
function marks(day) {
  const moon = showMoons() ? moonPhase(day) : null, key = showHolidays() && holiday(day)
  return [moon != null && h("span", { class: "moon", role: "img", "aria-label": t("calendar.moons." + moon), title: t("calendar.moons." + moon) }, MOONS[moon]),
    key && h("span", { class: "holiday" }, t(`holidays.${key}`))]
}

const dayClass = day => ["day", day === today && "today", weekday(day) > 5 && "weekend", showHolidays() && holiday(day) && "off"].filter(Boolean).join(" ")
const newOn = (day, time) => open({ start: day, time: time || "" })
const dayButton = (day, text) => h("button", { type: "button", class: "date", "aria-label": `${t("calendar.new_on", { day: formatDay(day) })}`, onclick: click => {
  click.stopPropagation()
  newOn(day)
} }, text)

// ---- The views: each returns its title and its content ------------------------------------------

const VIEWS = {
  month() {
    const { year, month } = parts(anchor)
    const from = monday(iso(year, month, 1)), last = iso(year, month, daysInMonth(year, month))
    const weeks = Math.ceil((daysBetween(from, last) + 1) / 7)
    const events = agenda(all("event"), from, addDays(from, weeks * 7 - 1))
    const rows = Array.from({ length: weeks }, (_, w) => {
      const start = addDays(from, w * 7)
      return [h("button", { type: "button", class: "week-number", "aria-label": t("calendar.week", { week: isoWeek(start).week }), onclick: () => go("week", start) }, String(isoWeek(start).week)),
        ...Array.from({ length: 7 }, (_, d) => {
          const day = addDays(start, d), here = events.filter(item => item.start <= day && item.end >= day)
          return h("div", { class: dayClass(day) + (parts(day).month === month ? "" : " other"), onclick: () => newOn(day) },
            h("div", { class: "day-head" }, dayButton(day, String(parts(day).day)), marks(day)),
            here.slice(0, here.length > 4 ? 3 : 4).map(item => chip(item, true)),
            here.length > 4 && h("button", { type: "button", class: "more", onclick: click => {
              click.stopPropagation()
              go("week", day)
            } }, t("calendar.more", { count: here.length - 3 })))
        })]
    })
    return [capital(formatDay(anchor, { month: "long", year: "numeric" })),
      h("div", { class: "scroll" }, h("div", { class: "month" },
        h("span", { class: "col-head" }, t("calendar.week_short")), weekdays("short").map(name => h("span", { class: "col-head" }, name)), rows))]
  },

  week() {
    const from = monday(anchor), to = addDays(from, 6), HOUR = 44
    const days = Array.from({ length: 7 }, (_, i) => addDays(from, i))
    const events = agenda(all("event"), from, to)
    const minutes = time => { const [hour, minute] = time.split(":").map(Number); return hour * 60 + minute }
    const grid = days.map(day => {
      const timed = columns(events.filter(item => item.event.time && item.start <= day && item.end >= day).map(item => {
        const begins = item.start === day ? minutes(item.event.time) : 0
        const ends = item.end > day ? 1440 : item.event.finish ? minutes(item.event.finish) : Math.min(1440, begins + 60)
        return { item, from: begins, to: Math.max(ends, begins + 25) }
      }))
      const column = h("div", { class: dayClass(day), "data-day": day, style: `height:${24 * HOUR}px`, onclick: click => {
        const hour = Math.floor((click.clientY - column.getBoundingClientRect().top) / HOUR)
        newOn(day, `${String(Math.min(23, Math.max(0, hour))).padStart(2, "0")}:00`)
      } }, timed.map(block => {
        const node = chip(block.item, true)
        node.style.cssText = `top:${block.from / 60 * HOUR}px;height:${(block.to - block.from) / 60 * HOUR - 2}px;left:${block.lane / block.lanes * 100}%;width:calc(${100 / block.lanes}% - 3px)`
        return node
      }), day === today && h("div", { class: "now-line" }))
      return column
    })
    const content = h("div", { class: "scroll week" },
      h("div", { class: "week-head" }, h("span"), days.map(day => h("div", { class: dayClass(day) },
        dayButton(day, formatDay(day, { weekday: "short", day: "numeric" })), marks(day),
        events.filter(item => !item.event.time && item.start <= day && item.end >= day).map(item => chip(item))))),
      h("div", { class: "week-grid" }, h("div", { class: "hours" }, Array.from({ length: 24 }, (_, hour) => h("span", { style: `top:${hour * HOUR}px` }, `${String(hour).padStart(2, "0")}:00`))), grid))
    const short = day => formatDay(day, { day: "numeric", month: "long" })
    return [t("calendar.week_of", { week: isoWeek(from).week, from: short(from), to: `${short(to)} ${parts(to).year}` }), content,
      () => { content.scrollTop = 7 * HOUR }]
  },

  year() {
    const { year } = parts(anchor), busy = new Map()
    for (const { start, end } of agenda(all("event"), `${year}-01-01`, `${year}-12-31`)) {
      for (let day = start < `${year}-01-01` ? `${year}-01-01` : start; day <= end && parts(day).year === year; day = addDays(day, 1)) busy.set(day, (busy.get(day) || 0) + 1)
    }
    const names = months("long"), letters = weekdays("narrow")
    return [String(year), h("div", { class: "year" }, names.map((name, i) => {
      const first = iso(year, i + 1, 1)
      return h("section", { class: "card" }, h("button", { type: "button", class: "plain", onclick: () => go("month", first) }, h("h3", {}, capital(name))),
        h("div", { class: "mini" }, letters.map(letter => h("span", { class: "col-head" }, letter)),
          Array.from({ length: daysInMonth(year, i + 1) }, (_, d) => {
            const day = addDays(first, d), count = busy.get(day) || 0, key = showHolidays() && holiday(day)
            return h("button", { type: "button", class: `${dayClass(day)} heat-${Math.min(count, 4)}`, style: d ? null : `grid-column:${weekday(day)}`,
              title: [formatDay(day), key && t(`holidays.${key}`), count && t("calendar.count", { count })].filter(Boolean).join(", "),
              onclick: () => go("week", day) }, String(d + 1))
          })))
    }))]
  },

  list() {
    const to = addMonths(anchor, 12), byDay = new Map()
    const note = day => byDay.get(day) || byDay.set(day, []).get(day)
    for (const item of agenda(all("event"), anchor, to)) note(item.start < anchor ? anchor : item.start).push(item)
    const any = byDay.size > 0
    if (showHolidays()) for (let day = anchor; day <= to; day = addDays(day, 1)) if (holiday(day)) note(day)
    return [formatDay(anchor), h("div", { class: "agenda" }, !any && h("p", { class: "empty" }, t("calendar.empty")),
      [...byDay].sort(([a], [b]) => a.localeCompare(b)).slice(0, 400).map(([day, items]) => h("section", { class: dayClass(day) },
        h("h3", {}, capital(formatDay(day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })), " ", marks(day)),
        items.map(item => h("div", { class: "agenda-item" }, h("span", {}, hours(item.event) || t("calendar.all_day")), chip({ event: { ...item.event, time: "" } }))))))]
  },

  // The year as a circle, January at the top, read clockwise.
  wheel() {
    const { year } = parts(anchor), first = `${year}-01-01`, last = `${year}-12-31`, length = dayOfYear(last)
    const turn = day => daysBetween(first, day) / length, C = 300
    const ring = months("short").map((name, i) => {
      const start = iso(year, i + 1, 1), from = turn(start), to = from + daysInMonth(year, i + 1) / length
      const [x, y] = polar(C, C, 268, (from + to) / 2)
      return s("g", { class: "wheel-month", role: "button", tabindex: 0, "aria-label": name, onclick: () => go("month", start), onkeydown: key => { if (key.key === "Enter") go("month", start) } },
        s("path", { d: arc(C, C, 268, from + 0.002, to - 0.002), class: `season-${Math.floor((i + 1) % 12 / 3)}` }), s("text", { x, y }, name))
    })
    const dayMarks = Array.from({ length }, (_, i) => {
      const day = addDays(first, i), key = showHolidays() && holiday(day), moon = showMoons() ? moonPhase(day) : null
      const [x1, y1] = polar(C, C, 244, (i + 0.5) / length), [x2, y2] = polar(C, C, weekday(day) > 5 ? 232 : 238, (i + 0.5) / length)
      const [mx, my] = polar(C, C, 224, (i + 0.5) / length)
      return [s("line", { x1, y1, x2, y2, class: key ? "tick off" : weekday(day) > 5 ? "tick weekend" : "tick" }, key && s("title", {}, `${formatDay(day)}, ${t(`holidays.${key}`)}`)),
        moon === 2 && s("circle", { cx: mx, cy: my, r: 3.5, class: "full-moon" }, s("title", {}, `${formatDay(day)}, ${t("calendar.moons.2")}`))]
    })
    const spans = columns(agenda(all("event"), first, last).map(item => ({ item, from: Math.max(0, turn(item.start)), to: Math.min(1, turn(addDays(item.end, 1))) }))
      .map(span => ({ ...span, to: Math.max(span.to, span.from + 0.008) })))
    const arcs = spans.map(({ item, from, to, lane }) => s("path", { d: arc(C, C, 206 - lane % 8 * 13, from, to), class: `wheel-event c-${item.event.color}`, onclick: () => open(item.event) },
      s("title", {}, `${item.event.title}, ${formatDay(item.start)}`)))
    const inYear = parts(today).year === year
    const center = inYear ? [s("text", { x: C, y: C - 14, class: "wheel-year" }, String(year)),
      s("text", { x: C, y: C + 16 }, t("calendar.elapsed", { percent: formatNumber(dayOfYear(today) / length, { style: "percent" }) })),
      s("text", { x: C, y: C + 36 }, t("calendar.left", { count: length - dayOfYear(today) }))] : s("text", { x: C, y: C, class: "wheel-year" }, String(year))
    const [x1, y1] = polar(C, C, 98, turn(today)), [x2, y2] = polar(C, C, 290, turn(today))
    return [String(year), s("svg", { viewBox: "0 0 600 600", class: "wheel" }, ring, dayMarks, arcs, inYear && s("line", { x1, y1, x2, y2, class: "wheel-hand" }), center)]
  }
}

// ---- Moving around ------------------------------------------------------------------------------

const current = () => VIEWS[pref("calendar-view")] ? pref("calendar-view") : "month"
const STEPS = { week: n => addDays(anchor, n * 7), month: n => addMonths(`${anchor.slice(0, 7)}-01`, n), year: n => addMonths(anchor, n * 12), wheel: n => addMonths(anchor, n * 12), list: n => addMonths(anchor, n) }

function go(name, day) {
  anchor = day
  if (name === current()) draw(true)
  else {
    fresh = true
    setPref("calendar-view", name)
  }
}

let fresh = true // the view was just opened: it starts at its usual place
function draw(opened = false) {
  const before = $(".scroll", view), place = before && [before.scrollTop, before.scrollLeft]
  const [title, content, ready] = VIEWS[current()]()
  $("#title").textContent = title
  view.replaceChildren(content)
  light(current())
  $("#holidays").checked = showHolidays()
  $("#moons").checked = showMoons()
  if (fresh || opened || !place) ready?.()
  else $(".scroll", view)?.scrollTo(place[1], place[0])
  fresh = false
  moveLine()
}

function moveLine() {
  const line = $(".now-line", view), now = new Date()
  if (line) line.style.top = `${(now.getHours() + now.getMinutes() / 60) * 44}px`
}

const light = choice($("#views"), current(), name => go(name, anchor))
const step = n => { anchor = STEPS[current()](n); draw(true) }
$("#previous").onclick = () => step(-1)
$("#next").onclick = () => step(1)
$("#now").onclick = () => { anchor = today; draw(true) }
$("#new").onclick = () => newOn(anchor)
$("#holidays").onchange = event => setPref("holidays", event.target.checked)
$("#moons").onchange = event => setPref("moons", event.target.checked)
$("#export").onclick = () => download("calendar.ics", "text/calendar", calendarFile(all("event")))
document.addEventListener("keydown", event => {
  if (dialog.open || event.target.matches("input, textarea, select") || event.ctrlKey || event.altKey || event.metaKey) return
  if (event.key === "ArrowLeft") step(-1)
  if (event.key === "ArrowRight") step(1)
})

onChange(() => draw())
draw()
setInterval(() => {
  moveLine()
  if (dayOf() !== today) { today = dayOf(); draw() }
}, 30e3)
