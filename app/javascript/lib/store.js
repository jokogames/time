// What the visitor keeps: their cities, alarms, events, timeline... It lives in this browser
// (localStorage), shared by its tabs, and is exchanged with the server when they are signed in: each
// thing is an item, the latest edit of it wins, and a deleted one stays as a mark until it is sent.

const KEY = "time:items"
const LOCAL = "time:local"
const listeners = new Set()
const player = document.querySelector('meta[name="player"]')?.content || null

function load() {
  try { return { owner: null, rev: 0, items: {}, ...JSON.parse(localStorage.getItem(KEY)) } }
  catch { return { owner: null, rev: 0, items: {} } }
}

function persist(state) {
  try { localStorage.setItem(KEY, JSON.stringify(state)) }
  catch { say("full") }
}

const changed = () => listeners.forEach(listener => listener())
window.addEventListener("storage", event => { if ([KEY, LOCAL, null].includes(event.key)) changed() })

// Calls back whenever something changes, here or in another tab.
export const onChange = listener => listeners.add(listener)

const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), byte => byte.toString(16).padStart(2, "0")).join("")

// The items of a kind, as their data plus `id`.
export function all(kind) {
  return Object.entries(load().items).filter(([, item]) => item.kind === kind && !item.deleted)
    .map(([id, item]) => ({ ...item.data, id }))
}

export function get(id) {
  const item = load().items[id]
  return item && !item.deleted ? { ...item.data, id } : null
}

function write(id, item) {
  const state = load()
  // Always after the edit it replaces, even if this clock is behind the one that made it.
  const at = Math.max(Date.now(), (state.items[id]?.at || 0) + 1)
  state.items[id] = { ...item, at, dirty: true }
  persist(state)
  changed()
  plan()
}

export function put(kind, { id = newId(), ...data }) {
  write(id, { kind, data, deleted: false })
  return id
}

export function remove(id) {
  const item = load().items[id]
  if (item) write(id, { kind: item.kind, data: {}, deleted: true })
}

// A single setting, kept as the item "pref-<name>".
export const pref = (name, fallback) => get(`pref-${name}`)?.value ?? fallback
export const setPref = (name, value) => put("pref", { id: `pref-${name}`, value })

// What only concerns this browser: the running stopwatch, what is ringing...
export function local(name, fallback) {
  try { return JSON.parse(localStorage.getItem(LOCAL))?.[name] ?? fallback } catch { return fallback }
}

export function setLocal(name, value) {
  let state = {}
  try { state = JSON.parse(localStorage.getItem(LOCAL)) || {} } catch { /* starts over */ }
  state[name] = value
  try { localStorage.setItem(LOCAL, JSON.stringify(state)) } catch { say("full") }
  changed()
}

// ---- Exchange with the server ------------------------------------------------------------------

const BATCH = 200
let planned, running

function say(state) {
  document.dispatchEvent(new CustomEvent("store", { detail: state }))
}

function plan() {
  if (!player) return
  clearTimeout(planned)
  planned = setTimeout(quietly, 1500)
}

async function exchange() {
  for (;;) {
    const state = load()
    const dirty = Object.entries(state.items).filter(([, item]) => item.dirty)
    const sent = dirty.slice(0, BATCH)
    const response = await fetch("/time/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-CSRF-Token": document.querySelector('meta[name="csrf-token"]')?.content || "" },
      body: JSON.stringify({ since: state.rev, items: sent.map(([uid, { kind, data, at, deleted }]) => ({ uid, kind, data, at, deleted })) })
    })
    if (!response.ok) throw new Error(`sync answered ${response.status}`)
    const answer = await response.json()
    // The visitor may have edited something meanwhile: only what was sent is marked as kept.
    const now = load()
    for (const [uid, item] of sent) if (now.items[uid]?.at === item.at) delete now.items[uid].dirty
    for (const { uid, ...item } of answer.items) {
      const mine = now.items[uid]
      if (!mine?.dirty || mine.at <= item.at) now.items[uid] = item
    }
    for (const [uid, item] of Object.entries(now.items)) if (item.deleted && !item.dirty) delete now.items[uid]
    now.rev = answer.rev
    persist(now)
    if (answer.items.length) changed()
    if (dirty.length <= BATCH) return
  }
}

// Sends and fetches the changes now; fails when the server cannot be reached.
export function sync() {
  running ||= exchange().then(() => say("kept"), error => {
    say("failed")
    throw error
  }).finally(() => { running = null })
  return running
}

const quietly = () => { if (player) sync().catch(() => {}) }

// Forgets this browser's copy, when signing out.
export function forget() {
  localStorage.removeItem(KEY)
  changed()
}

export function start() {
  if (!player) return
  const state = load()
  // Things made before signing in join the account; another player's never do.
  if (state.owner && state.owner !== player) persist({ owner: player, rev: 0, items: {} })
  else if (!state.owner) persist({ ...state, owner: player, rev: 0 })
  quietly()
  setInterval(() => { if (!document.hidden) quietly() }, 60e3)
  document.addEventListener("visibilitychange", quietly)
  window.addEventListener("online", quietly)
}
