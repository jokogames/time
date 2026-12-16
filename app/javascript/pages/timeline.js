import { $, $$, download, edit, h, s } from "#lib/dom"
import { formatDay, t } from "#lib/i18n"
import { addMonths, dayOf, daysBetween, difference, fromNumber, isDay, parts, toNumber } from "#lib/dates"
import { bounds, extent, pack, readPartial, ticks } from "#lib/span"
import { choice } from "#lib/choice"
import { all, local, onChange, pref, put, remove, setLocal, setPref } from "#lib/store"
import { spellGap } from "#lib/spell"

const view = $("#view"), dialog = $("#moment"), message = $("#message")
const today = dayOf(), now = toNumber(today)
const CATEGORIES = new Map($$('[name="category"] option', dialog).map(option => [option.value, option.textContent]))
const ROW = 34, AXIS = 34, MIN = 0.002, MAX = 60 // pixels per day

const moments = () => all("moment").filter(moment => readPartial(moment.start)).sort((a, b) => extent(a, today)[0] - extent(b, today)[0])
const hidden = () => local("timeline-hidden", [])
const visible = () => moments().filter(moment => !hidden().includes(moment.category))

// "1998", "September 2004" or "14 July 2004"
function say(partial) {
  if (partial === "now") return t("timeline.now")
  const options = { 4: { year: "numeric" }, 7: { year: "numeric", month: "long" } }[partial.length] || { dateStyle: "long" }
  return formatDay(bounds(partial)[0], options)
}
const when = moment => say(moment.start) + (moment.end ? ` – ${say(moment.end)}` : "")

function open(moment) {
  edit(dialog, { category: "life", ...moment, end: moment?.end === "now" ? "" : moment?.end, now: moment?.end === "now" }, {
    save({ title, start, end, now, category, notes }) {
      if (!title) return t("timeline.need_title")
      const from = readPartial(start)
      if (!from) return t("timeline.bad_start")
      const to = now ? "now" : end ? readPartial(end) : ""
      const last = to === "now" ? today : to && bounds(to)[1]
      if (to === null || (last && last < bounds(from)[0])) return t("timeline.bad_end")
      put("moment", { id: moment?.id, title, start: from, end: to, category, notes })
    },
    remove: moment?.id && (() => remove(moment.id))
  })
}

// ---- The line -----------------------------------------------------------------------------------

let from, scale // the day at the left edge, and how many pixels a day takes

function width() { return Math.max(320, view.clientWidth) }

function fit() {
  const spans = visible().map(moment => extent(moment, today))
  const first = Math.min(now - 365, ...spans.map(span => span[0])), last = Math.max(now + 60, ...spans.map(span => span[1]))
  const margin = (last - first) * 0.05
  scale = Math.min(MAX, width() / (last - first + margin * 2))
  from = first - margin
}

function zoom(factor, x = width() / 2) {
  const day = from + x / scale
  scale = Math.min(MAX, Math.max(MIN, scale * factor))
  from = day - x / scale
  drawLine()
}

const tickText = (unit, day) => unit === "year" ? String(parts(day).year)
  : unit === "month" ? (parts(day).month === 1 ? String(parts(day).year) : formatDay(day, { month: "short" }))
    : formatDay(day, { day: "numeric", month: "short" })

// The line as it is seen now.
function lineDrawing() {
  const W = width(), { unit, marks } = ticks(Math.max(from, -719000), from + W / scale, scale)
  const boxes = visible().map(moment => {
    const [start, end] = extent(moment, today), x = start * scale
    const long = Boolean(moment.end), bar = long ? Math.max(6, (end - start) * scale) : 12
    const text = moment.title.length * 7.4 + 14
    return { moment, long, bar, text, from: x, to: x + (long ? Math.max(bar, text) : bar + text) }
  })
  const rows = pack(boxes), H = AXIS + Math.max(4, rows) * ROW + 16, left = from * scale
  const nowX = (now + 0.5) * scale - left
  return s("svg", { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: "line", xmlns: "http://www.w3.org/2000/svg" },
    marks.map(mark => {
      const x = mark.at * scale - left
      return s("g", { class: unit !== "year" && parts(mark.day).month === 1 && parts(mark.day).day === 1 ? "axis strong" : "axis" },
        s("line", { x1: x, y1: AXIS - 6, x2: x, y2: H }), s("text", { x: x + 5, y: 18 }, tickText(unit, mark.day)))
    }),
    nowX >= 0 && nowX <= W && s("line", { x1: nowX, y1: AXIS - 6, x2: nowX, y2: H, class: "now" }),
    boxes.filter(box => box.to >= left && box.from <= left + W).map(box => {
      const x = box.from - left, y = AXIS + 8 + box.row * ROW
      // The name of a period that started off screen stays in sight, within its bar.
      const textX = box.long ? Math.min(Math.max(x, 4), Math.max(x, x + box.bar - box.text)) + 7 : x + 18
      return s("g", { class: `moment k-${box.moment.category}`, tabindex: 0, role: "button", "data-id": box.moment.id,
        "aria-label": `${box.moment.title}, ${when(box.moment)}`, onkeydown: event => { if (event.key === "Enter") open(box.moment) } },
        s("title", {}, [box.moment.title, when(box.moment), box.moment.notes].filter(Boolean).join("\n")),
        box.long ? s("rect", { x, y, width: box.bar, height: ROW - 8, rx: 6 }) : s("circle", { cx: x + 6, cy: y + 13, r: 6 }),
        s("text", { x: textX, y: y + 17.5 }, box.moment.title))
    }))
}

function drawLine() {
  if (scale === undefined) fit()
  const board = $(".board", view)
  if (board) board.replaceChildren(lineDrawing())
}

// Dragging moves the line, two fingers zoom it, a press that does not move opens the moment.
function lineView() {
  const board = h("div", { class: "board" }), fingers = new Map()
  let moved = 0
  const x = event => event.clientX - board.getBoundingClientRect().left
  board.addEventListener("pointerdown", event => {
    if (event.button) return
    if (!fingers.size) moved = 0
    fingers.set(event.pointerId, x(event))
  })
  board.addEventListener("pointermove", event => {
    if (!fingers.has(event.pointerId)) return
    const before = [...fingers.values()], was = fingers.get(event.pointerId)
    fingers.set(event.pointerId, x(event))
    moved += Math.abs(x(event) - was)
    if (moved > 4 && !board.hasPointerCapture(event.pointerId)) board.setPointerCapture(event.pointerId)
    if (fingers.size === 2) {
      const after = [...fingers.values()], gap = ([a, b]) => Math.max(20, Math.abs(a - b))
      zoom(gap(after) / gap(before), (after[0] + after[1]) / 2)
    } else if (moved > 4) {
      from -= (x(event) - was) / scale
      drawLine()
    }
  })
  for (const type of ["pointerup", "pointercancel"]) board.addEventListener(type, event => fingers.delete(event.pointerId))
  board.addEventListener("pointerleave", event => { if (!board.hasPointerCapture(event.pointerId)) fingers.delete(event.pointerId) })
  board.addEventListener("click", event => {
    const id = event.target.closest("[data-id]")?.dataset.id
    if (id && moved <= 4) open(moments().find(moment => moment.id === id))
  })
  board.addEventListener("wheel", event => {
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault()
      zoom(Math.exp(-event.deltaY * 0.004), x(event))
    } else if (event.shiftKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
      event.preventDefault()
      from += (event.deltaX || event.deltaY) / scale
      drawLine()
    }
  }, { passive: false })
  return [board, h("p", { class: "note" }, moments().length ? view.dataset.hint : t("timeline.empty"))]
}

// ---- The other views ----------------------------------------------------------------------------

function weeksView() {
  const birth = pref("birth", "")
  if (!isDay(birth) || birth > today) return [h("p", { class: "empty" }, t("timeline.need_birth"))]
  const spans = visible().map(moment => ({ moment, span: extent(moment, today) }))
  const periods = spans.filter(({ moment }) => moment.end), points = spans.filter(({ moment }) => !moment.end)
  const cells = [], CELL = 11
  for (let year = 0; year < 90; year++) {
    const first = toNumber(addMonths(birth, year * 12)), next = toNumber(addMonths(birth, year * 12 + 12))
    if (year % 10 === 0) cells.push(s("text", { x: 22, y: year * CELL + 9, class: "age" }, String(year)))
    for (let week = 0; week < 52; week++) {
      const start = first + week * 7, end = week === 51 ? next : start + 7 // the last week takes the year's odd days
      // A moment wins over a period, and the latest begun over the others.
      const at = points.find(({ span }) => span[0] >= start && span[0] < end && span[1] - span[0] <= 31) ||
        periods.filter(({ span }) => span[0] < end && span[1] > start).at(-1)
      const state = start > now ? "ahead" : end > now ? "present" : "past"
      cells.push(s("rect", { x: 28 + week * CELL, y: year * CELL, width: CELL - 2, height: CELL - 2, rx: 2, class: `${state}${at && start <= now ? ` k-${at.moment.category}` : ""}`,
        "data-start": start, "data-age": year, "data-id": at?.moment.id }))
    }
  }
  const tip = h("p", { class: "note", role: "status" }, t("timeline.lived", { weeks: t("units.weeks", { count: Math.floor(daysBetween(birth, today) / 7) }) }))
  const rest = tip.textContent
  const drawing = s("svg", { viewBox: `0 0 ${28 + 52 * CELL} ${90 * CELL}`, class: "life" }, cells)
  drawing.addEventListener("pointerover", event => {
    const { start, age, id } = event.target.dataset
    if (!start) { tip.textContent = rest; return }
    const moment = id && spans.find(item => item.moment.id === id)?.moment
    tip.textContent = t("timeline.week", { age: t("units.years", { count: Number(age) }), day: formatDay(fromNumber(Number(start))) }) + (moment ? ` · ${moment.title}` : "")
  })
  drawing.addEventListener("click", event => {
    const id = event.target.dataset.id
    if (id) open(moments().find(moment => moment.id === id))
  })
  return [tip, drawing]
}

function listView() {
  const list = visible()
  if (!list.length) return [h("p", { class: "empty" }, t("timeline.empty"))]
  return [h("div", { class: "agenda" }, list.reverse().map(moment => {
    const [start, end] = extent(moment, today), gap = moment.end && difference(fromNumber(start), fromNumber(end))
    return h("button", { type: "button", class: `plain story k-${moment.category}`, onclick: () => open(moment) },
      h("small", {}, when(moment), gap ? ` · ${spellGap(gap.years ? { ...gap, days: 0 } : gap)}` : ""),
      h("strong", {}, moment.title), h("small", {}, CATEGORIES.get(moment.category)), moment.notes && h("p", {}, moment.notes))
  }))]
}

// ---- All of it ----------------------------------------------------------------------------------

const VIEWS = { line: lineView, weeks: weeksView, list: listView }
const current = () => VIEWS[local("timeline-view")] ? local("timeline-view") : "line"

function draw() {
  light(current())
  $("#zoom").hidden = $("#image").hidden = current() !== "line"
  const used = new Set(moments().map(moment => moment.category)), off = hidden()
  $("#filters").replaceChildren(...[...CATEGORIES].filter(([key]) => used.has(key)).map(([key, name]) =>
    h("button", { type: "button", class: `filter k-${key}`, "aria-pressed": String(!off.includes(key)),
      onclick: () => setLocal("timeline-hidden", off.includes(key) ? off.filter(other => other !== key) : [...off, key]) }, name)))
  if (document.activeElement !== $("#birth")) $("#birth").value = pref("birth", "")
  view.replaceChildren(...VIEWS[current()]())
  if (current() === "line") drawLine()
}

const light = choice($("#views"), current(), name => setLocal("timeline-view", name))
$("#new").onclick = () => open()
$("#zoom-in").onclick = () => zoom(1.6)
$("#zoom-out").onclick = () => zoom(1 / 1.6)
$("#fit").onclick = () => { fit(); drawLine() }
$("#birth").onchange = event => setPref("birth", event.target.value)
new ResizeObserver(() => { if (current() === "line") drawLine() }).observe(view)

$("#export").onclick = () => download("timeline.json", "application/json",
  JSON.stringify({ timeline: 1, birth: pref("birth", ""), moments: moments() }, null, 2))

$("#import").onchange = async event => {
  const file = event.target.files[0]
  event.target.value = ""
  try {
    const { timeline, birth, moments } = JSON.parse(await file.text())
    if (timeline !== 1 || !Array.isArray(moments)) throw new Error("not a timeline")
    const text = (value, length) => String(value ?? "").slice(0, length)
    const good = moments.filter(moment => moment?.title && readPartial(moment.start) && (!moment.end || moment.end === "now" || readPartial(moment.end)))
    for (const moment of good.slice(0, 2000)) {
      put("moment", { id: /^[a-z0-9-]{1,40}$/.test(moment.id) ? moment.id : undefined, title: text(moment.title, 120), start: readPartial(moment.start),
        end: moment.end === "now" ? "now" : moment.end ? readPartial(moment.end) : "", category: CATEGORIES.has(moment.category) ? moment.category : "other", notes: text(moment.notes, 2000) })
    }
    if (isDay(birth) && !pref("birth")) setPref("birth", birth)
    fit()
    draw()
    message.textContent = t("timeline.imported", { count: good.length })
  } catch { message.textContent = t("timeline.bad_file") }
}

// The picture carries its colours itself: it will be opened without the page's style.
$("#image").onclick = () => {
  const drawing = $("svg.line", view), copy = drawing.cloneNode(true)
  const from = $$("*", drawing), to = $$("*", copy)
  from.forEach((node, i) => {
    const style = getComputedStyle(node)
    for (const name of ["fill", "stroke", "stroke-width", "stroke-dasharray", "font", "opacity"]) to[i].style.setProperty(name, style.getPropertyValue(name))
  })
  copy.prepend(s("rect", { width: "100%", height: "100%", fill: getComputedStyle(document.body).backgroundColor }))
  download("timeline.svg", "image/svg+xml", new XMLSerializer().serializeToString(copy))
}

onChange(draw)
draw()
