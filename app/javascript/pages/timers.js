import { $, arc, edit, h, read, s } from "#lib/dom"
import { capital, formatDay, t } from "#lib/i18n"
import { extendTimer, formatDuration, nextPhase, parseDuration, pauseTimer, resetTimer, startTimer, stopwatchTime, timerLeft } from "#lib/clockwork"
import { all, local, onChange, put, remove, setLocal } from "#lib/store"
import { stop } from "#lib/ringer"
import { spellTime } from "#lib/spell"

const button = (text, onclick, kind = "ghost") => h("button", { type: "button", class: `button small ${kind}`, onclick }, text)

// A dial that empties as the time goes: { node, set(left, length) }.
function dial() {
  const path = s("path", { class: "ring-arc" }), text = h("span", { class: "count" })
  return {
    node: h("div", { class: "timer-dial" }, s("svg", { viewBox: "0 0 120 120" }, s("circle", { cx: 60, cy: 60, r: 54, class: "ring-track" }), path), text),
    set(left, length) {
      path.setAttribute("d", left > 0 ? arc(60, 60, 54, 0, left / Math.max(length, left)) : "")
      text.textContent = formatDuration(left, { up: true })
    }
  }
}

// ---- Timers -------------------------------------------------------------------------------------

function add(length, label = "", sound = "bell") {
  put("timer", startTimer({ length, left: length, label, sound, made: Date.now() }, Date.now()))
}

$("#presets").append(...[1, 3, 5, 10, 15, 25, 45, 60].map(minutes =>
  button(t("units.minutes", { count: minutes }), () => add(minutes * 60e3))))

$("#add-timer").onsubmit = event => {
  event.preventDefault()
  const form = event.target, { duration, label, sound } = read(form)
  const ms = parseDuration(duration)
  $(".error", form).textContent = ms > 0 && ms <= 1000 * 3600e3 ? "" : t("timers.bad_length")
  if (!$(".error", form).textContent) {
    add(ms, label, sound)
    form.elements.duration.value = form.elements.label.value = ""
  }
}

let timers = []
function drawTimers() {
  timers = all("timer").sort((a, b) => a.made - b.made).map(timer => {
    const face = dial(), change = how => () => { stop(timer.id); put("timer", how(timer, Date.now())) }
    const untouched = !timer.ends && timer.left === timer.length
    return { timer, face, node: h("article", { class: "card timer" },
      h("button", { type: "button", class: "close", "aria-label": `${t("remove")} ${timer.label || t("timers.timer")}`, onclick: () => { stop(timer.id); remove(timer.id) } }, "×"),
      h("h3", {}, timer.label || t("timers.timer")), face.node,
      h("div", { class: "toolbar center" },
        timer.ends ? button(t("timers.pause"), change(pauseTimer), "") : button(t(untouched ? "timers.start" : "timers.resume"), change(startTimer), ""),
        button(t("timers.more"), change(timer => extendTimer(timer, 60e3))),
        !untouched && button(t("timers.reset"), change(resetTimer)))) }
  })
  $("#timers").replaceChildren(...timers.map(item => item.node))
  if (!timers.length) $("#timers").append(h("p", { class: "empty" }, t("timers.empty")))
}

// ---- Stopwatch ----------------------------------------------------------------------------------

const watch = () => local("stopwatch", { from: null, kept: 0, laps: [] })

function drawWatch() {
  const { from, kept, laps } = watch(), now = Date.now()
  $("#watch-actions").replaceChildren(...[
    from ? button(t("timers.pause"), () => setLocal("stopwatch", { from: null, kept: stopwatchTime(watch(), Date.now()), laps }), "")
      : button(t(kept ? "timers.resume" : "timers.start"), () => setLocal("stopwatch", { from: Date.now(), kept, laps }), ""),
    from && button(t("timers.lap"), () => setLocal("stopwatch", { from, kept, laps: [...laps, stopwatchTime(watch(), Date.now())] })),
    !from && kept > 0 && button(t("timers.reset"), () => setLocal("stopwatch", null))
  ].filter(Boolean))
  const times = laps.map((total, i) => total - (laps[i - 1] || 0))
  const best = Math.min(...times), worst = Math.max(...times)
  $("#laps").replaceChildren(...laps.length ? [
    h("thead", {}, h("tr", {}, ["number", "lap", "total"].map(name => h("th", {}, t(`timers.laps.${name}`))))),
    h("tbody", {}, times.map((time, i) => h("tr", { class: times.length > 2 ? (time === best ? "best" : time === worst ? "worst" : null) : null },
      h("td", {}, String(i + 1)), h("td", {}, formatDuration(time, { hundredths: true })), h("td", {}, formatDuration(laps[i], { hundredths: true })))).reverse())
  ] : [])
  $("#watch").textContent = formatDuration(stopwatchTime({ from, kept }, now), { hundredths: true })
}

// ---- Pomodoro -----------------------------------------------------------------------------------

const DEFAULTS = { work: 25, short: 5, long: 15, rounds: 4 }
const settings = () => ({ ...DEFAULTS, ...local("pomodoro-settings", {}) })
const phaseLength = phase => settings()[phase] * 60e3
// { phase, done, ends, left }: as a timer, with the phase and the rounds of work done.
const pomodoro = () => local("pomodoro", null) || { phase: "work", done: 0, ends: null, left: phaseLength("work") }

const form = $("#pomodoro-settings")
for (const name of Object.keys(DEFAULTS)) form.elements[name].value = settings()[name]
form.onsubmit = event => event.preventDefault()
form.onchange = event => {
  const { name, value, min, max } = event.target
  const number = Math.min(max, Math.max(min, Math.round(value) || DEFAULTS[name]))
  event.target.value = number
  const now = pomodoro(), untouched = !now.ends && now.left === phaseLength(now.phase)
  setLocal("pomodoro-settings", { ...settings(), [name]: number })
  if (untouched) setLocal("pomodoro", { ...now, left: phaseLength(now.phase) })
}

const pomodoroDial = dial(), phaseName = h("strong"), rounds = h("small")
$("#pomodoro").append(phaseName, pomodoroDial.node, rounds)

function drawPomodoro() {
  const state = pomodoro(), over = !state.ends && !state.left
  const move = next => () => { stop("pomodoro"); setLocal("pomodoro", next()) }
  const follow = () => {
    const next = nextPhase(state, settings().rounds)
    return { ...next, ends: Date.now() + phaseLength(next.phase), left: 0 }
  }
  phaseName.textContent = t(over ? `timers.over_${state.phase}` : `timers.${state.phase}`)
  rounds.textContent = t("timers.rounds", { count: state.done + (over && state.phase === "work" ? 1 : 0) })
  const next = nextPhase(state, settings().rounds).phase
  $("#pomodoro").dataset.phase = state.phase
  $("#pomodoro-actions").replaceChildren(...[
    state.ends && button(t("timers.pause"), move(() => pauseTimer(state, Date.now())), ""),
    !state.ends && !over && button(t(state.left === phaseLength(state.phase) ? "timers.start" : "timers.resume"), move(() => startTimer(state, Date.now())), ""),
    button(`${t(`timers.${next}`)} ›`, move(follow), over ? "" : "ghost"),
    local("pomodoro", null) && button(t("timers.reset"), move(() => null))
  ].filter(Boolean))
}

// ---- Countdowns ---------------------------------------------------------------------------------

function openCountdown(countdown) {
  edit($("#countdown"), countdown || { color: "pink" }, {
    save({ label, when, color }) {
      if (!label || !when) return t("timers.need_when")
      put("countdown", { id: countdown?.id, label, when, color, rung: new Date(when) <= new Date() })
    },
    remove: countdown && (() => remove(countdown.id))
  })
}
$("#new-countdown").onclick = () => openCountdown()

let countdowns = []
function drawCountdowns() {
  countdowns = all("countdown").sort((a, b) => a.when.localeCompare(b.when)).map(countdown => {
    const left = h("strong", { class: "left" }), clock = h("span", { class: "count" })
    return { countdown, left, clock, node: h("article", { class: `card countdown c-${countdown.color}` },
      h("button", { type: "button", class: "plain", "aria-label": `${t("edit")} ${countdown.label}`, onclick: () => openCountdown(countdown) },
        h("h3", {}, countdown.label), left, clock,
        h("small", {}, `${capital(formatDay(countdown.when.slice(0, 10), { dateStyle: "full" }))}, ${countdown.when.slice(11, 16)}`))) }
  })
  $("#countdowns").replaceChildren(...countdowns.map(item => item.node))
  if (!countdowns.length) $("#countdowns").append(h("p", { class: "empty" }, t("timers.no_countdown")))
}

// ---- All of it ----------------------------------------------------------------------------------

function tick() {
  const now = Date.now()
  for (const { timer, face } of timers) face.set(timerLeft(timer, now), timer.length)
  const state = pomodoro()
  pomodoroDial.set(timerLeft(state, now), phaseLength(state.phase))
  for (const { countdown, left, clock } of countdowns) {
    const gap = new Date(countdown.when) - now, days = Math.floor(gap / 864e5)
    left.textContent = gap <= 0 ? t("timers.past", { time: spellTime(-gap) }) : days ? t("units.days", { count: days }) : ""
    clock.textContent = gap > 0 ? formatDuration(gap - days * 864e5, { up: true }) : ""
  }
}

function draw() {
  drawTimers()
  drawWatch()
  drawPomodoro()
  drawCountdowns()
  tick()
}
onChange(draw)
draw()
setInterval(tick, 250)

// The stopwatch runs at the screen's pace, only while it counts.
function run() {
  const state = watch()
  if (state.from) $("#watch").textContent = formatDuration(stopwatchTime(state, Date.now()), { hundredths: true })
  requestAnimationFrame(run)
}
run()
