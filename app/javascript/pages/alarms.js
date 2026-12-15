import { $, edit, h } from "#lib/dom"
import { t, weekdays } from "#lib/i18n"
import { nextRing } from "#lib/clockwork"
import { all, onChange, put, remove } from "#lib/store"
import { spellTime } from "#lib/spell"

const dialog = $("#alarm")

function open(alarm) {
  edit(dialog, alarm || { time: "07:30", sound: "dawn" }, {
    save({ time, label, days, sound }) {
      if (!time) return t("alarms.need_time")
      put("alarm", { id: alarm?.id, time, label, sound, days: days.map(Number), on: true, armed: Date.now() })
    },
    remove: alarm && (() => remove(alarm.id))
  })
}

function repeats(days = []) {
  const key = [...days].sort().join("")
  return { "": t("alarms.once"), 1234567: t("alarms.every_day"), 12345: t("alarms.weekdays"), 67: t("alarms.weekend") }[key] ??
    days.map(day => weekdays("short")[day - 1]).join(" ")
}

function status(alarm, now) {
  if (!alarm.on) return t("alarms.off")
  return t(alarm.snooze > now ? "alarms.snoozed" : "alarms.in", { time: spellTime(nextRing(alarm, now) - now) })
}

let lines = []
function draw() {
  const now = Date.now()
  const alarms = all("alarm").sort((a, b) => a.time.localeCompare(b.time))
  lines = alarms.map(alarm => ({ alarm, node: h("small", {}, status(alarm, now)) }))
  $("#alarms").replaceChildren(...alarms.map((alarm, i) => h("article", { class: alarm.on ? "card alarm" : "card alarm off" },
    h("label", { class: "toggle" },
      h("input", { type: "checkbox", checked: alarm.on, "aria-label": t("alarms.toggle", { label: alarm.label || alarm.time }),
        onchange: event => put("alarm", { ...alarm, on: event.target.checked, armed: Date.now(), snooze: null }) }),
      h("span")),
    h("button", { type: "button", class: "plain", onclick: () => open(alarm), "aria-label": `${t("edit")} ${alarm.label || alarm.time}` },
      h("span", { class: "count" }, alarm.time), alarm.label && h("strong", {}, alarm.label), h("span", {}, repeats(alarm.days)), lines[i].node))))
  if (!alarms.length) $("#alarms").append(h("p", { class: "empty" }, t("alarms.empty")))
}

$("#new").onclick = () => open()
onChange(draw)
draw()
setInterval(() => { for (const { alarm, node } of lines) node.textContent = status(alarm, Date.now()) }, 5000)

const ask = $("#notify")
function notifications() {
  const state = window.Notification?.permission
  ask.hidden = state !== "default"
  $("#notify-state").textContent = state === "granted" ? t("alarms.notify_on") : state === "denied" ? t("alarms.notify_off") : ""
}
ask.onclick = () => Notification.requestPermission().then(notifications)
notifications()
