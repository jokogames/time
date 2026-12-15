// Watches alarms, timers and countdowns on every page of the site, and rings. With several tabs
// open, one watches and one sounds (Web Locks), and the ring can be stopped from any of them.

import { all, get, local, onChange, put, setLocal } from "#lib/store"
import { dueRing, SNOOZE } from "#lib/clockwork"
import { ring, unlocked } from "#lib/sounds"
import { $, h } from "#lib/dom"
import { t } from "#lib/i18n"

const LONGEST = 5 * 60e3 // a ring nobody stops

// A hidden page's own timers are slowed down to one a minute; a worker's are not.
function everySecond(callback) {
  const worker = new Worker(URL.createObjectURL(new Blob(["setInterval(() => postMessage(0), 1000)"], { type: "text/javascript" })))
  worker.onmessage = callback
}

function add(entry) {
  const others = local("ringing", []).filter(other => other.id !== entry.id)
  setLocal("ringing", [...others, { ...entry, since: Date.now() }])
  if (window.Notification?.permission === "granted") {
    try {
      const note = new Notification(entry.label, { body: t(`ring.${entry.kind}`), icon: "/time/favicon.svg", tag: entry.id })
      note.onclick = () => {
        window.focus()
        note.close()
      }
    } catch { /* Android only lets service workers show them */ }
  }
}

function watch() {
  const now = Date.now()
  for (const alarm of all("alarm")) {
    const due = dueRing(alarm, now)
    if (!due) continue
    put("alarm", { ...alarm, rung: due, snooze: null, on: alarm.days?.length > 0 })
    add({ id: alarm.id, kind: "alarm", label: alarm.label || alarm.time, sound: alarm.sound })
  }
  for (const timer of all("timer")) {
    if (!timer.ends || timer.ends > now) continue
    put("timer", { ...timer, ends: null, left: timer.length })
    // One that ended while no page was open is only put back.
    if (now - timer.ends < LONGEST) add({ id: timer.id, kind: "timer", label: timer.label || t("timers.timer"), sound: timer.sound })
  }
  for (const countdown of all("countdown")) {
    const end = new Date(countdown.when).getTime()
    if (countdown.rung || !(end <= now)) continue
    put("countdown", { ...countdown, rung: true })
    if (now - end < LONGEST) add({ id: countdown.id, kind: "countdown", label: countdown.label, sound: "marimba" })
  }
  const pomodoro = local("pomodoro")
  if (pomodoro?.ends && pomodoro.ends <= now) {
    setLocal("pomodoro", { ...pomodoro, ends: null, left: 0 })
    if (now - pomodoro.ends < LONGEST) add({ id: "pomodoro", kind: "pomodoro", label: t(`timers.over_${pomodoro.phase}`), sound: "dawn" })
  }
  const ringing = local("ringing", [])
  const fresh = ringing.filter(entry => now - entry.since < LONGEST)
  if (fresh.length !== ringing.length) setLocal("ringing", fresh)
}

export function stop(id) {
  const ringing = local("ringing", [])
  if (ringing.some(entry => entry.id === id)) setLocal("ringing", ringing.filter(entry => entry.id !== id))
}

function snooze(id) {
  const alarm = get(id)
  if (alarm) put("alarm", { ...alarm, on: true, snooze: Date.now() + SNOOZE })
  stop(id)
}

let canSound = false, silence = null, sounding = "", shown = ""
const title = document.title

function show() {
  const ringing = local("ringing", [])
  const key = ringing.map(entry => entry.id + entry.since).join(" ")
  if (canSound && sounding !== key) {
    silence?.()
    silence = key ? ring(ringing.at(-1).sound) : null
    sounding = key
  }
  if (key === shown) return
  shown = key
  document.title = key ? `⏰ ${ringing.at(-1).label}` : title
  const box = $("#ringing")
  box.hidden = !key
  box.replaceChildren(...ringing.map(entry => h("div", { class: "ring" },
    h("span", { class: "ring-icon", "aria-hidden": "true" }, "⏰"),
    h("div", { class: "grow" }, h("strong", {}, entry.label), h("small", {}, t(`ring.${entry.kind}`))),
    entry.kind === "alarm" && h("button", { type: "button", class: "button ghost", onclick: () => snooze(entry.id) }, t("ring.snooze")),
    h("button", { type: "button", class: "button", onclick: () => stop(entry.id) }, t("ring.stop")))))
}

// Holds a lock for as long as the page lives, once no other tab has it.
function hold(name, job) {
  if (!navigator.locks) return job()
  navigator.locks.request(name, () => {
    job()
    return new Promise(() => {})
  })
}

export function start() {
  onChange(show)
  show()
  hold("time:watch", () => {
    watch()
    everySecond(watch)
  })
  unlocked().then(() => hold("time:sound", () => {
    canSound = true
    show()
  }))
}
