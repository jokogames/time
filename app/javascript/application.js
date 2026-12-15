import { $, $$ } from "#lib/dom"
import { t } from "#lib/i18n"
import { preview } from "#lib/sounds"
import * as store from "#lib/store"
import * as ringer from "#lib/ringer"

// Rails writes the page in the visitor's language: the header's FR/EN switch, which only sets the
// cookie, needs the page again.
document.addEventListener("click", event => {
  if (event.target.closest("[data-joko-set-lang]")) location.reload()
  const listen = event.target.closest("[data-listen]")
  if (listen) preview(listen.closest("form").elements.sound.value)
})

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
