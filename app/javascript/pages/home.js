import { $ } from "#lib/dom"
import { capital, formatDay, formatNumber, locale, t } from "#lib/i18n"
import { addDays, addMonths, at, dayOf, monday, moon } from "#lib/dates"

const scene = $("#scene"), star = $("#star")
const grey = (from, to, share) => { const n = Math.round(from + (to - from) * share); return `rgb(${n} ${n + 1} ${n + 2})` }

// The lit part of the moon: half the rim, then back along an ellipse that narrows and widens.
function moonPath(age) {
  const waxing = age < 0.5, width = 48 * Math.cos(age * 2 * Math.PI)
  const bulge = waxing === width > 0 ? 0 : 1
  return `M0 -48A48 48 0 0 ${waxing ? 1 : 0} 0 48A${Math.abs(width)} 48 0 0 ${bulge} 0 -48Z`
}

// The sky goes pale towards noon and dark towards midnight; what shines crosses it in twelve hours.
function drawScene(now) {
  const night = document.documentElement.dataset.light === "night"
  const share = ((now.getHours() + now.getMinutes() / 60 + 17) % 12) / 12, height = Math.sin(share * Math.PI)
  scene.style.setProperty("--high", night ? grey(40, 17, height) : grey(178, 212, height))
  scene.style.setProperty("--low", night ? grey(74, 44, height) : grey(224, 242, height))
  star.style.left = `${10 + share * 80}%`
  star.style.top = `${62 - height * 44}%`
  $("path", star).setAttribute("d", night ? moonPath(moon(now.getTime())) : "")
}

function drawPassed(now) {
  const today = dayOf(now), month = `${today.slice(0, 7)}-01`, year = `${today.slice(0, 4)}-01-01`
  const spans = {
    day: [today, addDays(today, 1)], week: [monday(today), addDays(monday(today), 7)],
    month: [month, addMonths(month, 1)], year: [year, addMonths(year, 12)]
  }
  for (const [name, [from, to]] of Object.entries(spans)) {
    const start = +at(from), share = (now - start) / (at(to) - start)
    $(`[data-span=${name}]`).style.width = `${share * 100}%`
    $(`[data-share=${name}]`).textContent = formatNumber(Math.floor(share * 100) / 100, { style: "percent" })
  }
  const minutes = Math.ceil((at(addDays(today, 1)) - now) / 6e4)
  $("#home-left").textContent = t("home.left", { hours: Math.floor(minutes / 60), minutes: String(minutes % 60).padStart(2, "0") })
}

let drawn = ""
function draw() {
  const now = new Date()
  $("#minute").style.width = `${now.getSeconds() / 59 * 100}%`
  const state = `${now.getHours()}:${now.getMinutes()} ${document.documentElement.dataset.light}`
  if (state === drawn) return
  drawn = state
  $("#home-time").textContent = now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })
  $("#home-date").textContent = capital(formatDay(dayOf(now), { dateStyle: "full" }))
  drawScene(now)
  drawPassed(now)
}
draw()
setInterval(draw, 1000)
document.addEventListener("light", draw)
