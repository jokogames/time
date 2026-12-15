import { $, $$, arc, h, polar, s } from "#lib/dom"
import { capital, formatDay, lang, locale, t } from "#lib/i18n"
import { addDays, at, dayOf, dayOfYear, daysInMonth, iso, isoWeek, parts, weekday } from "#lib/dates"
import { CITIES, formatOffset, inZone, offset } from "#lib/zones"
import { choice } from "#lib/choice"
import { timeInWords } from "#lib/words"
import { all, onChange, pref, put, remove, setPref } from "#lib/store"
import { collate } from "#lib/spell"

const HERE = Intl.DateTimeFormat().resolvedOptions().timeZone
const pad = n => String(n).padStart(2, "0")
const face = $("#face")
let correction = 0 // what to add to this computer's clock to get the server's

// ---- The faces: each draws once and returns what updates it -------------------------------------

const FACES = {
  digital() {
    const main = h("span"), small = h("small")
    face.append(h("div", { class: "digital" }, main, small))
    return now => {
      const twelve = pref("twelve", false), hours = now.getHours()
      main.textContent = `${twelve ? hours % 12 || 12 : pad(hours)}:${pad(now.getMinutes())}`
      small.textContent = [pref("seconds", true) ? pad(now.getSeconds()) : "", twelve ? (hours < 12 ? "AM" : "PM") : ""].join(" ").trim()
    }
  },

  analog() {
    const hand = (length, back, width, kind) => s("line", { x1: 100, y1: 100 + back, x2: 100, y2: 100 - length, "stroke-width": width, class: `hand ${kind}` })
    const hours = hand(48, 8, 6, "hour"), minutes = hand(72, 10, 4, "minute"), seconds = hand(78, 16, 1.6, "second")
    const marks = Array.from({ length: 60 }, (_, i) => {
      const big = i % 5 === 0, [x1, y1] = polar(100, 100, big ? 82 : 87, i / 60), [x2, y2] = polar(100, 100, 91, i / 60)
      return s("line", { x1, y1, x2, y2, class: big ? "mark big" : "mark" })
    })
    const numbers = Array.from({ length: 12 }, (_, i) => {
      const [x, y] = polar(100, 100, 70, (i + 1) / 12)
      return s("text", { x, y, class: "number" }, String(i + 1))
    })
    face.append(s("svg", { viewBox: "0 0 200 200", class: "dial" },
      s("circle", { cx: 100, cy: 100, r: 96, class: "rim" }), marks, numbers, hours, minutes, seconds, s("circle", { cx: 100, cy: 100, r: 4, class: "pin" })))
    const turn = (node, part) => node.setAttribute("transform", `rotate(${part * 360} 100 100)`)
    return now => {
      const second = now.getSeconds(), minute = now.getMinutes() + second / 60
      turn(seconds, second / 60)
      turn(minutes, minute / 60)
      turn(hours, (now.getHours() % 12 + minute / 60) / 12)
      seconds.style.display = pref("seconds", true) ? "" : "none"
    }
  },

  words() {
    const text = h("p", { class: "in-words" })
    face.append(text)
    return now => { text.textContent = capital(timeInWords(now.getHours(), now.getMinutes(), lang)) }
  },

  rings() {
    const names = ["second", "minute", "hour", "week", "month", "year"]
    const rings = names.map((name, i) => {
      const radius = 92 - i * 12, path = s("path", { class: `ring-arc r${i}` })
      return { path, radius, node: s("g", {}, s("circle", { cx: 100, cy: 100, r: radius, class: "ring-track" }), path) }
    })
    const legend = names.map((name, i) => {
      const value = h("strong")
      return { value, node: h("li", { class: `r${i}` }, t(`clocks.rings.${name}`), " ", value) }
    })
    face.append(h("div", { class: "rings" }, s("svg", { viewBox: "0 0 200 200", class: "dial" }, rings.map(ring => ring.node)), h("ul", {}, legend.map(item => item.node))))
    return now => {
      const today = dayOf(now), { year, month, day } = parts(today)
      const second = now.getSeconds() / 60, minute = (now.getMinutes() + second) / 60, hour = (now.getHours() + minute) / 24
      const length = daysInMonth(year, 2) === 29 ? 366 : 365
      const shares = [second, minute, hour, (weekday(today) - 1 + hour) / 7, (day - 1 + hour) / daysInMonth(year, month), (dayOfYear(today) - 1 + hour) / length]
      shares.forEach((share, i) => {
        rings[i].path.setAttribute("d", arc(100, 100, rings[i].radius, 0, Math.max(share, 0.0001)))
        legend[i].value.textContent = `${Math.floor(share * 100)} %`
      })
    }
  },

  binary() {
    const columns = [2, 4, 3, 4, 3, 4].map(bits => Array.from({ length: bits }, () => h("i")))
    const digits = columns.map(() => h("small"))
    const nodes = columns.map((bits, i) => h("div", { class: i % 2 ? "bits pair" : "bits" }, bits, digits[i]))
    face.append(h("div", { class: "binary" }, nodes))
    return now => {
      const text = [now.getHours(), now.getMinutes(), now.getSeconds()].map(pad).join("")
      columns.forEach((bits, i) => {
        digits[i].textContent = text[i]
        bits.forEach((bit, j) => bit.classList.toggle("on", Boolean(Number(text[i]) >> (bits.length - 1 - j) & 1)))
      })
      for (const node of nodes.slice(4)) node.hidden = !pref("seconds", true)
    }
  }
}

let update, shown
function setFace() {
  const name = FACES[pref("face")] ? pref("face") : "digital"
  if (name === shown) return
  shown = name
  face.replaceChildren()
  update = FACES[name]()
}

const light = choice($("#faces"), pref("face", "digital"), value => setPref("face", value))
for (const [id, fallback] of [["twelve", false], ["seconds", true]]) {
  $(`#${id}`).onchange = event => setPref(id, event.target.checked)
  onChange(() => { $(`#${id}`).checked = pref(id, fallback) })
  $(`#${id}`).checked = pref(id, fallback)
}
$("#full").onclick = () => document.fullscreenElement ? document.exitFullscreen() : $("#clock").requestFullscreen()

// How far this computer's clock is from the server's, from the quickest of a few round trips.
async function measure() {
  let best = null
  for (let i = 0; i < 5; i++) {
    const before = Date.now()
    const { now } = await (await fetch("/time/now", { cache: "no-store" })).json()
    const after = Date.now()
    if (!best || after - before < best.trip) best = { trip: after - before, gap: (before + after) / 2 - now }
  }
  const seconds = Math.abs(best.gap / 1000)
  const sure = seconds > 0.5 && Math.abs(best.gap) > best.trip
  if (sure) correction = -best.gap
  $("#drift").textContent = sure
    ? t(best.gap > 0 ? "clocks.ahead" : "clocks.behind", { seconds: seconds.toLocaleString(locale, { maximumFractionDigits: 1 }) })
    : t("clocks.exact")
}
measure().catch(() => {})

// ---- World clocks -------------------------------------------------------------------------------

const cityName = ([fr, en]) => lang === "fr" ? fr : en
const zoneName = zone => zone.split("/").at(-1).replaceAll("_", " ")
const names = new Map(CITIES.map(city => [cityName(city), city[2]]))
for (const zone of Intl.supportedValuesOf?.("timeZone") || []) if (![...names.values()].includes(zone)) names.set(zone, zone)
$("#zones").append(...[...names.keys()].sort(collate).map(name => h("option", { value: name })))

// A city is kept by its zone and French name, so that it reads in the language of the page.
function label(city) {
  const known = CITIES.find(([fr, , zone]) => fr === city.name && zone === city.zone)
  return known ? cityName(known) : zoneName(city.zone)
}

const fold = text => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim()
$("#add-city").onsubmit = event => {
  event.preventDefault()
  const form = event.target, wanted = fold(form.elements.city.value), error = $(".error", form)
  const found = [...names].find(([name, zone]) => wanted && [name, zone, zoneName(zone)].some(text => fold(text) === wanted))
  if (!found) return error.textContent = t("clocks.unknown")
  const [name, zone] = found
  const kept = CITIES.find(city => cityName(city) === name && city[2] === zone)?.[0] || zone
  if (cities().some(city => city.name === kept)) return error.textContent = t("clocks.already")
  error.textContent = ""
  put("city", { name: kept, zone, order: Date.now() })
  form.reset()
}

const cities = () => all("city").sort((a, b) => a.order - b.order)

let cards = []
function drawCities() {
  cards = cities().map(city => {
    const time = h("div", { class: "count" }), about = h("p")
    return { city, time, about, node: h("article", { class: "card city" },
      h("button", { type: "button", class: "close", "aria-label": `${t("remove")} ${label(city)}`, onclick: () => remove(city.id) }, "×"),
      h("h3", {}, label(city)), time, about) }
  })
  $("#cities").replaceChildren(...cards.map(card => card.node))
}

function clockText(hour, minute) {
  return pref("twelve", false) ? `${hour % 12 || 12}:${pad(minute)} ${hour < 12 ? "AM" : "PM"}` : `${pad(hour)}:${pad(minute)}`
}

function updateCities(now) {
  const today = dayOf(now), mine = -now.getTimezoneOffset()
  for (const { city, time, about, node } of cards) {
    const there = inZone(now.getTime(), city.zone), gap = offset(now.getTime(), city.zone) - mine
    const day = iso(there.year, there.month, there.day)
    time.textContent = clockText(there.hour, there.minute)
    about.textContent = [gap ? t("clocks.hours", { offset: formatOffset(gap) }) : t("clocks.same"),
      day > today ? t("clocks.tomorrow") : day < today ? t("clocks.yesterday") : null].filter(Boolean).join(", ")
    node.classList.toggle("night", there.hour < 7 || there.hour >= 21)
  }
}

// ---- Hour by hour, side by side -----------------------------------------------------------------

$("#compare-day").value = dayOf()
$("#compare-day").onchange = drawCompare

const kind = hour => hour >= 9 && hour < 18 ? "work" : hour >= 7 && hour < 22 ? "awake" : "asleep"

function drawCompare() {
  const day = $("#compare-day").value || dayOf()
  const rows = [{ name: null, zone: HERE }, ...cities()]
  const hours = Array.from({ length: 24 }, (_, hour) => at(day, `${pad(hour)}:00`).getTime())
  const local = rows.map(row => hours.map(time => inZone(time, row.zone)))
  // An hour suits when it falls between 8 and 20 for everyone.
  const good = hours.map((_, i) => local.every(row => row[i].hour >= 8 && row[i].hour < 20))
  const thisHour = day === dayOf() ? new Date().getHours() : -1
  $("#compare").replaceChildren(h("tbody", {}, rows.map((row, r) => h("tr", {},
    h("th", { scope: "row" }, row.name ? label(row) : `${t("clocks.here")} (${zoneName(HERE)})`),
    local[r].map((there, i) => h("td", {
      class: [kind(there.hour), good[i] && rows.length > 1 && "good", i === thisHour && "current"].filter(Boolean).join(" "),
      title: `${formatDay(iso(there.year, there.month, there.day), { weekday: "long", day: "numeric", month: "long" })}, ${clockText(there.hour, there.minute)}`
    }, String(there.hour), there.minute ? h("small", {}, pad(there.minute)) : null))))))

  const ranges = []
  good.forEach((suits, i) => {
    if (!suits) return
    if (ranges.at(-1)?.[1] === i) ranges.at(-1)[1] = i + 1
    else ranges.push([i, i + 1])
  })
  $("#best").textContent = rows.length < 2 ? "" : ranges.length
    ? t("clocks.best", { hours: ranges.map(([from, to]) => `${clockText(from, 0)} – ${clockText(to % 24, 0)}`).join(", ") })
    : t("clocks.no_best")
}

// ---- All of it, every second --------------------------------------------------------------------

let day
function draw() {
  const now = new Date(Date.now() + correction)
  update(now)
  updateCities(now)
  if (day === dayOf(now)) return
  day = dayOf(now)
  $("#today").textContent = `${capital(formatDay(day, { dateStyle: "full" }))} · ${t("clocks.week", { week: isoWeek(day).week, day: dayOfYear(day) })}`
}

function refresh() {
  light(pref("face", "digital"))
  setFace()
  drawCities()
  drawCompare()
  draw()
}
onChange(refresh)
refresh()

function tick() {
  draw()
  setTimeout(tick, 1000 - (Date.now() + correction) % 1000 + 5)
}
tick()
