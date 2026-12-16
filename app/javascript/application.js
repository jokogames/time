import { $, $$ } from "#lib/dom"
import { t } from "#lib/i18n"
import { preview } from "#lib/sounds"
import * as store from "#lib/store"
import * as ringer from "#lib/ringer"

// Rails writes the page in the visitor's language, from the `locale` cookie: changing it needs the
// page again.
document.addEventListener("click", event => {
  const language = event.target.closest("[data-lang]")
  if (language) {
    document.cookie = `locale=${language.dataset.lang}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`
    location.reload()
  }
  const listen = event.target.closest("[data-listen]")
  if (listen) preview(listen.closest("form").elements.sound.value)
})

// Day and night follow the hour (setLight, in the layout) unless the visitor chose one at the foot.
const light = $("#light")
light.value = window.setLight()
function relight() {
  window.setLight()
  document.dispatchEvent(new CustomEvent("light"))
}
light.onchange = () => {
  try {
    if (light.value === "auto") localStorage.removeItem("time:light")
    else localStorage.setItem("time:light", light.value)
  } catch { /* Not kept: the hour decides again. */ }
  relight()
}
setInterval(relight, 60_000)

// On a phone the tools' names scroll sideways: start on the current one.
const tools = $(".top nav"), current = $("[aria-current]", tools)
if (current) tools.scrollLeft = current.offsetLeft - tools.offsetLeft - 40

const keeping = $("#keeping"), kept = keeping.textContent
document.addEventListener("store", ({ detail }) => {
  keeping.textContent = detail === "kept" ? kept : t(`sync.${detail}`)
  keeping.classList.toggle("warning", detail !== "kept")
})

// Signing out takes this browser's copy away, once the server has the last changes.
for (const form of $$("form[data-leave]")) {
  form.addEventListener("submit", async event => {
    event.preventDefault()
    if (form.dataset.question && !confirm(form.dataset.question)) return
    if (form.dataset.leave === "sync") {
      try { await store.sync() } catch { return }
    }
    store.forget()
    form.submit()
  })
}

store.start()
ringer.start()
import(`pages/${document.body.dataset.page}`)
