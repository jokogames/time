import { $ } from "#lib/dom"
import { capital, formatDay, locale } from "#lib/i18n"
import { dayOf } from "#lib/dates"

function draw() {
  const now = new Date()
  $("#home-time").textContent = now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" })
  $("#home-date").textContent = capital(formatDay(dayOf(now), { dateStyle: "full" }))
}
draw()
setInterval(draw, 1000)
