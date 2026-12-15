// The rings, made with Web Audio: no file to load.

let context
// Each is a round of notes [frequency, start, length, wave], played again after `every` seconds.
const SOUNDS = {
  bell: { every: 2, notes: [[880, 0, 1.6, "sine"], [1318, 0, 1.1, "sine"], [2217, 0, 0.5, "sine"], [880, 0.6, 1.3, "sine"], [1318, 0.6, 0.9, "sine"]] },
  beep: { every: 1.2, notes: [[1760, 0, 0.09, "square"], [1760, 0.15, 0.09, "square"], [1760, 0.3, 0.09, "square"], [1760, 0.45, 0.09, "square"]] },
  marimba: { every: 2.4, notes: [[523, 0, 0.5, "triangle"], [659, 0.2, 0.5, "triangle"], [784, 0.4, 0.5, "triangle"], [1047, 0.6, 0.8, "triangle"], [784, 1, 0.5, "triangle"], [1047, 1.2, 0.9, "triangle"]] },
  dawn: { every: 4, notes: [[392, 0, 2.5, "sine"], [494, 0.8, 2.4, "sine"], [587, 1.6, 2.2, "sine"], [784, 2.4, 1.6, "sine"]] }
}

function play(name, volume) {
  const start = context.currentTime + 0.03
  for (const [frequency, from, length, wave] of SOUNDS[name].notes) {
    const tone = context.createOscillator(), gain = context.createGain()
    tone.type = wave
    tone.frequency.value = frequency
    const peak = volume * (wave === "square" ? 0.12 : 0.3)
    gain.gain.setValueAtTime(0, start + from)
    gain.gain.linearRampToValueAtTime(peak, start + from + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + from + length)
    tone.connect(gain).connect(context.destination)
    tone.start(start + from)
    tone.stop(start + from + length + 0.05)
  }
}

export const mayRing = () => context?.state === "running"

// Browsers keep a page silent until the visitor clicks or types in it. Resolves once it may sound.
export function unlocked() {
  context ||= new AudioContext()
  if (mayRing()) return Promise.resolve()
  return new Promise(resolve => {
    context.addEventListener("statechange", () => { if (mayRing()) resolve() })
    const wake = () => context.resume()
    for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, wake, { capture: true })
    wake()
  })
}

// Rings until the returned function is called, louder little by little.
export function ring(name) {
  const sound = SOUNDS[name] ? name : "bell"
  let round = 0
  const next = () => play(sound, Math.min(1, 0.4 + 0.15 * round++))
  next()
  const timer = setInterval(next, SOUNDS[sound].every * 1000)
  return () => clearInterval(timer)
}

export async function preview(name) {
  await unlocked()
  play(SOUNDS[name] ? name : "bell", 0.8)
}
