// Small helpers to build the page. Text always goes in as text, never as HTML.

const SVG = "http://www.w3.org/2000/svg"

function build(node, attributes, children) {
  for (const [name, value] of Object.entries(attributes || {})) {
    if (value == null || value === false) continue
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value)
    else if (name === "value" || name === "checked") node[name] = value
    else node.setAttribute(name, value === true ? "" : value)
  }
  node.append(...children.flat(Infinity).filter(child => child != null && child !== false))
  return node
}

export const h = (tag, attributes, ...children) => build(document.createElement(tag), attributes, children)
export const s = (tag, attributes, ...children) => build(document.createElementNS(SVG, tag), attributes, children)
export const $ = (selector, root = document) => root.querySelector(selector)
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]

// A point of a circle, `turn` going from 0 (top) to 1, clockwise.
export function polar(cx, cy, radius, turn) {
  const angle = (turn - 0.25) * 2 * Math.PI
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]
}

// The path of an arc between two turns.
export function arc(cx, cy, radius, from, to) {
  const f = n => n.toFixed(2)
  to = Math.min(to, from + 0.9999)
  const [x1, y1] = polar(cx, cy, radius, from), [x2, y2] = polar(cx, cy, radius, to)
  return `M${f(x1)} ${f(y1)}A${f(radius)} ${f(radius)} 0 ${to - from > 0.5 ? 1 : 0} 1 ${f(x2)} ${f(y2)}`
}

// Fills a form from an object; checkboxes that carry a value make a list.
function fill(form, data) {
  form.reset()
  for (const field of form.elements) {
    if (!field.name) continue
    const value = data[field.name]
    if (field.type === "checkbox") field.checked = field.hasAttribute("value") ? (value || []).map(String).includes(field.value) : Boolean(value)
    else if (field.type === "radio") { if (value != null) field.checked = String(value) === field.value }
    else if (value != null) field.value = value
  }
}

export function read(form) {
  const data = {}
  for (const field of form.elements) {
    if (!field.name) continue
    if (field.type === "checkbox" && field.hasAttribute("value")) {
      data[field.name] ||= []
      if (field.checked) data[field.name].push(field.value)
    } else if (field.type === "checkbox") data[field.name] = field.checked
    else if (field.type === "radio") { if (field.checked) data[field.name] = field.value }
    else data[field.name] = field.value.trim()
  }
  return data
}

// Opens a <dialog> holding a form to edit one thing. `save(data)` may return a message to refuse;
// `remove`, when given, shows the delete button.
export function edit(dialog, data, { save, remove }) {
  const form = $("form", dialog), error = $(".error", dialog), bin = $("[data-remove]", dialog)
  fill(form, data)
  error.textContent = ""
  bin.hidden = !remove
  form.onsubmit = event => {
    event.preventDefault()
    const refusal = save(read(form))
    if (refusal) error.textContent = refusal
    else dialog.close()
  }
  bin.onclick = () => {
    remove()
    dialog.close()
  }
  $("[data-cancel]", dialog).onclick = () => dialog.close()
  dialog.showModal()
}

export function download(name, type, text) {
  const link = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name })
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10e3)
}
