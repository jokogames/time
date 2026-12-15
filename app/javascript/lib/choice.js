// A row of buttons of which one is on: <div id="views"><button data-value="week">...

import { $$ } from "#lib/dom"

export function choice(box, value, change) {
  const light = value => {
    for (const button of $$("button", box)) button.setAttribute("aria-pressed", button.dataset.value === value)
  }
  box.addEventListener("click", event => {
    const button = event.target.closest("button")
    if (!button) return
    light(button.dataset.value)
    change(button.dataset.value)
  })
  light(value)
  return light
}
